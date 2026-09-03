# Integración Latin Love → Sara: Conversation Handoff

Este documento es para el equipo de Sara. Describe cómo Sara recibe el contexto
estructurado de un usuario cuando el personaje IA de Latin Love le comparte su
número de contacto y la conversación "pasa" a Sara.

**Ninguno de los tres secretos** (`HANDOFF_API_KEY`, `SARA_SERVICE_API_KEY`,
`HANDOFF_WEBHOOK_SIGNING_SECRET`) aparece en este documento, en el código, ni
en ningún commit — se intercambian aparte, por un canal seguro, de acuerdo.
Este documento describe únicamente el formato de los headers.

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
  "externalUserId": "cktx8c3d0000abcd9012mnop",
  "characterCode": "cktx7a1b0000abcd5678wxyz",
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

**Campos — lista final, con tipo y límite exacto de cada uno:**

| Campo | Tipo | Límite real (validado en nuestro código) |
|---|---|---|
| `event_type` | string | Siempre `"conversation.handoff.created"` en v1. |
| `version` | integer | Siempre `1`. Un cambio incompatible sube este número, nunca reescribe v1. |
| `handoff_id` | string | UUIDv4 — 36 caracteres, formato fijo (`xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`). |
| `test` | `true` \| ausente | Solo presente (siempre `true`) en un envío manual de prueba — ausente en cualquier evento real. |
| `created_at` | string | ISO 8601 (`YYYY-MM-DDTHH:mm:ss.sssZ`). |
| `externalUserId` | string | Mismo valor que `user.external_id` — alias en la raíz del payload, agregado a pedido de Sara. |
| `characterCode` | string | Mismo valor que `npc.external_id` — alias en la raíz del payload, agregado a pedido de Sara. |
| `npc.external_id` | string | ID interno permanente (formato cuid, ~25 caracteres alfanuméricos). Fijo para siempre por personaje, nunca se reutiliza. |
| `npc.name` | string \| null | Sin tope máximo forzado hoy (en la práctica, nombre real corto). |
| `npc.archetype` | string \| null | Máximo 60 caracteres. |
| `user.external_id` | string | Mismo formato que `npc.external_id` — el identificador estable para usar como `playerId`. |
| `user.name` | string \| null | Sin tope máximo forzado hoy (en la práctica, nombre real corto). |
| `user.city` | string \| null | Máximo 100 caracteres. |
| `user.country` | string \| null | Uno de 194 nombres de país en español (lista ISO cerrada), máximo ~35 caracteres. |
| `user.primary_language` | string \| null | Código de idioma de 2 letras (ej. `"es"`, `"en"`). |
| `context.trust` | integer | 0 a 100 inclusive. |
| `context.interest` | integer | 0 a 100 inclusive. |
| `context.comfort` | integer | 0 a 100 inclusive. |
| `context.summary` | string \| null | Máximo 1500 caracteres. |
| `context.key_facts` | string[] | Máximo 20 elementos, cada uno máximo 200 caracteres. |
| `context.promises` | string[] | Máximo 10 elementos, cada uno máximo 200 caracteres. |
| `context.contact_phone_shared` | string \| null | Máximo 30 caracteres. |

`npc.name` y `user.name` son los únicos dos campos sin un tope máximo forzado
hoy en nuestra base — si necesitan una garantía dura ahí también, avísennos y
lo agregamos (es un cambio de una línea, pero afecta el perfil real de
cualquier usuario, así que preferimos agregarlo a pedido en vez de
adivinar un número).

**No se manda el transcript de mensajes.** Solo el contexto estructurado de
arriba. Si necesitan un campo adicional dentro de `context`, dígannos cuál y
lo agregamos explícitamente al contrato.

**Sobre "characterCode"**: si se refieren a un identificador del personaje
distinto del que ya mandamos, es el mismo campo — `npc.external_id` es
nuestro identificador permanente del personaje, úsenlo como su
`characterCode`. Si necesitan algo adicional ahí, avísennos qué.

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

**Reintentos:** si su endpoint responde `5xx`, `429`, o `409` (ver abajo), o
no responde, Latin Love vuelve a intentar el mismo `handoff_id` —
indefinidamente, hasta que ustedes respondan `2xx` o alguien lo marque como
fallido manualmente del lado nuestro. Un `4xx` distinto de esos (payload
rechazado, credencial inválida) se considera error suyo y **no se
reintenta** — revisen el error y, si hace falta, usen la Vía 2 para volver a
pedirlo.

**`409 handoff_in_progress` y `Retry-After`:** ya lo contemplamos. Si
responden `409` (por dos reintentos simultáneos mientras todavía están
creando la conversación), lo tratamos como reintentable, no como fallo — y si
mandan el header `Retry-After` (en segundos, o como fecha HTTP), esperamos
exactamente eso antes de volver a intentar ese `handoff_id`, en vez de
reintentar cada ~10 segundos sin más. Sin `Retry-After`, cae al ritmo normal
(~10s).

**Timeout:** si su endpoint no responde en 10 segundos, Latin Love corta la
conexión y lo trata como error reintentable (mismo comportamiento que un
`5xx`).

## Vía 2: Pull (respaldo)

Si perdieron un webhook, quieren reconciliar, o prefieren pedir el contexto
en vez de esperarlo, pueden pedirlo directamente:

```http
GET {LATINLOVE_API_BASE}/integrations/sara/handoffs/{handoff_id}
Authorization: Bearer <SARA_SERVICE_API_KEY>
```

`LATINLOVE_API_BASE` = `https://api.latin-love.com`.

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
