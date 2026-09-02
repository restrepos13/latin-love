# Integración Latin Love → Sara: Conversation Handoff

Este documento es para el equipo de Sara. Describe cómo Sara recibe el contexto
estructurado de un usuario cuando el personaje IA de Latin Love le comparte su
número de contacto y la conversación "pasa" a Sara.

## Resumen del flujo

```
Usuario chatea con un personaje en Latin Love
          │
          ▼
El personaje comparte su número (confianza suficiente, o se lo pidieron)
          │
          ▼
Latin Love arma el contexto y crea un Handoff (persistido, con su propio ID)
          │
          ├── PUSH: POST al webhook de Sara (reintenta si falla)
          │
          └── PULL (respaldo): Sara puede pedirlo por su cuenta con GET
```

Latin Love nunca comparte su base de datos con Sara. Todo pasa por HTTP, con
un contrato pequeño y versionado — no la conversación completa, solo lo que
Sara necesita para continuar.

## El contrato: `ConversationHandoff` v1

```json
{
  "event_type": "conversation.handoff.created",
  "version": 1,
  "handoff_id": "550e8400-e29b-41d4-a716-446655440000",
  "created_at": "2026-09-02T14:00:00.000Z",
  "npc": {
    "external_id": "cktx7a1b0000abcd5678wxyz",
    "name": "María José",
    "archetype": "La Romántica Clásica"
  },
  "user": {
    "external_id": "cktx8c3d0000abcd9012mnop",
    "name": "Andrés",
    "city": "Bogotá",
    "country": "Colombia",
    "primary_language": "es"
  },
  "context": {
    "trust": 45,
    "interest": 85,
    "comfort": 82,
    "summary": "Conversación genuina y de ritmo relajado. Comparten sentirse atrapados en sus ciudades y valorar la autenticidad...",
    "key_facts": [
      "Es de Bogotá, Colombia",
      "Trabaja en tecnología",
      "Usa lo-fi para concentrarse"
    ],
    "promises": [],
    "contact_phone_shared": "57 3108790168"
  }
}
```

**Campos:**

| Campo | Tipo | Notas |
|---|---|---|
| `event_type` | string | Siempre `"conversation.handoff.created"` en v1. |
| `version` | number | `1`. Un cambio incompatible del contrato sube este número, nunca reescribe v1. |
| `handoff_id` | string | UUIDv4. ID único y estable de este traspaso puntual (no del usuario ni del personaje). **Es la clave de idempotencia** — ver abajo. |
| `test` | `true` \| ausente | Solo presente (y siempre `true`) en un envío manual de prueba que dispara Latin Love a pedido — nunca en un traspaso real. Ausente = evento real. Ver "Pruebas antes de producción" más abajo. |
| `created_at` | string | ISO 8601, cuándo Latin Love generó el traspaso. |
| `npc.external_id` | string | **El ID interno permanente del personaje en Latin Love** — no un token generado aparte. Se asigna una sola vez al crear el personaje, nunca cambia, nunca se reutiliza aunque el personaje se borre. Es el mismo valor para ese personaje en todos los traspasos que genere, para siempre. Opaco (no asuman formato), pero sí es la identidad estable que pueden usar como la suya. |
| `npc.name`, `npc.archetype` | string \| null | Descriptivos, para que Sara pueda presentarse como el mismo personaje. |
| `user.external_id` | string | **El ID interno permanente del usuario real en Latin Love** — mismo criterio que `npc.external_id`: se asigna una sola vez al crear la cuenta, nunca cambia mientras la cuenta exista, nunca se reutiliza. Es el identificador que deben guardar como `playerId` u equivalente — el mismo usuario siempre va a traer este mismo valor, en este traspaso y en cualquier otro futuro. |
| `user.name`, `user.city`, `user.country`, `user.primary_language` | string \| null | Lo que Latin Love tiene del perfil del usuario. Puede venir `null` si el usuario no lo llenó. |
| `context.trust` / `interest` / `comfort` | number (0-100) | Qué tan avanzada estaba la relación con ese personaje al momento del traspaso. |
| `context.summary` | string \| null | Resumen en español generado por IA de toda la conversación hasta el traspaso — no el transcript literal. |
| `context.key_facts` | string[] | Hechos puntuales que el personaje aprendió del usuario. |
| `context.promises` | string[] | Compromisos pendientes que el personaje hizo (ej. "prometió recomendarle un lugar"). |
| `context.contact_phone_shared` | string \| null | El número que el personaje compartió — el evento que disparó este traspaso. |

**No se manda el transcript de mensajes.** Solo el contexto estructurado de
arriba. Si necesitan un campo adicional dentro de `context`, dígannos cuál y
lo agregamos explícitamente al contrato — no hay whitelist nuestra que
consultar del lado de Latin Love, la definen ustedes según lo que su pipeline
realmente necesite.

## Vía 1: Webhook (push)

Latin Love hace `POST` a la URL que ustedes nos den, con el contrato de
arriba como body.

**Headers:**

```
Content-Type: application/json
Authorization: Bearer <HANDOFF_API_KEY>
X-LatinLove-Signature: sha256=<HMAC-SHA256 hex del body crudo, con HANDOFF_WEBHOOK_SIGNING_SECRET>
X-Handoff-Id: <mismo valor que handoff_id del body>
X-Correlation-Id: <mismo valor que handoff_id del body>
```

Latin Love manda **las dos cosas a la vez** (Bearer + firma) — ustedes dijeron
que soportan ambas, así que las mandamos juntas por defecto en vez de elegir
una. Si prefieren validar solo una de las dos, o quieren otro nombre/formato
de header para la firma, avísennos — es un cambio de una línea de nuestro
lado, ambos secretos son independientes.

