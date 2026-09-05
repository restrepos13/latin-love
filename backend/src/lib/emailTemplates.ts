// Table-based layout with inline styles only — email clients (Outlook, Gmail)
// strip <style> tags and don't reliably support flexbox/grid.
export const FONT_STACK =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

interface CodeEmailContent {
  heading: string;
  subheading: string;
  code: string;
  footerNote: string;
}

// Layout compartido por los correos de "código de 6 dígitos" (verificación de
// email, reset de contraseña) — misma tarjeta con marca, distinto texto.
function codeEmailLayout({ heading, subheading, code, footerNote }: CodeEmailContent): string {
  const year = new Date().getFullYear();

  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#f5f4f6;font-family:${FONT_STACK};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f4f6;padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background-color:#ffffff;border-radius:16px;">
            <tr>
              <td style="padding:32px 32px 0 32px;text-align:center;">
                <span style="font-size:22px;font-weight:800;color:#111827;">
                  <span style="color:#e11d48;">&#9829;</span> Latin-love.com
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px 0 32px;text-align:center;">
                <p style="margin:0;font-size:18px;font-weight:700;color:#111827;">${heading}</p>
                <p style="margin:8px 0 0 0;font-size:14px;color:#6b7280;">${subheading}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 32px;text-align:center;">
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;background-color:#ffe4e6;border-radius:12px;">
                  <tr>
                    <td style="padding:18px 28px;">
                      <span style="font-size:36px;font-weight:800;letter-spacing:10px;color:#9f1239;">${code}</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 32px 32px;text-align:center;">
                <p style="margin:0;font-size:13px;color:#9ca3af;">${footerNote}</p>
              </td>
            </tr>
          </table>
          <p style="margin:20px 0 0 0;font-size:12px;color:#9ca3af;">&copy; ${year} Latin-love.com</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function verificationCodeEmail(code: string): string {
  return codeEmailLayout({
    heading: "Tu código de verificación",
    subheading: "Úsalo para confirmar tu cuenta.",
    code,
    footerNote: "Vence en 15 minutos. Si tú no pediste este código, ignora este correo.",
  });
}

export function passwordResetCodeEmail(code: string): string {
  return codeEmailLayout({
    heading: "Restablece tu contraseña",
    subheading: "Usa este código para elegir una contraseña nueva.",
    code,
    footerNote:
      "Vence en 15 minutos. Si tú no pediste este cambio, ignora este correo — tu contraseña actual sigue funcionando.",
  });
}

const ROLE_LABEL: Record<string, string> = { DEV: "DEV", ADMIN: "ADMIN" };

// Layout hermano de codeEmailLayout — un botón en vez de un código, para
// transaccionales de una sola persona (invitación de staff, cambio de rol,
// primer match). Separado de campaignEmail: esa lleva pie de "darse de baja"
// (no aplica acá, esto no es marketing) y su contrato pide
// bodyParagraphs/unsubscribeUrl que no tienen sentido para un correo
// operativo puntual.
export function transactionalEmailLayout(opts: { heading: string; body: string; ctaLabel?: string; ctaUrl?: string }): string {
  const year = new Date().getFullYear();
  const ctaHtml =
    opts.ctaLabel && opts.ctaUrl
      ? `<tr>
          <td style="padding:8px 32px 0 32px;text-align:center;">
            <a href="${opts.ctaUrl}" style="display:inline-block;background-color:#e11d48;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;padding:12px 28px;border-radius:999px;">${opts.ctaLabel}</a>
          </td>
        </tr>`
      : "";

  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#f5f4f6;font-family:${FONT_STACK};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f4f6;padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background-color:#ffffff;border-radius:16px;">
            <tr>
              <td style="padding:32px 32px 0 32px;text-align:center;">
                <span style="font-size:22px;font-weight:800;color:#111827;">
                  <span style="color:#e11d48;">&#9829;</span> Latin-love.com
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px 28px 32px;text-align:center;">
                <p style="margin:0 0 8px 0;font-size:18px;font-weight:700;color:#111827;">${opts.heading}</p>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#6b7280;">${opts.body}</p>
              </td>
            </tr>
            ${ctaHtml}
            <tr><td style="height:28px;"></td></tr>
          </table>
          <p style="margin:20px 0 0 0;font-size:12px;color:#9ca3af;">&copy; ${year} Latin-love.com</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function staffInviteEmail(role: "DEV" | "ADMIN", inviteUrl: string): string {
  return transactionalEmailLayout({
    heading: `Te invitaron al equipo de Latin-love.com`,
    body: `Te dieron acceso de <strong>${ROLE_LABEL[role]}</strong> al panel interno. Este link vence en 7 días y solo funciona una vez — elige tu contraseña para activar la cuenta.`,
    ctaLabel: "Configurar mi cuenta",
    ctaUrl: inviteUrl,
  });
}

export function staffRoleChangedEmail(role: "DEV" | "ADMIN"): string {
  return transactionalEmailLayout({
    heading: "Tu acceso en Latin-love.com cambió",
    body: `Tu cuenta ahora tiene acceso de <strong>${ROLE_LABEL[role]}</strong> al panel interno. Si no esperabas este cambio, avísale a tu equipo.`,
  });
}

// Se manda cuando un personaje destacado (ver NpcMatchBehavior) le devuelve
// el match a una persona real — ver npcSwipeScheduler.ts. Deliberadamente
// genérico: el mismo correo que mandaría cualquier app de citas por un match
// nuevo, sin ninguna pista de que del otro lado hay un personaje.
export function firstMatchEmail(matchName: string, chatUrl: string): string {
  return transactionalEmailLayout({
    heading: "¡Hiciste tu primer match! 💕",
    body: `Hiciste match con <strong>${matchName}</strong>. Nunca sabes a dónde puede llevar una buena conversación. Habla con ella ahora.`,
    ctaLabel: "Hablar con ella ahora",
    ctaUrl: chatUrl,
  });
}

// Las tres siguientes son el ciclo completo de "borrado con reclamación" —
// ver accountDeletionScheduler.ts y admin.router.ts (rutas de account-claims).
// Ninguna lleva pie de "darse de baja": son estado de cuenta, no marketing.
export function accountDeletedEmail(claimUrl: string): string {
  return transactionalEmailLayout({
    heading: "Tu cuenta en Latin-love.com fue eliminada",
    body: `Un miembro de nuestro equipo eliminó tu cuenta. Si crees que fue un error, tienes <strong>30 días</strong> para reclamarla — después de eso, tus datos se borran para siempre y no hay vuelta atrás.`,
    ctaLabel: "Reclamar mi cuenta",
    ctaUrl: claimUrl,
  });
}

export function accountClaimAcceptedEmail(): string {
  return transactionalEmailLayout({
    heading: "Tu cuenta fue restaurada",
    body: `Revisamos tu reclamación y restauramos tu cuenta por completo. Ya puedes volver a iniciar sesión con tu correo y contraseña de siempre.`,
  });
}

export function accountClaimRejectedEmail(reason: string): string {
  return transactionalEmailLayout({
    heading: "Tu cuenta y tus datos fueron eliminados",
    body: `Revisamos tu reclamación y decidimos no restaurar tu cuenta. Todos tus datos (perfil, fotos, conversaciones) ya se borraron de forma permanente.<br><br><strong>Motivo:</strong> ${reason}`,
  });
}

// Se manda una sola vez (ver incompleteSignupNudge.ts) a quien se registró
// pero nunca llegó a crear su Profile. Transaccional, no campaña: es sobre
// terminar la cuenta propia que ya empezaron, no una promoción — sin pie de
// "darse de baja". El texto cambia un poco según si ya subió fotos o no,
// para que se sienta específico ("ya casi terminas") en vez de genérico.
export function incompleteSignupReminderEmail(hasPhotos: boolean, resumeUrl: string): string {
  return transactionalEmailLayout({
    heading: hasPhotos ? "Ya casi terminas tu perfil" : "Te falta terminar tu perfil",
    body: hasPhotos
      ? `Ya subiste tus fotos, pero no llegaste a terminar tu perfil — te faltan solo un par de pasos para empezar a conocer gente.`
      : `Creaste tu cuenta en Latin-love.com pero no llegaste a armar tu perfil. Termínalo para empezar a conocer gente de Latinoamérica.`,
    ctaLabel: "Terminar mi perfil",
    ctaUrl: resumeUrl,
  });
}

export interface CampaignEmailContent {
  heading: string;
  bodyParagraphs: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  unsubscribeUrl: string;
}

// Layout hermano de codeEmailLayout (mismo header de marca, misma tarjeta),
// no una extensión de esa función — el "código de 6 dígitos" no encaja con
// contenido de campaña (varios párrafos, botón opcional). Tanto las
// plantillas escritas a mano como las generadas por IA pasan por acá, así el
// HTML final siempre es válido y visualmente consistente sin importar qué lo
// generó — el texto del modelo nunca se inserta como HTML crudo.
export function campaignEmail({ heading, bodyParagraphs, ctaLabel, ctaUrl, unsubscribeUrl }: CampaignEmailContent): string {
  const year = new Date().getFullYear();
  const paragraphsHtml = bodyParagraphs
    .map((p) => `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#374151;">${p}</p>`)
    .join("");
  const ctaHtml =
    ctaLabel && ctaUrl
      ? `<tr>
          <td style="padding:8px 32px 0 32px;text-align:center;">
            <a href="${ctaUrl}" style="display:inline-block;background-color:#e11d48;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;padding:12px 28px;border-radius:999px;">${ctaLabel}</a>
          </td>
        </tr>`
      : "";

  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#f5f4f6;font-family:${FONT_STACK};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f4f6;padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background-color:#ffffff;border-radius:16px;">
            <tr>
              <td style="padding:32px 32px 0 32px;text-align:center;">
                <span style="font-size:22px;font-weight:800;color:#111827;">
                  <span style="color:#e11d48;">&#9829;</span> Latin-love.com
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px 0 32px;">
                <p style="margin:0 0 16px 0;font-size:19px;font-weight:700;color:#111827;text-align:center;">${heading}</p>
                ${paragraphsHtml}
              </td>
            </tr>
            ${ctaHtml}
            <tr>
              <td style="padding:28px 32px 0 32px;text-align:center;">
                <p style="margin:0;font-size:12px;color:#9ca3af;">
                  <a href="${unsubscribeUrl}" style="color:#9ca3af;text-decoration:underline;">Dejar de recibir estos correos</a>
                </p>
              </td>
            </tr>
          </table>
          <p style="margin:20px 0 0 0;font-size:12px;color:#9ca3af;">&copy; ${year} Latin-love.com</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
