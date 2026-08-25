import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const CATALOG = [
  "Viajes",
  "Música",
  "Cine",
  "Series",
  "Deportes",
  "Gym",
  "Cocina",
  "Lectura",
  "Arte",
  "Fotografía",
  "Mascotas",
  "Naturaleza",
  "Videojuegos",
  "Baile",
  "Yoga",
  "Vida nocturna",
  "Café",
  "Vino",
  "Voluntariado",
  "Moda",
];

const BANNED_TERMS = ["whatsapp", "whats app", "wasap", "watsap", "wsp"];

async function main() {
  for (const label of CATALOG) {
    await prisma.interest.upsert({ where: { label }, create: { label }, update: {} });
  }
  console.log(`Seeded ${CATALOG.length} interests`);

  for (const term of BANNED_TERMS) {
    await prisma.bannedWord.upsert({ where: { term }, create: { term }, update: {} });
  }
  console.log(`Seeded ${BANNED_TERMS.length} banned words`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
