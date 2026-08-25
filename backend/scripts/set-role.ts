import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const [email, role] = process.argv.slice(2);
  if (!email || !["USER", "ADMIN", "DEV"].includes(role)) {
    console.error("Usage: npx tsx scripts/set-role.ts <email> <USER|ADMIN|DEV>");
    process.exit(1);
  }

  const user = await prisma.user.update({
    where: { email },
    data: { role: role as "USER" | "ADMIN" | "DEV" },
  });
  console.log(`${user.email} is now ${user.role}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
