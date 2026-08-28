import { prisma } from "./prisma";

// Incluye "," y "/" además de espacio/guion/paréntesis — sin ellos, un número
// separado así (ej. "301,555,1234" o "301/555/1234") no formaba una sola
// coincidencia contigua y se colaba sin bloquearse.
const PHONE_LIKE_PATTERN = /(\+?\d[\d\s\-(),/]{5,}\d)/g;
const MIN_PHONE_DIGITS = 7;

export function containsPhoneNumber(text: string): boolean {
  const matches = text.match(PHONE_LIKE_PATTERN) ?? [];
  return matches.some((match) => match.replace(/\D/g, "").length >= MIN_PHONE_DIGITS);
}

export async function findBannedWord(text: string): Promise<string | null> {
  const bannedWords = await prisma.bannedWord.findMany({ select: { term: true } });
  const lower = text.toLowerCase();
  const hit = bannedWords.find((word) => lower.includes(word.term.toLowerCase()));
  return hit?.term ?? null;
}

export type ContentViolation = "phone_number" | "banned_word";

export async function detectViolation(text: string): Promise<ContentViolation | null> {
  if (containsPhoneNumber(text)) return "phone_number";
  if (await findBannedWord(text)) return "banned_word";
  return null;
}
