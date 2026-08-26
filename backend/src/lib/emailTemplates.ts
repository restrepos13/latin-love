// Table-based layout with inline styles only — email clients (Outlook, Gmail)
// strip <style> tags and don't reliably support flexbox/grid.
const FONT_STACK =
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
