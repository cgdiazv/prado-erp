const FONT_STACK = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";
const CHRISTMAS_RED = '#B80F1E';
const CHRISTMAS_GREEN = '#22C55E';
const PRADO_GREEN = '#0a9d73';

export const HOLIDAY_CARD_EMAIL_SUBJECT =
  'Happy Holidays from Prado | ¡Felices Fiestas de parte de Prado!';

export interface HolidayCardEmailParams {
  customerName?: string;
  organizationName?: string;
  baseUrl?: string;
  lng?: 'en' | 'es';
}

function escapeEmailHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildHolidayCardUrl(
  baseUrl: string,
  customerName?: string,
  lng: 'en' | 'es' = 'en'
): string {
  const cleanBase = (baseUrl || 'https://pradojob.com').replace(/\/+$/, '');
  const safeLng = lng === 'es' ? 'es' : 'en';
  const firstName = (customerName || '').trim().split(/\s+/)[0] || '';
  if (!firstName) return `${cleanBase}/${safeLng}/holiday-card`;
  return `${cleanBase}/${safeLng}/holiday-card?name=${encodeURIComponent(firstName)}`;
}

export function buildHolidayCardEmailHtml({
  customerName = '',
  organizationName = '',
  baseUrl = 'https://pradojob.com',
  lng = 'en',
}: HolidayCardEmailParams = {}): string {
  const cleanBase = (baseUrl || 'https://pradojob.com').replace(/\/+$/, '');
  const firstName = (customerName || '').trim().split(/\s+/)[0] || '';
  const safeFirstName = escapeEmailHtml(firstName);
  const safeOrg = escapeEmailHtml((organizationName || '').trim());
  const cardUrl = buildHolidayCardUrl(cleanBase, customerName, lng);
  const safeCardUrl = escapeEmailHtml(cardUrl);
  const dashboardUrl = escapeEmailHtml(`${cleanBase}/${lng === 'es' ? 'es' : 'en'}/dashboard`);
  const blogUrl = escapeEmailHtml(`${cleanBase}/blog`);
  const supportUrl = escapeEmailHtml(`${cleanBase}/support`);
  const footerYear = new Date().getFullYear();

  const greetingHeading = firstName
    ? `Happy Holidays, ${safeFirstName}.`
    : 'Happy Holidays from Prado.';

  const orgLineEn = safeOrg
    ? `Thank you for trusting Prado to help run <strong style="color:#111111;font-weight:600;">${safeOrg}</strong> this year.`
    : 'Thank you for trusting Prado with your field operations this year.';

  const orgLineEs = safeOrg
    ? `Gracias por confiar en Prado para impulsar la operación de <strong style="color:#111111;font-weight:600;">${safeOrg}</strong> este año.`
    : 'Gracias por confiar en Prado para impulsar tu operación en campo este año.';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${escapeEmailHtml(HOLIDAY_CARD_EMAIL_SUBJECT)}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .band-pad { padding-left: 24px !important; padding-right: 24px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:${FONT_STACK};color:#111111;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#ffffff;width:100%;border-collapse:collapse;">
    <tr>
      <td align="center" valign="top" style="padding:0;">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:680px;width:100%;border-collapse:collapse;background-color:#ffffff;">

          <!-- BAND 1: Editorial White Hero -->
          <tr>
            <td class="band-pad" style="padding:36px 44px 36px 44px;background-color:#ffffff;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" valign="middle" style="padding-bottom:34px;">
                    <span style="display:inline-block;width:10px;height:10px;background-color:${CHRISTMAS_RED};border-radius:2px;margin-right:10px;vertical-align:middle;"></span>
                    <span style="font-family:${FONT_STACK};font-size:19px;font-weight:700;letter-spacing:-0.5px;color:#111111;vertical-align:middle;">Prado</span>
                    <span style="font-family:${FONT_STACK};font-size:10px;font-weight:500;letter-spacing:0.12em;text-transform:uppercase;color:#676C74;margin-left:10px;vertical-align:middle;">Holiday Greeting</span>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 10px 0;font-family:${FONT_STACK};font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:${CHRISTMAS_RED};">
                Season&rsquo;s Greetings &bull; Felices Fiestas
              </p>
              <h1 style="margin:0;font-family:${FONT_STACK};font-size:31px;font-weight:400;line-height:38px;letter-spacing:-0.8px;color:#111111;">
                ${greetingHeading}
              </h1>
              <div style="width:24px;height:2px;background-color:${CHRISTMAS_RED};margin-top:14px;margin-bottom:18px;"></div>
              <p style="margin:0 0 10px 0;font-family:${FONT_STACK};font-size:14.5px;line-height:23px;color:#334155;max-width:540px;">
                We prepared a special Christmas card to thank you for your trust and partnership all year long. Click the card below to open it.
              </p>
              <p style="margin:0;font-family:${FONT_STACK};font-size:13.5px;line-height:21px;color:#676C74;max-width:540px;">
                Preparamos una tarjeta navideña especial para agradecerte tu confianza durante todo el año. Haz clic en la tarjeta para abrirla.
              </p>
            </td>
          </tr>

          <!-- BAND 2: Clickable Crimson Christmas Card Stage -->
          <tr>
            <td class="band-pad" style="padding:44px 44px 46px 44px;background-color:#9B0C1B;background-image:linear-gradient(160deg,#B80F1E 0%,#8B0A17 55%,#5C060F 100%);text-align:center;">
              <a href="${safeCardUrl}" target="_blank" style="display:block;text-decoration:none;color:inherit;">
                <p style="margin:0 0 18px 0;font-family:${FONT_STACK};font-size:11px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:#FDE68A;">
                  &#10022; &nbsp; Click to Open Your Christmas Card &nbsp; &#10022;
                </p>

                <!-- Festive Envelope + Starry Midnight Card Frame -->
                <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:460px;margin:0 auto;border-collapse:collapse;background-color:#FFFFFF;border-radius:6px;overflow:hidden;box-shadow:0 20px 44px rgba(0,0,0,0.42);">
                  <!-- Rising Starry Card Top -->
                  <tr>
                    <td style="padding:14px 14px 0 14px;background-color:#FFFFFF;">
                      <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;background-color:#070A10;border-radius:4px 4px 0 0;border:1px solid #262E3D;">
                        <tr>
                          <td style="padding:34px 24px 32px 24px;text-align:center;">
                            <p style="margin:0 0 6px 0;font-family:Georgia,'Times New Roman',serif;font-size:12px;letter-spacing:4px;color:#FDE68A;">
                              &#10022; &nbsp; &#10023; &nbsp; &#10022;
                            </p>
                            <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:26px;line-height:30px;color:#FFFFFF;">
                              Happy
                            </p>
                            <p style="margin:4px 0 14px 0;font-family:Georgia,'Times New Roman',serif;font-size:32px;font-weight:700;letter-spacing:4px;line-height:36px;color:${CHRISTMAS_GREEN};">
                              HOLIDAYS
                            </p>
                            <p style="margin:0 0 22px 0;font-family:${FONT_STACK};font-size:12px;letter-spacing:0.06em;color:#CBD5E1;">
                              With gratitude for your continued partnership
                            </p>

                            <!-- Play Cue Pill -->
                            <span style="display:inline-block;background-color:${CHRISTMAS_RED};color:#FFFFFF;font-family:${FONT_STACK};font-size:13.5px;font-weight:700;padding:11px 24px;border-radius:999px;letter-spacing:0.2px;border:1px solid #EF4444;">
                              &#9654;&nbsp; Open Holiday Card
                            </span>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <!-- White Envelope Pocket Bottom with Prado Mark -->
                  <tr>
                    <td style="padding:18px 24px 20px 24px;background-color:#F8FAFC;border-top:2px solid #E2E8F0;text-align:center;">
                      <span style="display:inline-block;width:9px;height:9px;background-color:${PRADO_GREEN};border-radius:2px;margin-right:8px;vertical-align:middle;"></span>
                      <span style="font-family:${FONT_STACK};font-size:18px;font-weight:700;letter-spacing:-0.4px;color:#111111;vertical-align:middle;">Prado</span>
                      <span style="font-family:${FONT_STACK};font-size:10px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#64748B;margin-left:8px;vertical-align:middle;">Field Service Management</span>
                    </td>
                  </tr>
                </table>

                <p style="margin:18px 0 0 0;font-family:${FONT_STACK};font-size:12px;color:#FECACA;">
                  Tap or click anywhere on the card above &bull; Haz clic en la tarjeta para abrir
                </p>
              </a>
            </td>
          </tr>

          <!-- BAND 3: Warm Bilingual Sign-Off (White) -->
          <tr>
            <td class="band-pad" style="padding:38px 44px 40px 44px;background-color:#ffffff;">
              <p style="margin:0 0 12px 0;font-family:${FONT_STACK};font-size:14.5px;line-height:23px;color:#334155;">
                ${orgLineEn} Wishing you, your team, and your loved ones a joyful Christmas and a prosperous 2027.
              </p>
              <p style="margin:0 0 24px 0;font-family:${FONT_STACK};font-size:14px;line-height:22px;color:#5D6E83;">
                ${orgLineEs} Te deseamos a ti, a tu equipo y a tu familia una muy Feliz Navidad y un próspero 2027.
              </p>

              <div style="border-top:1px solid #EAECEF;padding-top:18px;font-family:${FONT_STACK};font-size:14px;line-height:21px;">
                <div style="font-weight:700;color:#111111;">Carlos Diaz &amp; the Prado Team</div>
                <div style="color:${CHRISTMAS_RED};font-weight:600;">Prado &bull; Field Service Management</div>
                <div style="color:#676C74;font-size:12.5px;margin-top:4px;">
                  <a href="${safeCardUrl}" target="_blank" style="color:${CHRISTMAS_RED};text-decoration:none;font-weight:500;">Open Holiday Card &rarr;</a>
                  &nbsp;&bull;&nbsp;
                  <a href="${dashboardUrl}" target="_blank" style="color:#676C74;text-decoration:none;">Open Dashboard</a>
                </div>
              </div>
            </td>
          </tr>

          <!-- BAND 4: Editorial Footer (#F9F9F9) -->
          <tr>
            <td class="band-pad" style="padding:36px 44px 34px 44px;background-color:#F9F9F9;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" valign="top" style="padding-bottom:22px;">
                    <span style="display:inline-block;width:8px;height:8px;background-color:${CHRISTMAS_RED};border-radius:2px;margin-right:8px;vertical-align:middle;"></span>
                    <span style="font-family:${FONT_STACK};font-size:17px;font-weight:700;letter-spacing:-0.4px;color:#111111;vertical-align:middle;">Prado</span>
                  </td>
                  <td align="right" valign="top" style="padding-bottom:22px;">
                    <a href="${escapeEmailHtml(cleanBase)}" style="font-family:${FONT_STACK};font-size:14px;color:#676C74;text-decoration:none;margin-right:18px;">Website</a>
                    <a href="${blogUrl}" style="font-family:${FONT_STACK};font-size:14px;color:#676C74;text-decoration:none;margin-right:18px;">Blog</a>
                    <a href="${supportUrl}" style="font-family:${FONT_STACK};font-size:14px;color:#676C74;text-decoration:none;">Support</a>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="border-top:1px solid #BCC0C3;padding-top:20px;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="left" valign="top" style="font-family:${FONT_STACK};font-size:12px;line-height:18px;color:#676C74;">
                          &copy; ${footerYear} Prado &bull; Field Service Management<br />
                          12828 Willow Centre Dr Ste D, Houston, TX 77066
                        </td>
                        <td align="right" valign="bottom" style="font-family:${FONT_STACK};font-size:12px;color:#676C74;">
                          <a href="https://www.facebook.com/pradofieldservice/" style="color:#676C74;text-decoration:none;margin-right:16px;">Facebook</a>
                          <a href="https://www.instagram.com/pradofieldservice/" style="color:#676C74;text-decoration:none;">Instagram</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
