import { prisma } from "./prisma";

export type LegalDocumentType = "TERMS" | "PRIVACY";

// Texto por defecto — se usa mientras no exista una fila en LegalDocument
// para ese tipo (o sea, hasta que alguien lo edite desde el panel de DEV).
// Verbatim del borrador entregado 2026-09-04 — no cambiar la redacción acá,
// solo el panel de DEV debe modificar el contenido real (esto queda como
// el "de fábrica" al que se puede volver).
export const DEFAULT_TERMS_CONTENT = `LATIN LOVE
Términos y Condiciones de Uso
Latin-Love.com · Versión borrador — 4 de septiembre de 2026

IMPORTANTE: Este documento es un borrador de trabajo para cumplir con el requisito de Meta de tener Términos de Servicio publicados, y como punto de partida operativo. No sustituye asesoría legal. Debe ser revisado por un abogado antes de publicarse, en especial las cláusulas de limitación de responsabilidad, resolución de disputas y ley aplicable, que deben ajustarse a los países donde Latin Love tendrá usuarios (Latinoamérica, Egipto y Emiratos Árabes Unidos).

1. Aceptación de los términos

Al crear una cuenta, acceder o usar Latin-Love.com ("el Servicio"), la persona usuaria acepta estos Términos y Condiciones en su totalidad. Si no está de acuerdo, no debe usar el Servicio.

2. Elegibilidad

• El Servicio es exclusivamente para personas mayores de 18 años.
• Al registrarse, la persona usuaria declara que tiene la edad mínima requerida y capacidad legal para aceptar estos términos.
• Latin Love puede solicitar verificación de edad o identidad en cualquier momento y suspender cuentas que no puedan confirmarla.

3. Descripción del servicio

Latin Love es una plataforma para conocer personas y crear conexiones, que incluye funciones como perfiles, mensajería, traducción automática de conversaciones y contenido para facilitar el conocimiento mutuo entre personas usuarias. El Servicio no garantiza encontrar pareja, ni la veracidad total de la información que otras personas usuarias publiquen en su perfil.

4. Registro de cuenta

• La persona usuaria es responsable de mantener la confidencialidad de su contraseña y de toda actividad realizada desde su cuenta.
• La información proporcionada en el registro y en el perfil debe ser veraz y actualizarse cuando cambie.
• No está permitido crear más de una cuenta con fines de suplantación, fraude o evasión de una suspensión previa.

5. Conducta esperada y contenido prohibido

Al usar Latin Love, la persona usuaria se compromete a no:

• Publicar contenido sexualmente explícito, violento, discriminatorio o ilegal.
• Acosar, amenazar o discriminar a otras personas usuarias.
• Suplantar la identidad de otra persona o crear perfiles falsos.
• Usar el Servicio con fines comerciales no autorizados, incluyendo publicidad, reclutamiento o solicitud de dinero a otras personas usuarias.
• Intentar vulnerar la seguridad de la plataforma, extraer datos de forma automatizada (scraping) o interferir con su funcionamiento.

Latin Love puede eliminar contenido y suspender o cerrar cuentas que incumplan estas reglas, con o sin previo aviso, según la gravedad de la infracción.

6. Verificación de perfiles y seguridad

Latin Love puede ofrecer herramientas de verificación de identidad, bloqueo y reporte de usuarios, y recomendaciones de seguridad para encuentros presenciales. Estas herramientas ayudan a reducir riesgos, pero no eliminan la responsabilidad de cada persona usuaria de tomar precauciones razonables al conocer a alguien, especialmente en un primer encuentro presencial.

7. Contenido generado por la persona usuaria

La persona usuaria conserva los derechos sobre las fotos, textos, audios y videos que publique, pero otorga a Latin Love una licencia no exclusiva, mundial y libre de regalías para mostrar, almacenar y procesar ese contenido con el único fin de operar y promocionar el Servicio (por ejemplo, mostrar el perfil a otras personas usuarias).

8. Pagos y suscripciones

Si Latin Love ofrece funciones de pago o suscripciones premium, las condiciones específicas de precio, renovación y cancelación se detallarán al momento de la compra y se incorporan por referencia a estos Términos. [Sección a completar cuando se defina el modelo de monetización.]

9. Terminación de la cuenta

• La persona usuaria puede eliminar su cuenta en cualquier momento desde la configuración del Servicio.
• Latin Love puede suspender o cerrar una cuenta que incumpla estos Términos, incluyendo el uso por parte de menores de edad, actividad fraudulenta o comportamiento abusivo hacia otras personas usuarias.

10. Limitación de responsabilidad

En la medida permitida por la ley aplicable, Latin Love no será responsable por daños indirectos, incidentales o consecuentes derivados del uso del Servicio, incluyendo interacciones o encuentros con otras personas usuarias, cuya conducta está fuera del control de la plataforma. Esta cláusula debe adaptarse a los límites que cada jurisdicción permita.

11. Indemnización

La persona usuaria acepta indemnizar a Latin Love frente a reclamaciones de terceros derivadas del incumplimiento de estos Términos o del uso indebido del Servicio.

12. Ley aplicable y resolución de disputas

[Sección pendiente de definir con asesoría legal: se recomienda establecer una ley aplicable y un mecanismo de resolución de disputas claros, considerando que Latin Love operará con usuarios en Latinoamérica, Egipto y Emiratos Árabes Unidos, jurisdicciones con marcos legales distintos.]

13. Modificaciones a estos términos

Latin Love puede actualizar estos Términos periódicamente. Se notificará a las personas usuarias sobre cambios importantes a través del sitio o por correo electrónico, indicando la fecha de la última actualización.

14. Contacto

Para preguntas sobre estos Términos y Condiciones, la persona usuaria puede escribir a: [correo de contacto legal de Latin-Love.com — completar antes de publicar].`;

