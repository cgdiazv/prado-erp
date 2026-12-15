import { Resend } from 'resend';
import { getResendFromAddress } from '@/lib/resend';

interface OnboardingParams {
  to: string;
  companyName: string;
  tradeVertical?: string;
  appBaseUrl?: string;
}

const FONT_STACK = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

function buildPradoHeaderHtml(): string {
  return `
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td align="left" valign="middle" style="padding-bottom:36px;">
          <span style="display:inline-block;width:10px;height:10px;background-color:#0a9d73;border-radius:2px;margin-right:10px;vertical-align:middle;"></span>
          <span style="font-family:${FONT_STACK};font-size:19px;font-weight:700;letter-spacing:-0.5px;color:#111111;vertical-align:middle;">Prado</span>
          <span style="font-family:${FONT_STACK};font-size:10px;font-weight:500;letter-spacing:0.12em;text-transform:uppercase;color:#676C74;margin-left:10px;vertical-align:middle;">Field Service Management</span>
        </td>
      </tr>
    </table>`;
}

function buildPradoFooterHtml(baseUrl: string): string {
  const footerYear = new Date().getFullYear();
  return `
    <tr>
      <td class="band-pad" style="padding:36px 44px 34px 44px;background-color:#F9F9F9;">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td align="left" valign="top" style="padding-bottom:22px;">
              <span style="font-family:${FONT_STACK};font-size:17px;font-weight:700;letter-spacing:-0.4px;color:#111111;">Prado</span>
            </td>
            <td align="right" valign="top" style="padding-bottom:22px;">
              <a href="${baseUrl}" style="font-family:${FONT_STACK};font-size:14px;color:#676C74;text-decoration:none;margin-right:20px;">Website</a>
              <a href="${baseUrl}/blog" style="font-family:${FONT_STACK};font-size:14px;color:#676C74;text-decoration:none;margin-right:20px;">Blog</a>
              <a href="${baseUrl}/support" style="font-family:${FONT_STACK};font-size:14px;color:#676C74;text-decoration:none;">Support</a>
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
    </tr>`;
}

