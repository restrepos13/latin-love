// Descarga cities15000.zip de GeoNames (gratis, CC BY 4.0, ~25k ciudades con
// población >15,000 o capitales) y siembra la tabla City para el
// autocompletado de ciudad del onboarding. No se commitea el dataset crudo al
// repo — se descarga cada vez que se corre este script.
//
// Uso: node prisma/seed-cities.cjs
// Requiere el comando `unzip` disponible en el sistema.

const { PrismaClient } = require("@prisma/client");
const https = require("https");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execSync } = require("child_process");

const prisma = new PrismaClient();
const GEONAMES_URL = "https://download.geonames.org/export/dump/cities15000.zip";
const BATCH_SIZE = 1000;

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https
      .get(url, (response) => {
        if (response.statusCode !== 200) {
          reject(new Error(`GeoNames respondió ${response.statusCode}`));
          return;
        }
        response.pipe(file);
        file.on("finish", () => file.close(resolve));
      })
      .on("error", reject);
  });
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "geonames-"));
  const zipPath = path.join(tmpDir, "cities15000.zip");
  const txtPath = path.join(tmpDir, "cities15000.txt");

  console.log(`Descargando ${GEONAMES_URL} ...`);
  await downloadFile(GEONAMES_URL, zipPath);

  console.log("Descomprimiendo...");
  execSync(`unzip -o "${zipPath}" -d "${tmpDir}"`, { stdio: "inherit" });

  console.log("Parseando y sembrando...");
  const content = fs.readFileSync(txtPath, "utf8");
  const rows = content
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const cols = line.split("\t");
      return {
        name: cols[1],
        countryCode: cols[8],
        lat: parseFloat(cols[4]),
        lng: parseFloat(cols[5]),
        population: parseInt(cols[14], 10) || 0,
      };
    })
    .filter((row) => row.name && row.countryCode && Number.isFinite(row.lat) && Number.isFinite(row.lng));

  await prisma.city.deleteMany({});
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    await prisma.city.createMany({ data: rows.slice(i, i + BATCH_SIZE) });
    console.log(`  ${Math.min(i + BATCH_SIZE, rows.length)}/${rows.length}`);
  }

  console.log(`Listo. ${rows.length} ciudades sembradas.`);
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
