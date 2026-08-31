import { prisma } from "./prisma";

// Incluye "," y "/" además de espacio/guion/paréntesis — sin ellos, un número
// separado así (ej. "301,555,1234" o "301/555/1234") no formaba una sola
// coincidencia contigua y se colaba sin bloquearse.
const PHONE_LIKE_PATTERN = /(\+?\d[\d\s\-(),/]{5,}\d)/g;
const MIN_PHONE_DIGITS = 7;

// `allowedPhone` es la excepción para el bot maestro: cuando ya tiene
// suficiente confianza con esa persona, puede entregar SU número.
//
// Está hecha a propósito lo más estrecha posible — permite ese número concreto,
// no desactiva la detección. Si se desactivara para los personajes, el modelo
// podría inventarse cualquier número en cualquier conversación, que es
// exactamente lo que el filtro existe para impedir.
//
// La comparación es por dígitos, no por texto: el modelo puede escribirlo con
// espacios, guiones o prefijo de país, y todas esas formas son el mismo número.
export function containsPhoneNumber(text: string, allowedPhone?: string | null): boolean {
  const allowedDigits = allowedPhone ? allowedPhone.replace(/\D/g, "") : "";
  const matches = text.match(PHONE_LIKE_PATTERN) ?? [];

  return matches.some((match) => {
    const digits = match.replace(/\D/g, "");
    if (digits.length < MIN_PHONE_DIGITS) return false;

    // Se acepta que uno contenga al otro por el final para tolerar el prefijo
    // de país ("+57 300…" contra "300…"), que es la misma línea. Un número
    // distinto no coincide ni siquiera así.
    if (allowedDigits.length >= MIN_PHONE_DIGITS) {
      if (digits === allowedDigits) return false;
      if (digits.endsWith(allowedDigits) || allowedDigits.endsWith(digits)) return false;
    }

    return true;
  });
}

export async function findBannedWord(text: string): Promise<string | null> {
  const bannedWords = await prisma.bannedWord.findMany({ select: { term: true } });
  const lower = text.toLowerCase();
  const hit = bannedWords.find((word) => lower.includes(word.term.toLowerCase()));
  return hit?.term ?? null;
}

export type ContentViolation = "phone_number" | "banned_word";

// Nombres de apps de mensajería. Están sembrados como palabras prohibidas para
// impedir que dos personas se salgan de la plataforma, y ahí deben seguir. Pero
// cuando el personaje YA tiene permiso para entregar su número, decir "este es
// mi wsp" es exactamente el momento que toda la máquina de confianza existe
// para producir — y sin esta lista esa respuesta se descartaba y salía una
// frase enlatada.
const MESSAGING_APP_TERMS = new Set([
  "whatsapp",
  "whats app",
  "wasap",
  "watsap",
  "wsp",
  "telegram",
  "signal",
]);

export async function detectViolation(
  text: string,
  options?: { allowedPhone?: string | null }
): Promise<ContentViolation | null> {
  // Sin `options`, el comportamiento es idéntico al de siempre: el camino de
  // los mensajes entre personas reales no cambia en nada.
  const phoneAllowed = Boolean(options?.allowedPhone);

  if (containsPhoneNumber(text, options?.allowedPhone)) return "phone_number";

  const bannedWord = await findBannedWord(text);
  if (bannedWord) {
    // La excepción es estrecha: solo se perdona nombrar la app, y solo en la
    // misma respuesta en la que el personaje puede dar su número. Cualquier
    // otra palabra prohibida se sigue bloqueando igual.
    if (phoneAllowed && MESSAGING_APP_TERMS.has(bannedWord.toLowerCase())) return null;
    return "banned_word";
  }

  return null;
}
