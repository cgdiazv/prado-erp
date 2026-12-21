import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';
import {
  buildHolidayCardEmailHtml,
  HOLIDAY_CARD_EMAIL_SUBJECT,
} from '@/lib/holidayCardEmail';
import { getResendFromAddress } from '@/lib/resend';

type TenantRecipient = {
  email: string;
  recipientName: string;
  organizationName: string;
};

async function resolveTenants(): Promise<TenantRecipient[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseServiceKey) return [];

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  const [{ data: orgs }, { data: profiles }, { data: authUsersRes }] = await Promise.all([
    supabase.from('organizations').select('id, name, owner_id'),
    supabase.from('user_profiles').select('user_id, first_name, last_name'),
    supabase.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const profileByUserId = new Map<string, { first_name?: string | null; last_name?: string | null }>();
  for (const p of profiles || []) {
    profileByUserId.set(p.user_id, p);
  }

  const orgByOwnerId = new Map<string, { name?: string | null }>();
  for (const org of orgs || []) {
    if (org.owner_id && !orgByOwnerId.has(org.owner_id)) {
      orgByOwnerId.set(org.owner_id, org);
    }
  }

  const tenantsByEmail = new Map<string, TenantRecipient>();
  const authUsers = authUsersRes?.users || [];

  for (const u of authUsers) {
    const email = (u.email || '').trim().toLowerCase();
    if (!email) continue;

    const org = orgByOwnerId.get(u.id);
    const prof = profileByUserId.get(u.id);
    const firstName =
      prof?.first_name?.trim() ||
      (typeof u.user_metadata?.first_name === 'string' ? u.user_metadata.first_name.trim() : '') ||
      (typeof u.user_metadata?.full_name === 'string'
        ? u.user_metadata.full_name.split(' ')[0]?.trim() || ''
        : '');

    if (org || !tenantsByEmail.has(email)) {
      tenantsByEmail.set(email, {
        email,
        recipientName: firstName,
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

  const baseUrlArgIdx = args.indexOf('--base-url');
  const explicitBaseUrl =
    baseUrlArgIdx !== -1 && args[baseUrlArgIdx + 1] ? args[baseUrlArgIdx + 1].trim() : '';
  const envBaseUrl = (process.env.PRODUCTION_APP_URL || process.env.NEXT_PUBLIC_APP_URL || process.env.APP_BASE_URL || '').trim();
  const isLocalUrl = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(url);
  const resolvedBaseUrl =
    explicitBaseUrl ||
    (envBaseUrl && !isLocalUrl(envBaseUrl) ? envBaseUrl : 'https://pradojob.com');
  const baseUrl = resolvedBaseUrl.replace(/\/+$/, '');
  console.log(`Using public base URL: ${baseUrl}`);
  const resend = new Resend(resendApiKey);
  const from = getResendFromAddress({ displayName: 'Prado' });
  const replyTo = process.env.RESEND_REPLY_TO_EMAIL || 'support@pradocommerce.com';

  const tenants = await resolveTenants();
  console.log(`Discovered ${tenants.length} tenant account(s) in database.`);

  if (!sendAll) {
    const matched = tenants.find((t) => t.email === testEmail);
    const recipientName = matched?.recipientName || 'Carlos';
    const organizationName = matched?.organizationName || '';

    const html = buildHolidayCardEmailHtml({
      customerName: recipientName,
      organizationName,
      baseUrl,
    });

    console.log(
      `Sending TEST Prado Holiday Card email to ${testEmail} (Name: "${recipientName}", Org: "${organizationName || 'none'}")...`
    );

    const { data, error } = await resend.emails.send({
      from,
      to: [testEmail],
      subject: `[TEST] ${HOLIDAY_CARD_EMAIL_SUBJECT}`,
      html,
      replyTo,
    });

    if (error) {
      console.error('Failed to send test holiday card email:', error);
      process.exit(1);
    }

    console.log(`Test holiday card email sent successfully to ${testEmail}! Resend ID: ${data?.id}`);
    return;
  }

  console.log(`Broadcasting Prado Holiday Card email to all ${tenants.length} tenant(s)...`);
  let sentCount = 0;

  for (let i = 0; i < tenants.length; i++) {
    const tenant = tenants[i];
    const html = buildHolidayCardEmailHtml({
      customerName: tenant.recipientName,
      organizationName: tenant.organizationName,
      baseUrl,
    });

    const { data, error } = await resend.emails.send({
      from,
      to: [tenant.email],
      subject: HOLIDAY_CARD_EMAIL_SUBJECT,
      html,
      replyTo,
    });

    if (error) {
      console.error(`Failed for ${tenant.email}:`, error.message);
    } else {
      sentCount++;
      console.log(`Sent to ${tenant.email} (${tenant.organizationName || 'No Org'}) -> ID: ${data?.id}`);
    }

    if (i < tenants.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 650));
    }
  }

  console.log(`Completed broadcast: ${sentCount}/${tenants.length} holiday card emails sent.`);
}

main().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
