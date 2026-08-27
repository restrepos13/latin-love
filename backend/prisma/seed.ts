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
  "Fútbol",
  "Baloncesto",
  "Running",
  "Senderismo",
  "Ciclismo",
  "Boxeo",
  "Natación",
  "Escalada",
  "Surf",
  "Playa",
  "Montaña",
  "Camping",
  "Meditación",
  "Espiritualidad",
  "Tecnología",
  "Programación",
  "Emprendimiento",
  "Finanzas personales",
  "Idiomas",
  "Escritura",
  "Poesía",
  "Teatro",
  "Comedia",
  "Anime",
  "Cómics",
  "Ciencia ficción",
  "Astrología",
  "Tarot",
  "Repostería",
  "Cervezas artesanales",
  "Coctelería",
  "Historia",
  "Política",
  "Filosofía",
  "Psicología",
  "Arquitectura",
  "Diseño",
  "Manualidades",
  "Jardinería",
  "Sostenibilidad",
];

const BANNED_TERMS = ["whatsapp", "whats app", "wasap", "watsap", "wsp"];

// Punto de partida real para el panel de campañas (ver
// backend/src/modules/campaigns) — no son un mock, son plantillas usables tal
// cual, pensadas para editarse desde /admin/campaigns antes de mandarlas.
const EMAIL_TEMPLATES = [
  {
    name: "Anuncio general",
    category: "ANNOUNCEMENT" as const,
    subject: "Novedades en Latin-love.com",
    heading: "Tenemos algo nuevo para contarte",
    bodyParagraphs: [
      "En Latin-love.com seguimos trabajando para que conectar con personas de toda Latinoamérica sea cada vez más fácil y seguro.",
      "Queremos que seas de los primeros en enterarte de lo que viene — sigue explorando la app, hay más por descubrir.",
    ],
    ctaLabel: "Abrir Latin-love.com",
    ctaUrl: "https://latin-love.com",
  },
  {
    name: "Cambio en la plataforma",
    category: "PLATFORM_UPDATE" as const,
    subject: "Actualizamos algo en tu cuenta de Latin-love.com",
    heading: "Un cambio importante en la plataforma",
    bodyParagraphs: [
      "Hicimos un ajuste en Latin-love.com que queremos que conozcas antes de tu próxima visita.",
      "Si tienes preguntas sobre este cambio, puedes responder este correo o escribirnos desde la app.",
    ],
  },
  {
    name: "Promoción",
    category: "PROMOTION" as const,
    subject: "Una promoción especial te espera en Latin-love.com",
    heading: "Algo especial, solo por tiempo limitado",
    bodyParagraphs: [
      "Preparamos una promoción para que tu experiencia en Latin-love.com sea aún mejor.",
      "Entra a la app para ver los detalles antes de que termine.",
    ],
    ctaLabel: "Ver promoción",
    ctaUrl: "https://latin-love.com",
  },
  {
    name: "Recordatorio de actividad",
    category: "REMINDER" as const,
    subject: "Te extrañamos en Latin-love.com",
    heading: "Hay personas nuevas esperando conocerte",
    bodyParagraphs: [
      "Ha pasado un tiempo desde tu última visita a Latin-love.com — mientras tanto, se sumaron nuevos perfiles que podrían interesarte.",
      "Vuelve cuando quieras, tu cuenta sigue ahí esperándote.",
    ],
    ctaLabel: "Volver a Latin-love.com",
    ctaUrl: "https://latin-love.com",
  },
];

async function main() {
  for (const label of CATALOG) {
    await prisma.interest.upsert({ where: { label }, create: { label }, update: {} });
  }
  console.log(`Seeded ${CATALOG.length} interests`);

  for (const term of BANNED_TERMS) {
    await prisma.bannedWord.upsert({ where: { term }, create: { term }, update: {} });
  }
  console.log(`Seeded ${BANNED_TERMS.length} banned words`);

  for (const template of EMAIL_TEMPLATES) {
    const existing = await prisma.emailTemplate.findFirst({ where: { name: template.name } });
    if (!existing) await prisma.emailTemplate.create({ data: template });
  }
  console.log(`Seeded ${EMAIL_TEMPLATES.length} email templates`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
