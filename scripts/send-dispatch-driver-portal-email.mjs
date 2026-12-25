import fs from 'node:fs';
import path from 'node:path';
import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';

// Load .env.local
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

const EMAIL_SUBJECT = 'New in Prado: Upgraded Dispatch Routing & Driver Shift Portal';

function buildDispatchPortalEmailHtml({
  recipientName = 'Team',
  organizationName = '',
  dispatchUrl = 'https://pradojob.com/en/dashboard/routing',
  driverPortalUrl = 'https://pradojob.com/en/dashboard/driver-shift',
  websiteUrl = 'https://pradojob.com/en',
  blogUrl = 'https://pradojob.com/en/blog',
  supportUrl = 'https://pradojob.com/en/support',
}) {
  const safeName = (recipientName || 'Team').trim();
  const safeOrg = (organizationName || '').trim();
  const footerYear = new Date().getFullYear();
  const fontStack = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";
  const orgClause = safeOrg
    ? ` to help <strong style="color: #111111; font-weight: 600;">${safeOrg}</strong>`
    : ' to help your team';

  const quickHighlights = [
    {
      title: 'Assign Driver or Vehicle',
      body: 'Assign a Job to a Driver, a Vehicle, or both &mdash; it moves straight into Assigned Jobs.',
    },
    {
      title: 'Smart Vehicle Locking',
      body: 'Claimed Vehicles show as In Use to other drivers and release automatically on End Shift.',
    },
    {
      title: 'Field Job Completion',
      body: 'Drivers start, navigate, call Customers, and complete Jobs with photos from one table.',
    },
  ];

  const detailedSteps = [
    {
      num: '01',
      title: 'Flexible Dispatching with Grid &amp; List Views',
      body: 'In Dispatch Routing, assign any Job to a Driver, a Vehicle, or both. As soon as either is assigned, the Job moves automatically from Unassigned Jobs to Assigned Jobs. Switch effortlessly between card Grid view and compact Table (List) view on both tabs.',
    },
    {
      num: '02',
      title: 'Driver-First Shift Portal &amp; Pre-Assigned Vehicle Jobs',
      body: 'The rebuilt Driver Shift Portal is focused strictly on each driver. Drivers see the Jobs assigned directly to them &mdash; plus any open Jobs a dispatcher pre-assigned to the Vehicle they select &mdash; keeping completed jobs from earlier shifts out of the way.',
    },
    {
      num: '03',
      title: 'Vehicle Reservations, Auto-Start Shift &amp; Auto-Release',
      body: 'Drivers select an available Vehicle right next to Start Shift before clocking in. Once reserved by a dispatcher or driver, that Vehicle becomes unavailable to other drivers. Starting a Job automatically starts the shift and live GPS broadcast, and clicking End Shift releases the Vehicle for the next driver.',
    },
    {
      num: '04',
      title: 'One-Tap Icon Actions &amp; Full Complete Job Modal',
      body: 'Each row shows a single primary icon to Start or Complete the Job, with Google Maps Navigation and Call Customer inside the three-dot menu. Completing a Job opens the full Complete Job modal &mdash; capturing photos, technician notes, Customer emails, recurring Jobs, and Invoices in sync with Job Scheduling.',
    },
  ];

  const highlightsHtml = quickHighlights
    .map(
      (item, idx) => `
      <td valign="top" width="33.33%" style="padding-right: ${idx < 2 ? 20 : 0}px; vertical-align: top;">
        <div style="width: 24px; height: 3px; background-color: #0a9d73; margin-bottom: 14px;"></div>
        <div style="font-family: ${fontStack}; font-size: 15px; font-weight: 600; line-height: 22px; color: #050F1E; margin-bottom: 8px;">
          ${item.title}
        </div>
        <div style="font-family: ${fontStack}; font-size: 13.5px; font-weight: 400; line-height: 21px; color: #5D6E83;">
          ${item.body}
        </div>
      </td>`
    )
    .join('');

  const stepsHtml = detailedSteps
    .map(
      (step, idx) => `
      <tr>
        <td valign="top" style="padding-top: ${idx === 0 ? 0 : 28}px; padding-bottom: ${idx === detailedSteps.length - 1 ? 0 : 28}px; border-bottom: ${idx === detailedSteps.length - 1 ? 'none' : '1px solid #2F354D'};">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
            <tbody>
              <tr>
                <td valign="top" width="76" style="font-family: ${fontStack}; font-size: 38px; font-weight: 400; line-height: 42px; letter-spacing: -1px; color: #6AE5A3; padding-right: 16px; vertical-align: top;">
                  ${step.num}
                </td>
                <td valign="top" style="vertical-align: top;">
                  <div style="font-family: ${fontStack}; font-size: 19px; font-weight: 400; line-height: 26px; letter-spacing: -0.4px; color: #FFFFFF; margin-bottom: 8px;">
                    ${step.title}
                  </div>
                  <div style="font-family: ${fontStack}; font-size: 14px; font-weight: 400; line-height: 22px; color: #D8DEE9;">
                    ${step.body}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${EMAIL_SUBJECT}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #ffffff; font-family: ${fontStack}; color: #111111;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #ffffff; width: 100%; border-collapse: collapse;">
    <tbody>
      <tr>
        <td align="center" valign="top" style="padding: 0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width: 680px; width: 100%; border-collapse: collapse; background-color: #ffffff;">
            <tbody>
              <!-- BAND 1: Editorial White Hero -->
              <tr>
                <td style="padding: 36px 44px 48px 44px; background-color: #ffffff;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                    <tbody>
                      <tr>
                        <td align="left" valign="middle" style="padding-bottom: 38px;">
                          <span style="display: inline-block; width: 10px; height: 10px; background-color: #0a9d73; border-radius: 2px; margin-right: 10px; vertical-align: middle;"></span>
                          <span style="font-family: ${fontStack}; font-size: 19px; font-weight: 700; letter-spacing: -0.5px; color: #111111; vertical-align: middle;">Prado</span>
                          <span style="font-family: ${fontStack}; font-size: 10px; font-weight: 500; letter-spacing: 0.12em; text-transform: uppercase; color: #676C74; margin-left: 10px; vertical-align: middle;">Field Service Management</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <h1 style="margin: 0; font-family: ${fontStack}; font-size: 32px; font-weight: 400; line-height: 38px; letter-spacing: -0.8px; color: #111111;">
                    New Dispatch &amp; Driver Shift Portal
                  </h1>

                  <div style="width: 24px; height: 2px; background-color: #0a9d73; margin-top: 14px; margin-bottom: 14px;"></div>

                  <p style="margin: 0 0 26px 0; font-family: ${fontStack}; font-size: 18px; font-weight: 400; line-height: 27px; letter-spacing: -0.3px; color: #111111;">
                    Faster dispatching, smart vehicle locking, and a cleaner driver workflow.
                  </p>

                  <p style="margin: 0 0 24px 0; font-family: ${fontStack}; font-size: 14px; font-weight: 400; line-height: 22px; color: #334155; max-width: 540px;">
                    Hello ${safeName}, we just released a major upgrade to Dispatch Routing and the Driver Shift Portal${orgClause} assign Jobs faster, prevent double-booked Vehicles, and keep office and field crews synced in real time.
                  </p>

                  <a href="${dispatchUrl}" style="display: inline-block; font-family: ${fontStack}; font-size: 16px; font-weight: 500; line-height: 24px; letter-spacing: -0.2px; color: #0a9d73; text-decoration: none;">
                    Open Dispatch Routing &nbsp;&rarr;
                  </a>
                </td>
              </tr>

              <!-- BAND 2: 3-Column Clean Highlights (#F9F9F9) -->
              <tr>
                <td style="padding: 44px 44px 46px 44px; background-color: #F9F9F9;">
                  <h2 style="margin: 0 0 28px 0; font-family: ${fontStack}; font-size: 24px; font-weight: 400; line-height: 32px; letter-spacing: -0.6px; color: #050F1E;">
                    What&rsquo;s new at a glance
                  </h2>
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width: 100%; border-collapse: collapse;">
                    <tbody>
                      <tr>
                        ${highlightsHtml}
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>

              <!-- BAND 3: Deep Midnight Numbered Walkthrough (#1E2235) -->
              <tr>
                <td style="padding: 52px 44px 52px 44px; background-color: #1E2235;">
                  <h2 style="margin: 0 0 38px 0; font-family: ${fontStack}; font-size: 28px; font-weight: 400; line-height: 36px; letter-spacing: -0.7px; text-align: center; color: #FFFFFF;">
                    How the new workflow works
                  </h2>
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width: 100%; border-collapse: collapse;">
                    <tbody>
                      ${stepsHtml}
                    </tbody>
                  </table>
                  <div style="text-align: center; padding-top: 42px;">
                    <a href="${dispatchUrl}" style="display: inline-block; background-color: #0a9d73; color: #FFFFFF; font-family: ${fontStack}; font-size: 15px; font-weight: 600; line-height: 22px; padding: 13px 32px; border-radius: 3px; text-decoration: none; letter-spacing: -0.2px;">
                      Try Dispatch &amp; Driver Portal
                    </a>
                  </div>
                </td>
              </tr>

              <!-- BAND 4: Community & Social (#FFFFFF) -->
              <tr>
                <td style="padding: 42px 44px; background-color: #FFFFFF;">
                  <h2 style="margin: 0 0 10px 0; font-family: ${fontStack}; font-size: 22px; font-weight: 400; line-height: 30px; letter-spacing: -0.5px; color: #050F1E;">
                    Follow our updates
                  </h2>
                  <p style="margin: 0; font-family: ${fontStack}; font-size: 14px; font-weight: 400; line-height: 22px; color: #5D6E83;">
                    Follow Prado for new features and field service tips on
                    <a href="https://www.facebook.com/pradofieldservice/" style="color: #0a9d73; text-decoration: none; font-weight: 500;">Facebook</a>
                    and
                    <a href="https://www.instagram.com/pradofieldservice/" style="color: #0a9d73; text-decoration: none; font-weight: 500;">Instagram</a>.
                  </p>
                </td>
              </tr>

              <!-- BAND 5: Need Help (#1E2235) -->
              <tr>
                <td style="padding: 46px 44px; background-color: #1E2235; text-align: center;">
                  <h2 style="margin: 0 0 10px 0; font-family: ${fontStack}; font-size: 26px; font-weight: 400; line-height: 34px; letter-spacing: -0.6px; color: #FFFFFF;">
                    Need help?
                  </h2>
                  <p style="margin: 0 auto 24px auto; max-width: 440px; font-family: ${fontStack}; font-size: 14px; font-weight: 400; line-height: 22px; color: #D8DEE9;">
                    Visit our support center or reply directly to this email. Our team is always happy to help you set up your drivers and routes.
                  </p>
                  <a href="${supportUrl}" style="display: inline-block; font-family: ${fontStack}; font-size: 15px; font-weight: 500; color: #6AE5A3; text-decoration: none; margin-right: 28px;">
                    Support Center &rarr;
                  </a>
                  <a href="${driverPortalUrl}" style="display: inline-block; font-family: ${fontStack}; font-size: 15px; font-weight: 500; color: #FFFFFF; text-decoration: none;">
                    Driver Shift Portal &rarr;
                  </a>
                </td>
              </tr>

              <!-- BAND 6: Editorial Footer (#F9F9F9) -->
              <tr>
                <td style="padding: 36px 44px 34px 44px; background-color: #F9F9F9;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                    <tbody>
                      <tr>
                        <td align="left" valign="top" style="padding-bottom: 24px;">
                          <span style="font-family: ${fontStack}; font-size: 17px; font-weight: 700; letter-spacing: -0.4px; color: #111111;">Prado</span>
                        </td>
                        <td align="right" valign="top" style="padding-bottom: 24px;">
                          <a href="${websiteUrl}" style="font-family: ${fontStack}; font-size: 14px; color: #676C74; text-decoration: none; margin-right: 20px;">Website</a>
                          <a href="${blogUrl}" style="font-family: ${fontStack}; font-size: 14px; color: #676C74; text-decoration: none; margin-right: 20px;">Blog</a>
                          <a href="${supportUrl}" style="font-family: ${fontStack}; font-size: 14px; color: #676C74; text-decoration: none;">Support</a>
                        </td>
                      </tr>
                      <tr>
                        <td colspan="2" style="font-family: ${fontStack}; font-size: 12px; line-height: 18px; color: #676C74; padding-bottom: 24px;">
                          You received this email because you have an active Prado workspace. All of these updates are already live in your account at no extra cost.
                        </td>
                      </tr>
                      <tr>
                        <td colspan="2" style="border-top: 1px solid #BCC0C3; padding-top: 22px;">
                          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                            <tbody>
                              <tr>
                                <td align="left" valign="top" style="font-family: ${fontStack}; font-size: 12px; line-height: 18px; color: #676C74;">
                                  &copy; ${footerYear} Prado &bull; Field Service Management<br />
                                  12828 Willow Centre Dr Ste D, Houston, TX 77066
                                </td>
                                <td align="right" valign="bottom" style="font-family: ${fontStack}; font-size: 12px; color: #676C74;">
                                  <a href="https://www.facebook.com/pradofieldservice/" style="color: #676C74; text-decoration: none; margin-right: 16px;">Facebook</a>
                                  <a href="https://www.instagram.com/pradofieldservice/" style="color: #676C74; text-decoration: none;">Instagram</a>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>
            </tbody>
          </table>
        </td>
      </tr>
    </tbody>
  </table>
</body>
</html>`;
}

async function resolveTenants(supabase) {
  const [{ data: orgs }, { data: profiles }, { data: authUsersRes }] = await Promise.all([
    supabase.from('organizations').select('id, name, owner_id'),
    supabase.from('user_profiles').select('user_id, first_name, last_name'),
    supabase.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const profileByUserId = new Map();
  for (const p of profiles || []) {
    profileByUserId.set(p.user_id, p);
  }

  const orgByOwnerId = new Map();
  for (const org of orgs || []) {
    if (org.owner_id && !orgByOwnerId.has(org.owner_id)) {
      orgByOwnerId.set(org.owner_id, org);
    }
  }

  const tenantsByEmail = new Map();
  const authUsers = authUsersRes?.users || [];

  for (const u of authUsers) {
    const email = (u.email || '').trim().toLowerCase();
    if (!email) continue;

    const org = orgByOwnerId.get(u.id);
    const prof = profileByUserId.get(u.id);
    const firstName =
      prof?.first_name?.trim() ||
      u.user_metadata?.first_name?.trim() ||
      (u.user_metadata?.full_name || '').split(' ')[0]?.trim() ||
      '';

    if (org || !tenantsByEmail.has(email)) {
      tenantsByEmail.set(email, {
        email,
        recipientName: firstName || 'Team',
        organizationName: org?.name?.trim() || '',
      });
    }
  }

  return Array.from(tenantsByEmail.values());
}

async function main() {
  const args = process.argv.slice(2);
  const sendAll = args.includes('--all');
  const testIdx = args.indexOf('--test');
  const testEmail =
    testIdx !== -1 && args[testIdx + 1]
      ? args[testIdx + 1].trim().toLowerCase()
      : 'cgdiazv@gmail.com';

  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    console.error('Missing RESEND_API_KEY in environment.');
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabase =
    supabaseUrl && supabaseServiceKey
      ? createClient(supabaseUrl, supabaseServiceKey)
      : null;

  const tenants = supabase ? await resolveTenants(supabase) : [];
  console.log(`Discovered ${tenants.length} tenant account(s) in database.`);

  const resend = new Resend(resendApiKey);
  const fromEmail = (process.env.RESEND_FROM_EMAIL || 'notifications@pradocommerce.com').trim();
  const fromAddress = `Prado <${fromEmail}>`;
  const replyTo = process.env.RESEND_REPLY_TO_EMAIL || undefined;

  if (!sendAll) {
    const matchedTenant = tenants.find((t) => t.email === testEmail);
    const recipientName = matchedTenant?.recipientName || 'Carlos';
    const organizationName = matchedTenant?.organizationName || 'Prado Systems';

    const html = buildDispatchPortalEmailHtml({
      recipientName,
      organizationName,
    });

    console.log(
      `Sending TEST Dispatch & Driver Portal email to ${testEmail} (Name: "${recipientName}", Org: "${organizationName}")...`
    );

    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: testEmail,
      subject: EMAIL_SUBJECT,
      html,
      replyTo,
    });

    if (error) {
      console.error('Failed to send test email:', error);
      process.exit(1);
    }

    console.log(`Test email sent successfully to ${testEmail}! Resend ID: ${data?.id}`);
    return;
  }

  console.log(`Broadcasting Dispatch & Driver Portal email to all ${tenants.length} tenant(s)...`);
  let sentCount = 0;
  for (const tenant of tenants) {
    const html = buildDispatchPortalEmailHtml({
      recipientName: tenant.recipientName,
      organizationName: tenant.organizationName,
    });

    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: tenant.email,
      subject: EMAIL_SUBJECT,
      html,
      replyTo,
    });

    if (error) {
      console.error(`Failed for ${tenant.email}:`, error.message);
    } else {
      sentCount++;
      console.log(`Sent to ${tenant.email} (${tenant.organizationName || 'No Org'}) -> ID: ${data?.id}`);
    }
  }

  console.log(`Completed broadcast: ${sentCount}/${tenants.length} emails sent.`);
}

main().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
