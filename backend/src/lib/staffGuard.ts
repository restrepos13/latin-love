/**
 * Nunca dejar que una acción del panel deje el sistema sin ningún DEV — sin
 * esto, todo el staff podría quedar fuera del panel interno por accidente
 * (borrando o degradando al último DEV que quedaba), sin nadie que pueda
 * revertirlo salvo por acceso directo a la base de datos.
 *
 * Función pura a propósito: admin.router.ts hace el conteo real contra la
 * base, esto solo decide con los números ya resueltos — así se puede probar
 * sin una base de datos de por medio.
 */
export function wouldRemoveLastDev(params: {
  currentDevCount: number;
  targetIsDev: boolean;
  targetStaysDevAfter: boolean;
}): boolean {
  if (!params.targetIsDev || params.targetStaysDevAfter) return false;
  return params.currentDevCount <= 1;
}
