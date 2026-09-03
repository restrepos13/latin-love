import type { Prisma, Profile } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { distanceKm } from "../../lib/geo";

// Extraído de GET /next tal cual (ver discovery.router.ts) — reusado también
// por GET /discovery/cupido-recommendations para no duplicar la misma regla
// de elegibilidad romántica en un segundo lugar. NO tocar /explore: su lógica
// diverge a propósito (ver comentario propio de esa ruta).

function yearsAgo(years: number): Date {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return date;
}

// self + todo el historial de swipes (sin importar la acción) + bloqueos en
// cualquier dirección. Cubre "ya rechazado" y "ya hicieron match" en un solo
// chequeo, porque un match requiere haber hecho swipe antes.
export async function buildSwipeAndBlockExclusions(userId: string): Promise<Set<string>> {
  const swiped = await prisma.swipe.findMany({
    where: { fromUserId: userId },
    select: { toUserId: true },
  });
  const blocks = await prisma.block.findMany({
    where: { OR: [{ userId }, { blockedUserId: userId }] },
    select: { userId: true, blockedUserId: true },
  });

  return new Set<string>([
    userId,
    ...swiped.map((s) => s.toUserId),
    ...blocks.map((b) => (b.userId === userId ? b.blockedUserId : b.userId)),
  ]);
}

// El WHERE de edad/género de /next, con el mismo bypass para el bot
// destacado: el NPC FEATURED_MATCH debe llegarle a TODOS los usuarios reales
// sin importar su preferencia de género/edad — es "el único con el que todos
// terminan hablando", no un candidato más sujeto a las mismas reglas de
// afinidad romántica.
export function buildRomanticEligibilityWhere(
  myProfile: Pick<Profile, "preferredGenders" | "minAge" | "maxAge">,
  options: { verifiedOnly: boolean }
): Prisma.UserWhereInput {
  return {
    AND: [
      { OR: [{ isNpc: false }, { npcProfile: { active: true } }] },
      // "Privacidad y viajes": quien se ocultó no le aparece a nadie nuevo.
      // Se escribe como NOT ... false (en vez de `discoverable: true`) para no
      // cambiar de paso el trato de los usuarios sin fila Profile, que hoy
      // dependen del OR de más abajo y no de este AND.
      { NOT: { profile: { is: { discoverable: false } } } },
      // emailVerified vive en User, no en Profile — por eso el filtro de
      // "Filtros avanzados" > "Mostrar solo perfiles verificados" se aplica
      // acá y no dentro del bloque profile.is de abajo.
      ...(options.verifiedOnly ? [{ emailVerified: true }] : []),
      {
        OR: [
          {
            profile: {
              is: {
                gender: myProfile.preferredGenders.length
                  ? { in: myProfile.preferredGenders as ("MALE" | "FEMALE" | "TRANS" | "OTHER")[] }
                  : undefined,
                birthdate: {
                  gte: yearsAgo(myProfile.maxAge),
                  lte: yearsAgo(myProfile.minAge),
                },
              },
            },
          },
          { npcProfile: { matchBehavior: "FEATURED_MATCH" } },
        ],
      },
    ],
  };
}

export interface FeaturedPartitionCandidate {
  npcProfile?: { matchBehavior: string } | null;
  profile?: { lat: number | null; lng: number | null } | null;
}

// Ubicación desde la que se mide "cerca": la del modo viaje si está activo,
// si no la real. Función pura y exportada para que discovery.router.ts use
// exactamente el mismo criterio que el filtro de distancia de acá — si cada
// uno resolviera la ubicación por su lado, se podrían mostrar distancias
// calculadas desde una ciudad distinta a la que filtró los candidatos.
// Los dos campos se exigen juntos: media coordenada no ubica nada.
export function effectiveCoords(
  profile: TravelAwareLocation
): { lat: number | null; lng: number | null } {
  if (profile.travelLat != null && profile.travelLng != null) {
    return { lat: profile.travelLat, lng: profile.travelLng };
  }
  return { lat: profile.lat, lng: profile.lng };
}

// travelLat/travelLng van como Partial para no romper a los llamadores (y los
// tests) que arman un perfil mínimo sin esos campos: ausentes significa lo
// mismo que null, o sea "sin modo viaje".
export type TravelAwareLocation = Pick<Profile, "lat" | "lng"> &
  Partial<Pick<Profile, "travelLat" | "travelLng">>;

// El filtro de distancia (saltado para el destacado) + partición isFeatured
// de /next, tal cual. El bot destacado tampoco se filtra por distancia — es
// una conversación, no un plan presencial, y el punto es que le llegue a
// todo el mundo.
export function partitionFeaturedAndFilterDistance<T extends FeaturedPartitionCandidate>(
  candidates: T[],
  myProfile: Pick<Profile, "lat" | "lng" | "maxDistanceKm"> & Partial<Pick<Profile, "travelLat" | "travelLng">>
): { featured: T[]; rest: T[] } {
  const { lat: myLat, lng: myLng } = effectiveCoords(myProfile);
  const hasOwnLocation = myLat != null && myLng != null;

  function isFeatured(candidate: T): boolean {
    return candidate.npcProfile?.matchBehavior === "FEATURED_MATCH";
  }

  function distanceToCandidate(candidate: T): number | undefined {
    if (myLat == null || myLng == null || candidate.profile?.lat == null || candidate.profile?.lng == null) {
      return undefined;
    }
    return distanceKm(myLat, myLng, candidate.profile.lat, candidate.profile.lng);
  }

  const withinDistance = hasOwnLocation
    ? candidates.filter((candidate) => {
        if (isFeatured(candidate)) return true;
        const distance = distanceToCandidate(candidate);
        return distance === undefined || distance <= myProfile.maxDistanceKm;
      })
    : candidates;

  return {
    featured: withinDistance.filter(isFeatured),
    rest: withinDistance.filter((candidate) => !isFeatured(candidate)),
  };
}