export const DEFAULT_PRIVACY_CONTENT = `LATIN LOVE
Política de Privacidad
Latin-Love.com · Versión borrador — 4 de septiembre de 2026

IMPORTANTE: Este documento es un borrador de trabajo redactado para cumplir con el requisito de Meta de tener una Política de Privacidad publicada, y como punto de partida operativo. No sustituye asesoría legal. Antes de publicarlo, un abogado debe revisarlo y adaptarlo a las leyes de protección de datos de cada país donde operará Latin Love (por ejemplo, normativas de datos personales en los países de Latinoamérica donde tendrán usuarios, la Ley de Protección de Datos de Egipto y la PDPL de Emiratos Árabes Unidos), ya que estos requisitos varían y cambian con el tiempo.

1. Introducción

Latin Love ("nosotros", "la plataforma", "Latin-Love.com") es un servicio en línea para conocer personas y crear conexiones. Esta Política de Privacidad explica qué información recopilamos de las personas usuarias, cómo la usamos, con quién la compartimos y qué derechos tienen sobre ella.

Al crear una cuenta o usar la plataforma, la persona usuaria acepta las prácticas descritas en este documento. Si no está de acuerdo, no debe registrarse ni usar el servicio.

2. Quién puede usar Latin Love

• El servicio está dirigido exclusivamente a personas mayores de 18 años. No recopilamos intencionalmente información de menores de edad.
• Si detectamos o se nos notifica que una cuenta pertenece a un menor de edad, la eliminaremos junto con su información asociada.

3. Información que recopilamos

Recopilamos las siguientes categorías de información:

• Datos de registro: nombre, correo electrónico, número de teléfono, fecha de nacimiento y contraseña (almacenada de forma cifrada).
• Datos de perfil: fotografías, género, orientación e intereses, ubicación aproximada o ciudad, biografía y preferencias de pareja.
• Contenido generado por la persona usuaria: mensajes enviados dentro de la plataforma, respuestas a preguntas del perfil, y cualquier audio o video breve que decida subir.
• Datos de verificación: información usada para confirmar que un perfil es auténtico (por ejemplo, una selfie de verificación), cuando esa función esté disponible.
• Datos técnicos: dirección IP, tipo de dispositivo, sistema operativo, identificadores de publicidad e información de cookies.
• Datos de uso: interacciones dentro de la app o el sitio, como perfiles vistos, coincidencias y funciones utilizadas.

4. Cómo usamos la información

• Para crear y operar la cuenta, mostrar el perfil a otras personas usuarias y sugerir coincidencias.
• Para la traducción automática de conversaciones entre personas que hablan distintos idiomas.
• Para verificar la identidad y reducir perfiles falsos, fraudulentos o duplicados.
• Para la seguridad de la comunidad: detectar comportamiento abusivo, spam o actividad sospechosa, y responder a reportes y bloqueos.
• Para comunicarnos sobre la cuenta (confirmaciones, alertas de seguridad, actualizaciones del servicio).
• Para publicidad y marketing propio, incluyendo campañas en redes sociales, siempre respetando las preferencias de privacidad configuradas.
• Para cumplir obligaciones legales y responder a solicitudes válidas de autoridades.

5. Base para el tratamiento de datos

Tratamos la información porque la persona usuaria da su consentimiento al registrarse, porque es necesario para prestar el servicio que solicita (ejecución de un contrato), o porque tenemos un interés legítimo en mantener la plataforma segura y funcional. Cuando la ley local lo exija, solicitaremos un consentimiento específico adicional.

6. Con quién compartimos información

• No vendemos datos personales a terceros.
• Compartimos información con proveedores que nos ayudan a operar el servicio (alojamiento en la nube, envío de correos, procesamiento de pagos, herramientas de moderación y análisis), bajo acuerdos de confidencialidad.
• Compartimos información con otras personas usuarias únicamente en la medida necesaria para el funcionamiento del servicio (por ejemplo, lo que se muestra en el perfil público).
• Podemos divulgar información si la ley lo exige, para proteger derechos, seguridad o propiedad de Latin Love o de terceros, o en caso de investigación de fraude o abuso.
• Si la empresa participa en una fusión, adquisición o venta de activos, la información podría transferirse como parte de esa operación, con notificación previa a las personas usuarias.

7. Transferencias internacionales

Latin Love puede operar con usuarios en distintos países (incluyendo mercados de Latinoamérica, Egipto y Emiratos Árabes Unidos) y utilizar proveedores de servicios ubicados en otros países. Cuando transferimos datos personales fuera del país de origen de la persona usuaria, aplicamos medidas contractuales y técnicas razonables para proteger esa información conforme a la ley aplicable.

8. Retención de datos

Conservamos la información mientras la cuenta esté activa y por un período adicional razonable después de su eliminación, en la medida necesaria para cumplir obligaciones legales, resolver disputas y hacer cumplir nuestros acuerdos. Los criterios exactos de retención deben definirse junto con el equipo legal antes de la publicación final de esta política.

9. Seguridad de la información

• Usamos cifrado para contraseñas y para las conexiones entre el dispositivo de la persona usuaria y nuestros servidores.
• Limitamos el acceso interno a la información personal según el principio de necesidad de conocer.
• Ninguna plataforma puede garantizar seguridad absoluta; se recomienda a las personas usuarias no compartir información financiera o extremadamente sensible dentro de los chats.

10. Derechos de la persona usuaria

Dependiendo del país de residencia, la persona usuaria puede tener derecho a:

• Acceder a la información personal que tenemos sobre ella.
• Solicitar la corrección de datos inexactos.
• Solicitar la eliminación de su cuenta y datos asociados.
• Solicitar una copia portable de su información.
• Oponerse u optar por no recibir comunicaciones de marketing en cualquier momento.

Estas solicitudes pueden hacerse desde la configuración de la cuenta o escribiendo al correo de contacto indicado al final de este documento.

11. Cookies y tecnologías similares

Usamos cookies y tecnologías similares para mantener la sesión iniciada, recordar preferencias, medir el rendimiento del sitio y de las campañas publicitarias (incluyendo el Meta Pixel), y personalizar la experiencia. La persona usuaria puede gestionar las cookies desde la configuración de su navegador; desactivar algunas cookies puede limitar funciones del servicio.

12. Privacidad de menores

El servicio no está dirigido a menores de 18 años y no recopilamos intencionalmente su información. Si un padre, madre o tutor cree que un menor ha creado una cuenta, puede contactarnos para solicitar su eliminación.

13. Cambios a esta política

Podemos actualizar esta Política de Privacidad periódicamente. Notificaremos cambios importantes a través del sitio o por correo electrónico, e indicaremos la fecha de la última actualización al inicio del documento.

14. Contacto

Para preguntas sobre esta Política de Privacidad o para ejercer los derechos descritos, la persona usuaria puede escribir a: [correo de contacto/privacidad de Latin-Love.com — completar antes de publicar].`;

function defaultContentFor(type: LegalDocumentType): string {
  return type === "TERMS" ? DEFAULT_TERMS_CONTENT : DEFAULT_PRIVACY_CONTENT;
}

export interface LegalContentResult {
  type: LegalDocumentType;
  content: string;
  // null significa "nunca se editó desde el panel, esto es el texto por
  // defecto embebido en el código" — el panel de DEV lo muestra distinto a
  // una fecha real de edición.
  updatedAt: Date | null;
}

export async function getLegalContent(type: LegalDocumentType): Promise<LegalContentResult> {
  const row = await prisma.legalDocument.findUnique({ where: { type } });
  if (row) return { type, content: row.content, updatedAt: row.updatedAt };
  return { type, content: defaultContentFor(type), updatedAt: null };
}

export async function setLegalContent(
  type: LegalDocumentType,
  content: string,
  updatedBy: string
): Promise<LegalContentResult> {
  const row = await prisma.legalDocument.upsert({
    where: { type },
    create: { type, content, updatedBy },
    update: { content, updatedBy },
  });
  return { type, content: row.content, updatedAt: row.updatedAt };
}