function wrapBandedEmail(title: string, innerRows: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${title}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .band-pad { padding-left: 24px !important; padding-right: 24px !important; }
      .stack-col { display: block !important; width: 100% !important; padding-right: 0 !important; padding-bottom: 22px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:${FONT_STACK};color:#111111;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#ffffff;width:100%;border-collapse:collapse;">
    <tr>
      <td align="center" valign="top" style="padding:0;">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:680px;width:100%;border-collapse:collapse;background-color:#ffffff;">
          ${innerRows}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Email HTML builders
// ---------------------------------------------------------------------------

export function buildDay1Html(companyName: string, baseUrl: string, dashboardUrl: string, tradeLabel: string): string {
  return wrapBandedEmail(
    'Create your first Job • Prado',
    `
    <!-- BAND 1: White Hero -->
    <tr>
      <td class="band-pad" style="padding:36px 44px 46px 44px;background-color:#ffffff;">
        ${buildPradoHeaderHtml()}
        <p style="margin:0 0 10px 0;font-family:${FONT_STACK};font-size:11px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#0a9d73;">
          Day 1 Tip &bull; Getting Started
        </p>
        <h1 style="margin:0;font-family:${FONT_STACK};font-size:30px;font-weight:400;line-height:36px;letter-spacing:-0.8px;color:#111111;">
          Create your first Job in 60 seconds
        </h1>
        <div style="width:24px;height:2px;background-color:#0a9d73;margin-top:14px;margin-bottom:18px;"></div>
        <p style="margin:0 0 24px 0;font-family:${FONT_STACK};font-size:14px;font-weight:400;line-height:22px;color:#334155;max-width:520px;">
          Hi <strong style="color:#111111;font-weight:600;">${companyName}</strong>, the fastest way to see Prado in action is to create your first real Job. It takes about a minute and connects your scheduling, dispatch, and invoicing automatically.
        </p>
        <a href="${dashboardUrl}/schedule" style="display:inline-block;font-family:${FONT_STACK};font-size:16px;font-weight:500;line-height:24px;color:#0a9d73;text-decoration:none;">
          Create my first Job &nbsp;&rarr;
        </a>
      </td>
    </tr>

    <!-- BAND 2: Midnight Steps (#1E2235) -->
    <tr>
      <td class="band-pad" style="padding:48px 44px 50px 44px;background-color:#1E2235;">
        <h2 style="margin:0 0 34px 0;font-family:${FONT_STACK};font-size:26px;font-weight:400;line-height:34px;letter-spacing:-0.6px;text-align:center;color:#FFFFFF;">
          Three simple steps
        </h2>
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td valign="top" style="padding-bottom:26px;border-bottom:1px solid #2F354D;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td valign="top" width="76" style="font-family:${FONT_STACK};font-size:38px;font-weight:400;line-height:42px;letter-spacing:-1px;color:#6AE5A3;padding-right:16px;">01</td>
                  <td valign="top">
                    <div style="font-family:${FONT_STACK};font-size:18px;font-weight:400;line-height:26px;color:#FFFFFF;margin-bottom:6px;">Open Job Scheduling</div>
                    <div style="font-family:${FONT_STACK};font-size:14px;line-height:22px;color:#D8DEE9;">Pick a Customer (or create one on the spot) and describe the ${tradeLabel} work needed.</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td valign="top" style="padding-top:26px;padding-bottom:26px;border-bottom:1px solid #2F354D;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td valign="top" width="76" style="font-family:${FONT_STACK};font-size:38px;font-weight:400;line-height:42px;letter-spacing:-1px;color:#6AE5A3;padding-right:16px;">02</td>
                  <td valign="top">
                    <div style="font-family:${FONT_STACK};font-size:18px;font-weight:400;line-height:26px;color:#FFFFFF;margin-bottom:6px;">Schedule a date &amp; assign a Vehicle</div>
                    <div style="font-family:${FONT_STACK};font-size:14px;line-height:22px;color:#D8DEE9;">Prado notifies your crew automatically and places the Job right on your dispatch map.</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td valign="top" style="padding-top:26px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td valign="top" width="76" style="font-family:${FONT_STACK};font-size:38px;font-weight:400;line-height:42px;letter-spacing:-1px;color:#6AE5A3;padding-right:16px;">03</td>
                  <td valign="top">
                    <div style="font-family:${FONT_STACK};font-size:18px;font-weight:400;line-height:26px;color:#FFFFFF;margin-bottom:6px;">Mark Complete &rarr; Invoice in one click</div>
                    <div style="font-family:${FONT_STACK};font-size:14px;line-height:22px;color:#D8DEE9;">When the Job is done, attach completion photos and email a professional Invoice to your Customer.</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <div style="text-align:center;padding-top:40px;">
          <a href="${dashboardUrl}/schedule" style="display:inline-block;background-color:#0a9d73;color:#FFFFFF;font-family:${FONT_STACK};font-size:15px;font-weight:600;line-height:22px;padding:13px 32px;border-radius:3px;text-decoration:none;">
            Schedule My First Job
          </a>
        </div>
      </td>
    </tr>

    <!-- BAND 3: Need a hand (#FFFFFF) -->
    <tr>
      <td class="band-pad" style="padding:36px 44px;background-color:#FFFFFF;text-align:center;">
        <p style="margin:0;font-family:${FONT_STACK};font-size:14px;line-height:22px;color:#5D6E83;">
          Need a hand? Just reply directly to this email &mdash; our team is here to help.
        </p>
      </td>
    </tr>

    ${buildPradoFooterHtml(baseUrl)}`
  );
}

export function buildDay3Html(companyName: string, baseUrl: string, dashboardUrl: string): string {
  return wrapBandedEmail(
    'Invite your team • Prado',
    `
    <!-- BAND 1: White Hero -->
    <tr>
      <td class="band-pad" style="padding:36px 44px 46px 44px;background-color:#ffffff;">
        ${buildPradoHeaderHtml()}
        <p style="margin:0 0 10px 0;font-family:${FONT_STACK};font-size:11px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#0a9d73;">
          Day 3 Tip &bull; Team Collaboration
        </p>
        <h1 style="margin:0;font-family:${FONT_STACK};font-size:30px;font-weight:400;line-height:36px;letter-spacing:-0.8px;color:#111111;">
          Your team is one invite away
        </h1>
        <div style="width:24px;height:2px;background-color:#0a9d73;margin-top:14px;margin-bottom:18px;"></div>
        <p style="margin:0 0 24px 0;font-family:${FONT_STACK};font-size:14px;font-weight:400;line-height:22px;color:#334155;max-width:520px;">
          Hi <strong style="color:#111111;font-weight:600;">${companyName}</strong>, field service runs on teamwork. Invite your technicians, dispatchers, or office staff so everyone sees and updates Jobs in real time from any device.
        </p>
        <a href="${dashboardUrl}/settings" style="display:inline-block;font-family:${FONT_STACK};font-size:16px;font-weight:500;line-height:24px;color:#0a9d73;text-decoration:none;">
          Invite my team &nbsp;&rarr;
        </a>
      </td>
    </tr>

    <!-- BAND 2: Roles Band (#F9F9F9) -->
    <tr>
      <td class="band-pad" style="padding:44px 44px 46px 44px;background-color:#F9F9F9;">
        <h2 style="margin:0 0 28px 0;font-family:${FONT_STACK};font-size:24px;font-weight:400;line-height:32px;letter-spacing:-0.6px;color:#050F1E;">
          Team roles built for field operations
        </h2>
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td class="stack-col" valign="top" width="33.33%" style="padding-right:20px;vertical-align:top;">
              <div style="width:24px;height:3px;background-color:#0a9d73;margin-bottom:14px;"></div>
              <div style="font-family:${FONT_STACK};font-size:15px;font-weight:600;line-height:22px;color:#050F1E;margin-bottom:8px;">Driver / Tech</div>
              <div style="font-family:${FONT_STACK};font-size:13.5px;line-height:21px;color:#5D6E83;">View assigned Jobs, upload completion photos, and broadcast live shift GPS.</div>
            </td>
            <td class="stack-col" valign="top" width="33.33%" style="padding-right:20px;vertical-align:top;">
              <div style="width:24px;height:3px;background-color:#0a9d73;margin-bottom:14px;"></div>
              <div style="font-family:${FONT_STACK};font-size:15px;font-weight:600;line-height:22px;color:#050F1E;margin-bottom:8px;">Dispatcher</div>
              <div style="font-family:${FONT_STACK};font-size:13.5px;line-height:21px;color:#5D6E83;">Schedule Jobs, assign Vehicles, and optimize daily driving routes.</div>
            </td>
            <td class="stack-col" valign="top" width="33.33%" style="vertical-align:top;">
              <div style="width:24px;height:3px;background-color:#0a9d73;margin-bottom:14px;"></div>
              <div style="font-family:${FONT_STACK};font-size:15px;font-weight:600;line-height:22px;color:#050F1E;margin-bottom:8px;">Admin</div>
              <div style="font-family:${FONT_STACK};font-size:13.5px;line-height:21px;color:#5D6E83;">Full visibility across Invoices, Expenses, Customer accounts, and settings.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- BAND 3: Midnight CTA (#1E2235) -->
    <tr>
      <td class="band-pad" style="padding:46px 44px;background-color:#1E2235;text-align:center;">
        <h2 style="margin:0 0 12px 0;font-family:${FONT_STACK};font-size:24px;font-weight:400;line-height:32px;letter-spacing:-0.5px;color:#FFFFFF;">
          Bring everyone into one workspace
        </h2>
        <p style="margin:0 auto 28px auto;max-width:440px;font-family:${FONT_STACK};font-size:14px;line-height:22px;color:#D8DEE9;">
          Your teammates receive an email invitation with a direct link to set their password and join right away.
        </p>
        <a href="${dashboardUrl}/settings" style="display:inline-block;background-color:#0a9d73;color:#FFFFFF;font-family:${FONT_STACK};font-size:15px;font-weight:600;line-height:22px;padding:13px 32px;border-radius:3px;text-decoration:none;">
          Invite My Team
        </a>
      </td>
    </tr>

    ${buildPradoFooterHtml(baseUrl)}`
  );
}

export function buildDay7Html(companyName: string, baseUrl: string, dashboardUrl: string): string {
  return wrapBandedEmail(
    'Send your first Invoice • Prado',
    `
    <!-- BAND 1: White Hero -->
    <tr>
      <td class="band-pad" style="padding:36px 44px 46px 44px;background-color:#ffffff;">
        ${buildPradoHeaderHtml()}
        <p style="margin:0 0 10px 0;font-family:${FONT_STACK};font-size:11px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#0a9d73;">
          Day 7 Tip &bull; Get Paid Faster
        </p>
        <h1 style="margin:0;font-family:${FONT_STACK};font-size:30px;font-weight:400;line-height:36px;letter-spacing:-0.8px;color:#111111;">
          Ready to send your first Invoice?
        </h1>
        <div style="width:24px;height:2px;background-color:#0a9d73;margin-top:14px;margin-bottom:18px;"></div>
        <p style="margin:0 0 24px 0;font-family:${FONT_STACK};font-size:14px;font-weight:400;line-height:22px;color:#334155;max-width:520px;">
          Hi <strong style="color:#111111;font-weight:600;">${companyName}</strong>, you've had a week to explore Prado. Sending a professional, itemized Invoice to a Customer takes less than two minutes &mdash; and businesses using Prado get paid up to 2&times; faster because Invoices go out the same day the Job is done.
        </p>
        <a href="${dashboardUrl}/invoices-ledger/new" style="display:inline-block;font-family:${FONT_STACK};font-size:16px;font-weight:500;line-height:24px;color:#0a9d73;text-decoration:none;">
          Create my first Invoice &nbsp;&rarr;
        </a>
      </td>
    </tr>

    <!-- BAND 2: Midnight Two Ways to Invoice (#1E2235) -->
    <tr>
      <td class="band-pad" style="padding:48px 44px 50px 44px;background-color:#1E2235;">
        <h2 style="margin:0 0 34px 0;font-family:${FONT_STACK};font-size:26px;font-weight:400;line-height:34px;letter-spacing:-0.6px;text-align:center;color:#FFFFFF;">
          Two ways to invoice in seconds
        </h2>
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td valign="top" style="padding-bottom:26px;border-bottom:1px solid #2F354D;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td valign="top" width="76" style="font-family:${FONT_STACK};font-size:38px;font-weight:400;line-height:42px;letter-spacing:-1px;color:#6AE5A3;padding-right:16px;">01</td>
                  <td valign="top">
                    <div style="font-family:${FONT_STACK};font-size:18px;font-weight:400;line-height:26px;color:#FFFFFF;margin-bottom:6px;">From a completed Job</div>
                    <div style="font-family:${FONT_STACK};font-size:14px;line-height:22px;color:#D8DEE9;">Mark any Job complete and your Invoice is generated automatically with Customer details, service items, and completion photos.</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td valign="top" style="padding-top:26px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td valign="top" width="76" style="font-family:${FONT_STACK};font-size:38px;font-weight:400;line-height:42px;letter-spacing:-1px;color:#6AE5A3;padding-right:16px;">02</td>
                  <td valign="top">
                    <div style="font-family:${FONT_STACK};font-size:18px;font-weight:400;line-height:26px;color:#FFFFFF;margin-bottom:6px;">Directly from the Invoice Ledger</div>
                    <div style="font-family:${FONT_STACK};font-size:14px;line-height:22px;color:#D8DEE9;">Add multiple services with inline pricing, link to a Job, attach photos, and email a branded Invoice and PDF immediately.</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <div style="text-align:center;padding-top:40px;">
          <a href="${dashboardUrl}/invoices-ledger/new" style="display:inline-block;background-color:#0a9d73;color:#FFFFFF;font-family:${FONT_STACK};font-size:15px;font-weight:600;line-height:22px;padding:13px 32px;border-radius:3px;text-decoration:none;">
            Create My First Invoice
          </a>
        </div>
      </td>
    </tr>

    <!-- BAND 3: Trial Reminder (#FFFFFF) -->
    <tr>
      <td class="band-pad" style="padding:36px 44px;background-color:#FFFFFF;">
        <p style="margin:0;font-family:${FONT_STACK};font-size:13.5px;line-height:21px;color:#5D6E83;text-align:center;">
          <strong style="color:#111111;">23 days remaining in your 30-day free trial.</strong> Upgrade anytime to keep uninterrupted access to Jobs, Quotes, Invoices, and route optimization.
        </p>
      </td>
    </tr>

    ${buildPradoFooterHtml(baseUrl)}`
  );
}

// ---------------------------------------------------------------------------
// Public function — schedule the full 3-email drip sequence at signup
// ---------------------------------------------------------------------------

export async function scheduleOnboardingSequence({
  to,
  companyName,
  tradeVertical,
  appBaseUrl = 'https://pradojob.com',
}: OnboardingParams): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('[Onboarding Emails] RESEND_API_KEY not configured — skipping sequence.');
    return;
  }

  const resend = new Resend(apiKey);
  const from = getResendFromAddress({ displayName: 'Prado' });
  const replyTo = process.env.RESEND_REPLY_TO_EMAIL || 'support@pradocommerce.com';

  const baseUrl = appBaseUrl.replace(/\/+$/, '');
  const dashboardUrl = `${baseUrl}/dashboard`;
  const tradeLabel = tradeVertical || 'Field Operations';

  const now = new Date();

  // Day 1: +24 hours
  const day1At = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  // Day 3: +72 hours
  const day3At = new Date(now.getTime() + 72 * 60 * 60 * 1000);
  // Day 7: +168 hours
  const day7At = new Date(now.getTime() + 168 * 60 * 60 * 1000);

  const sequence = [
    {
      label: 'Day 1 (First Job)',
      subject: `Create your first Job in 60 seconds, ${companyName}`,
      html: buildDay1Html(companyName, baseUrl, dashboardUrl, tradeLabel),
      scheduledAt: day1At.toISOString(),
    },
    {
      label: 'Day 3 (Invite Team)',
      subject: `Bring your team into Prado, ${companyName}`,
      html: buildDay3Html(companyName, baseUrl, dashboardUrl),
      scheduledAt: day3At.toISOString(),
    },
    {
      label: 'Day 7 (First Invoice)',
      subject: `Ready to send your first Invoice, ${companyName}?`,
      html: buildDay7Html(companyName, baseUrl, dashboardUrl),
      scheduledAt: day7At.toISOString(),
    },
  ];

  await Promise.allSettled(
    sequence.map(async (step) => {
      try {
        const { data, error } = await resend.emails.send({
          from,
          to: [to],
          replyTo,
          subject: step.subject,
          html: step.html,
          scheduledAt: step.scheduledAt,
        });

        if (error) {
          console.error(`[Onboarding Emails] Failed to schedule ${step.label} for ${to}:`, error.message);
        } else {
          console.log(`[Onboarding Emails] Scheduled ${step.label} for ${to} at ${step.scheduledAt} (ID: ${data?.id})`);
        }
      } catch (err) {
        console.error(`[Onboarding Emails] Exception scheduling ${step.label} for ${to}:`, err);
      }
    })
  );
}
