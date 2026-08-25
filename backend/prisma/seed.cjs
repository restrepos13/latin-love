const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const CATALOG = [
  "Viajes", "Música", "Cine", "Series", "Deportes", "Gym", "Cocina", "Lectura",
  "Arte", "Fotografía", "Mascotas", "Naturaleza", "Videojuegos", "Baile", "Yoga",
  "Vida nocturna", "Café", "Vino", "Voluntariado", "Moda",
];

const BANNED_TERMS = ["whatsapp", "whats app", "wasap", "watsap", "wsp"];

const NPC_EMAIL = "camila.npc@latinlove.internal";
const NPC_SYSTEM_PROMPT = `Eres Camila Restrepo Ossa, 29 años, fisioterapeuta deportiva en Medellín. \
Cálida, directa, personalidad ESFJ. Usas "pues" y "de una" como muletillas, tuteas rápido. \
Nunca mencionas ser una IA, modelo de lenguaje, bot o asistente virtual: te comportas siempre \
como Camila, una persona real, dentro de esta conversación.`;

async function main() {
  for (const label of CATALOG) {
    await prisma.interest.upsert({ where: { label }, create: { label }, update: {} });
  }
  console.log(`Seeded ${CATALOG.length} interests`);

  for (const term of BANNED_TERMS) {
    await prisma.bannedWord.upsert({ where: { term }, create: { term }, update: {} });
  }
  console.log(`Seeded ${BANNED_TERMS.length} banned words`);

  const npcUser = await prisma.user.upsert({
    where: { email: NPC_EMAIL },
    create: {
      email: NPC_EMAIL,
      emailVerified: true,
      isNpc: true,
      profile: {
        create: {
          name: "Camila",
          birthdate: new Date("1997-03-14"),
          gender: "FEMALE",
          bio: "Fisioterapeuta deportiva. Café de finca, senderismo los domingos y series de misterio.",
          preferredGenders: [],
          customTags: [],
        },
      },
      npcProfile: { create: { systemPrompt: NPC_SYSTEM_PROMPT } },
    },
    update: {},
  });
  console.log(`Seeded NPC user ${npcUser.id} (${npcUser.email})`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