`X-LatinLove-Signature` se calcula así (mismo criterio que usa GitHub para
sus webhooks): `hex(HMAC_SHA256(HANDOFF_WEBHOOK_SIGNING_SECRET, raw_body))`,
antepuesto por `sha256=`. Deben calcularlo sobre el **body crudo tal cual
llega** (los bytes exactos, antes de cualquier parseo/reserialización) —
comparar contra un JSON re-serializado por su lado puede no coincidir aunque
el contenido sea "igual", si el orden de las claves cambia.

`X-Handoff-Id`/`X-Correlation-Id` están para que puedan loguear y
correlacionar el request sin tener que parsear el body primero.

**Su endpoint debe:**
1. Validar `Authorization` y/o `X-LatinLove-Signature` (las credenciales se las damos por fuera de este documento, nunca por escrito en un lugar no seguro).
2. Devolver `2xx` tan pronto confirmen que persistieron el handoff — no hace falta esperar a terminar de inicializar la sesión del bot antes de responder.
3. Devolver `5xx` (o no responder) si algo falla del lado de ustedes — Latin Love reintenta automáticamente.
4. **Devolver `conversationCode` en el body de la respuesta 2xx** — ej. `{"conversationCode": "conv_abc123"}`. Latin Love lo lee y lo guarda asociado a este `handoff_id` para referencia/soporte. Si no lo mandan, no pasa nada (el traspaso igual se cuenta como exitoso), simplemente no queda nada guardado de ese lado.

**Reintentos:** si su endpoint responde `5xx`, `429`, o no responde, Latin
Love vuelve a intentar el mismo `handoff_id` — indefinidamente, cada ~10
segundos, hasta que ustedes respondan `2xx` o alguien lo marque como fallido
manualmente del lado nuestro. Un `4xx` distinto de `429` (payload rechazado,
credencial inválida) se considera error suyo y **no se reintenta** — revisen
el error y, si hace falta, usen la Vía 2 para volver a pedirlo.

**Timeout:** si su endpoint no responde en 10 segundos, Latin Love corta la
conexión y lo trata como error reintentable (mismo comportamiento que un
`5xx`).

## Vía 2: Pull (respaldo)

Si perdieron un webhook, quieren reconciliar, o prefieren pedir el contexto
en vez de esperarlo, pueden pedirlo directamente:

```http
GET /integrations/sara/handoffs/{handoff_id}
Authorization: Bearer <SARA_SERVICE_API_KEY>
```

- Devuelve exactamente el mismo contrato v1 de arriba (misma función interna
  que arma el webhook — nunca van a recibir una forma distinta según la vía).
- `404` si el `handoff_id` no existe.
- `401` si la credencial falta o es inválida.
- `503` si la integración no está configurada del lado de Latin Love (no
  debería pasarles en producción una vez esté todo conectado).
- Tiene rate limiting — este endpoint es para reconciliación puntual, no para
  sondear el estado de todos los handoffs en un loop.

**Nota de seguridad:** `SARA_SERVICE_API_KEY` es una credencial DISTINTA de
`HANDOFF_API_KEY` (la que Latin Love usa para llamarlos) y de
`HANDOFF_WEBHOOK_SIGNING_SECRET` (la que firma el body del webhook). Las tres
son secretos independientes, rotables por separado — el backend de Latin Love
literalmente no arranca si dos de las tres llegan a configurarse con el mismo
valor. Las tres deben tener **al menos 32 caracteres** (generadas al azar, no
una frase memorable) — tampoco arranca si alguna es más corta.

## Pruebas antes de producción

Como no tenemos un ambiente de staging permanente del lado de Latin Love,
para la primera prueba end-to-end disparamos manualmente un traspaso ya
existente marcado `"test": true` en el contrato (ver la tabla de campos
arriba) — llega exactamente por el mismo webhook, con la misma firma y el
mismo `Authorization`, pero con ese campo puesto para que puedan tratarlo
como prueba y no como un evento real. Cuando estemos listos para la primera
prueba, les avisamos y coordinamos el `handoff_id` que van a recibir.

## Idempotencia (importante)

El mismo `handoff_id` puede llegarles más de una vez — por un reintento
nuestro, por un timeout de red donde su `2xx` no nos llegó pero el mensaje sí,
o porque ustedes mismos lo pidieron por la Vía 2 después de haberlo recibido
ya por webhook.

**Deben procesar cada `handoff_id` una sola vez.** El patrón recomendado:

```
al recibir un handoff_id:
  si ya existe una fila con ese handoff_id en su base:
    responder 200 sin volver a crear nada (ya está procesado)
  si no:
    crear la fila / sesión, con handoff_id como unique constraint
    responder 200
```

Del lado de Latin Love ya está garantizado que un mismo traspaso real (una
misma conversación llegando al punto de compartir el número) nunca genera más
de un `handoff_id` distinto — así que la deduplicación de ustedes solo tiene
que cubrir reintentos/duplicados de entrega, no duplicados de origen.

## Lo que Latin Love garantiza

- El handoff se persiste **antes** de intentar entregarlo — si Sara está
  caída, el contexto no se pierde, se reintenta cuando Sara vuelva.
- Nunca se manda la conversación completa, solo el contexto estructurado.
- Latin Love nunca vuelve a llamarlos por cada mensaje del usuario — el
  handoff es un evento único por conversación, no un flujo continuo.

## Lo que Sara debe garantizar

- Autenticar cada webhook recibido y cada respuesta al pull.
- Procesar de forma idempotente por `handoff_id`.
- Persistir el contexto y asociarlo a su propia sesión de usuario.
- Responder `2xx` solo cuando el contexto quedó realmente guardado.
