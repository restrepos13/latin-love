export function calculateAge(birthdate: string): number | null {
  if (!birthdate) return null
  const birth = new Date(birthdate)
  if (Number.isNaN(birth.getTime())) return null
  const today = new Date()
  // "YYYY-MM-DD" se parsea como medianoche UTC, no local — leer birth con los
  // getters locales (getFullYear/getMonth/getDate) corre la fecha un día para
  // atrás en cualquier huso con offset negativo (ej. America/Bogota, UTC-5:
  // medianoche UTC = 7pm del día anterior ahí). Los getters UTC evitan ese
  // corrimiento y dan la fecha calendario real que se guardó.
  let age = today.getFullYear() - birth.getUTCFullYear()
  const hadBirthdayThisYear =
    today.getMonth() > birth.getUTCMonth() || (today.getMonth() === birth.getUTCMonth() && today.getDate() >= birth.getUTCDate())
  if (!hadBirthdayThisYear) age--
  return age
}
