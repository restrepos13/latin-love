// Red de seguridad de último recurso — todo el código async "fire-and-forget"
// (scheduleNpcReplyIfApplicable, activatePendingMatchIfMutual, createNotification)
// ya se captura sus propios errores, así que esto no debería dispararse nunca en
// operación normal. Pero sin ESTO, cualquier cosa que se les escape (o cualquier
// código futuro que olvide un try/catch) mata el proceso completo desde Node 15+
// en vez de solo fallar esa operación — desconectando a todos los usuarios
// conectados por un error que en la mayoría de los casos ni siquiera los afecta
// a ellos directamente.
export function registerProcessErrorHandlers(): void {
  process.on("unhandledRejection", (reason) => {
    // Una promesa rechazada sin capturar casi siempre viene de una tarea de
    // fondo aislada (un timer, un fire-and-forget) — no corrompe el estado del
    // proceso en sí, así que registrar y seguir corriendo es más seguro que
    // tumbar la conexión de todo el mundo por un solo error transitorio.
    console.error("Unhandled promise rejection (proceso sigue corriendo):", reason);
  });

  process.on("uncaughtException", (err) => {
    // Una excepción sincrónica sin capturar sí puede dejar el proceso en un
    // estado indefinido — acá sí seguimos la recomendación de Node de no
    // seguir corriendo, pero salimos con un código de error controlado (pm2 lo
    // reinicia solo en producción) en vez de dejar que el crash sea silencioso
    // o deje el puerto a medio cerrar.
    console.error("Uncaught exception (cerrando el proceso):", err);
    process.exit(1);
  });
}
