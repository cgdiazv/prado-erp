import { Resend } from 'resend';
import { getResendFromAddress } from '@/lib/resend';

interface WelcomeEmailParams {
  to: string;
  companyName: string;
  tradeVertical?: string;
  appBaseUrl?: string;
}

export function buildWelcomeEmailHtml({
  companyName,
  tradeVertical,
  appBaseUrl = 'https://pradojob.com',
}: {
  companyName: string;
  tradeVertical?: string;
  appBaseUrl?: string;
}): string {
  const baseUrl = appBaseUrl.replace(/\/+$/, '');
  const dashboardUrl = `${baseUrl}/dashboard`;
  const quotesUrl = `${baseUrl}/dashboard/estimates`;
  const billingUrl = `${baseUrl}/dashboard/billing`;
  const websiteUrl = baseUrl;
  const blogUrl = `${baseUrl}/blog`;
  const supportUrl = `${baseUrl}/support`;
  const footerYear = new Date().getFullYear();
  const fontStack = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

  const tradeLabel = tradeVertical?.trim();
  const prosTarget = tradeLabel
    ? `${tradeLabel} Pros`
    : 'HVAC, plumbing, electrical, and trade Pros';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to Prado &bull; Field Service Management</title>
  <style>
    @media only screen and (max-width: 620px) {
      .band-pad { padding-left: 24px !important; padding-right: 24px !important; }
      .stack-col { display: block !important; width: 100% !important; padding-right: 0 !important; padding-bottom: 24px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:${fontStack};color:#111111;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#ffffff;width:100%;border-collapse:collapse;">
    <tr>
      <td align="center" valign="top" style="padding:0;">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:680px;width:100%;border-collapse:collapse;background-color:#ffffff;">

          <!-- BAND 1: Editorial White Hero -->
          <tr>
            <td class="band-pad" style="padding:36px 44px 48px 44px;background-color:#ffffff;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" valign="middle" style="padding-bottom:38px;">
                    <span style="display:inline-block;width:10px;height:10px;background-color:#0a9d73;border-radius:2px;margin-right:10px;vertical-align:middle;"></span>
                    <span style="font-family:${fontStack};font-size:19px;font-weight:700;letter-spacing:-0.5px;color:#111111;vertical-align:middle;">Prado</span>
                    <span style="font-family:${fontStack};font-size:10px;font-weight:500;letter-spacing:0.12em;text-transform:uppercase;color:#676C74;margin-left:10px;vertical-align:middle;">Field Service Management</span>
                  </td>
                </tr>
              </table>

              <h1 style="margin:0;font-family:${fontStack};font-size:32px;font-weight:400;line-height:38px;letter-spacing:-0.8px;color:#111111;">
                Welcome to Prado
              </h1>
              <div style="width:24px;height:2px;background-color:#0a9d73;margin-top:14px;margin-bottom:14px;"></div>

              <p style="margin:0 0 24px 0;font-family:${fontStack};font-size:18px;font-weight:400;line-height:27px;letter-spacing:-0.3px;color:#111111;">
                Your 30-day free trial is live for ${companyName}.
              </p>

              <p style="margin:0 0 26px 0;font-family:${fontStack};font-size:14px;font-weight:400;line-height:22px;color:#334155;max-width:520px;">
                Built for <strong style="color:#111111;font-weight:600;">${prosTarget}</strong>. Most platforms take months to implement and require consultants. Prado doesn't &mdash; you'll be sending Quotes, dispatching Jobs, and collecting Invoices today.
              </p>

              <a href="${dashboardUrl}" style="display:inline-block;font-family:${fontStack};font-size:16px;font-weight:500;line-height:24px;letter-spacing:-0.2px;color:#0a9d73;text-decoration:none;">
                Open your Prado workspace &nbsp;&rarr;
              </a>
            </td>
          </tr>

          <!-- BAND 2: 3-Column Highlights (#F9F9F9) -->
          <tr>
            <td class="band-pad" style="padding:44px 44px 46px 44px;background-color:#F9F9F9;">
              <h2 style="margin:0 0 28px 0;font-family:${fontStack};font-size:24px;font-weight:400;line-height:32px;letter-spacing:-0.6px;color:#050F1E;">
                Everything connected in one place
              </h2>
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
                <tr>
                  <td class="stack-col" valign="top" width="33.33%" style="padding-right:20px;vertical-align:top;">
                    <div style="width:24px;height:3px;background-color:#0a9d73;margin-bottom:14px;"></div>
                    <div style="font-family:${fontStack};font-size:15px;font-weight:600;line-height:22px;color:#050F1E;margin-bottom:8px;">Quotes to Jobs</div>
                    <div style="font-family:${fontStack};font-size:13.5px;font-weight:400;line-height:21px;color:#5D6E83;">Send professional Quotes and convert approvals into scheduled Jobs in one click.</div>
                  </td>
                  <td class="stack-col" valign="top" width="33.33%" style="padding-right:20px;vertical-align:top;">
                    <div style="width:24px;height:3px;background-color:#0a9d73;margin-bottom:14px;"></div>
                    <div style="font-family:${fontStack};font-size:15px;font-weight:600;line-height:22px;color:#050F1E;margin-bottom:8px;">Smart Dispatch</div>
                    <div style="font-family:${fontStack};font-size:13.5px;font-weight:400;line-height:21px;color:#5D6E83;">Assign Vehicles, optimize daily routes on the map, and keep your crew in sync.</div>
                  </td>
                  <td class="stack-col" valign="top" width="33.33%" style="vertical-align:top;">
                    <div style="width:24px;height:3px;background-color:#0a9d73;margin-bottom:14px;"></div>
                    <div style="font-family:${fontStack};font-size:15px;font-weight:600;line-height:22px;color:#050F1E;margin-bottom:8px;">Faster Payments</div>
                    <div style="font-family:${fontStack};font-size:13.5px;font-weight:400;line-height:21px;color:#5D6E83;">Issue itemized Invoices with completion photos and get paid faster.</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- BAND 3: Midnight 3-Step Quick Start (#1E2235) -->
          <tr>
            <td class="band-pad" style="padding:52px 44px 52px 44px;background-color:#1E2235;">
              <h2 style="margin:0 0 38px 0;font-family:${fontStack};font-size:28px;font-weight:400;line-height:36px;letter-spacing:-0.7px;text-align:center;color:#FFFFFF;">
                Get up and running in 3 minutes
              </h2>

              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
                <tr>
                  <td valign="top" style="padding-bottom:28px;border-bottom:1px solid #2F354D;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td valign="top" width="76" style="font-family:${fontStack};font-size:38px;font-weight:400;line-height:42px;letter-spacing:-1px;color:#6AE5A3;padding-right:16px;">01</td>
                        <td valign="top">
                          <div style="font-family:${fontStack};font-size:19px;font-weight:400;line-height:26px;letter-spacing:-0.4px;color:#FFFFFF;margin-bottom:6px;">Log in to Prado</div>
                          <div style="font-family:${fontStack};font-size:14px;font-weight:400;line-height:22px;color:#D8DEE9;">Sign in on desktop or mobile to access your workspace from the office or the field.</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td valign="top" style="padding-top:28px;padding-bottom:28px;border-bottom:1px solid #2F354D;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td valign="top" width="76" style="font-family:${fontStack};font-size:38px;font-weight:400;line-height:42px;letter-spacing:-1px;color:#6AE5A3;padding-right:16px;">02</td>
                        <td valign="top">
                          <div style="font-family:${fontStack};font-size:19px;font-weight:400;line-height:26px;letter-spacing:-0.4px;color:#FFFFFF;margin-bottom:6px;">Set up your company &amp; operations</div>
                          <div style="font-family:${fontStack};font-size:14px;font-weight:400;line-height:22px;color:#D8DEE9;">Add your business details, logo, tax rate, and service catalog in under 2 minutes.</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td valign="top" style="padding-top:28px;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td valign="top" width="76" style="font-family:${fontStack};font-size:38px;font-weight:400;line-height:42px;letter-spacing:-1px;color:#6AE5A3;padding-right:16px;">03</td>
                        <td valign="top">
                          <div style="font-family:${fontStack};font-size:19px;font-weight:400;line-height:26px;letter-spacing:-0.4px;color:#FFFFFF;margin-bottom:6px;">Send your first Quote</div>
                          <div style="font-family:${fontStack};font-size:14px;font-weight:400;line-height:22px;color:#D8DEE9;">Pick a Customer, add your services, and email a branded Quote ready to convert into a Job.</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <div style="text-align:center;padding-top:42px;">
                <a href="${quotesUrl}" style="display:inline-block;background-color:#0a9d73;color:#FFFFFF;font-family:${fontStack};font-size:15px;font-weight:600;line-height:22px;padding:13px 32px;border-radius:3px;text-decoration:none;letter-spacing:-0.2px;">
                  Create your first Quote
                </a>
                <p style="margin:14px 0 0 0;font-family:${fontStack};font-size:12px;color:#94A3B8;">
                  Ready to scale? <a href="${billingUrl}" style="color:#6AE5A3;text-decoration:none;font-weight:500;">Explore plans &rarr;</a>
                </p>
              </div>
            </td>
          </tr>

          <!-- BAND 4: Need Help (#FFFFFF) -->
          <tr>
            <td class="band-pad" style="padding:42px 44px;background-color:#FFFFFF;text-align:center;">
              <h2 style="margin:0 0 10px 0;font-family:${fontStack};font-size:24px;font-weight:400;line-height:32px;letter-spacing:-0.5px;color:#050F1E;">
                Need help getting started?
              </h2>
              <p style="margin:0 auto 20px auto;max-width:440px;font-family:${fontStack};font-size:14px;font-weight:400;line-height:22px;color:#5D6E83;">
                Visit our Help Center or email our team at <a href="mailto:support@pradojob.com" style="color:#0a9d73;text-decoration:none;font-weight:500;">support@pradojob.com</a> &mdash; we're happy to walk you through your setup.
              </p>
              <a href="${supportUrl}" style="display:inline-block;font-family:${fontStack};font-size:15px;font-weight:500;color:#0a9d73;text-decoration:none;">
                Visit Help Center &rarr;
              </a>
            </td>
          </tr>

          <!-- BAND 5: Editorial Footer (#F9F9F9) -->
          <tr>
            <td class="band-pad" style="padding:36px 44px 34px 44px;background-color:#F9F9F9;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" valign="top" style="padding-bottom:24px;">
                    <span style="font-family:${fontStack};font-size:17px;font-weight:700;letter-spacing:-0.4px;color:#111111;">Prado</span>
                  </td>
                  <td align="right" valign="top" style="padding-bottom:24px;">
                    <a href="${websiteUrl}" style="font-family:${fontStack};font-size:14px;color:#676C74;text-decoration:none;margin-right:20px;">Website</a>
                    <a href="${blogUrl}" style="font-family:${fontStack};font-size:14px;color:#676C74;text-decoration:none;margin-right:20px;">Blog</a>
                    <a href="${supportUrl}" style="font-family:${fontStack};font-size:14px;color:#676C74;text-decoration:none;">Support</a>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="border-top:1px solid #BCC0C3;padding-top:22px;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="left" valign="top" style="font-family:${fontStack};font-size:12px;line-height:18px;color:#676C74;">
                          &copy; ${footerYear} Prado &bull; Field Service Management<br />
                          12828 Willow Centre Dr Ste D, Houston, TX 77066
                        </td>
                        <td align="right" valign="bottom" style="font-family:${fontStack};font-size:12px;color:#676C74;">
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

export async function sendWelcomeEmail({
  to,
  companyName,
  tradeVertical,
  appBaseUrl = 'https://pradojob.com',
}: WelcomeEmailParams): Promise<{ success: boolean; error?: string }> {
  try {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.warn('[Welcome Email] RESEND_API_KEY not configured — skipping.');
      return { success: false, error: 'RESEND_API_KEY not configured' };
    }

    const resend = new Resend(apiKey);
    const from = getResendFromAddress({ displayName: 'Prado' });

    const emailHtml = buildWelcomeEmailHtml({
      companyName,
      tradeVertical,
      appBaseUrl,
    });

    const { data, error } = await resend.emails.send({
      from,
      to: [to],
      replyTo: process.env.RESEND_REPLY_TO_EMAIL || 'support@pradocommerce.com',
      subject: `Welcome to Prado, ${companyName}`,
      html: emailHtml,
    });

    if (error) {
      console.error('[Welcome Email] Resend error:', error);
      return { success: false, error: error.message };
    }

    console.log(`[Welcome Email] Sent to ${to} (${companyName}), Resend ID: ${data?.id}`);
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Welcome Email] Exception:', message);
    return { success: false, error: message };
  }
}
