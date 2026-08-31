// Red de seguridad de último recurso — todo el código async "fire-and-forget"
// (scheduleNpcReplyIfApplicable, activatePendingMatchIfMutual, createNotification)
// ya se captura sus propios errores, así que esto no debería dispararse nunca en
// operación normal. Pero sin ESTO, cualquier cosa que se les escape (o cualquier
// código futuro que olvide un try/catch) mata el proceso completo desde Node 15+
// en vez de solo fallar esa operación — desconectando a todos los usuarios
// conectados por un error que en la mayoría de los casos ni siquiera los afecta
// a ellos directamente.
import { reportError } from "./reportError";

export function registerProcessErrorHandlers(): void {
  process.on("unhandledRejection", (reason) => {
    // Una promesa rechazada sin capturar casi siempre viene de una tarea de
    // fondo aislada (un timer, un fire-and-forget) — no corrompe el estado del
    // proceso en sí, así que registrar y seguir corriendo es más seguro que
    // tumbar la conexión de todo el mundo por un solo error transitorio.
    // Va a ErrorLog además de a consola: si solo queda en el log de pm2,
    // nadie se entera hasta que alguien entra al servidor a buscarlo.
    reportError(reason, { source: "process.unhandledRejection" });
  });

  process.on("uncaughtException", (err) => {
    // Una excepción sincrónica sin capturar sí puede dejar el proceso en un
    // estado indefinido — acá sí seguimos la recomendación de Node de no
    // seguir corriendo, pero salimos con un código de error controlado (pm2 lo
    // reinicia solo en producción) en vez de dejar que el crash sea silencioso
    // o deje el puerto a medio cerrar.
    reportError(err, { source: "process.uncaughtException" });
    // Se le da un instante a la escritura antes de salir; si no alcanza, se
    // pierde ese registro, que es preferible a demorar el reinicio.
    setTimeout(() => process.exit(1), 200);
  });
}
