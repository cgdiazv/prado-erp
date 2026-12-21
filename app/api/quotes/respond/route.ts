import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { createAdminClient } from '@/lib/supabaseAdmin';
import { verifyQuoteApprovalToken } from '@/lib/quoteApprovalToken';
import { notifyOrganizationUsers } from '@/lib/webPush';
import { formatDocumentNumber } from '@/lib/documentBranding';
import { formatCurrency, normalizeCurrencyCode } from '@/lib/currency';
import { getResendFromAddress } from '@/lib/resend';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const estimateId = typeof body?.estimateId === 'string' ? body.estimateId.trim() : '';
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    const decision = body?.decision === 'approved' || body?.decision === 'declined' ? body.decision : null;
    const customerNote =
      typeof body?.customerNote === 'string' ? body.customerNote.trim().slice(0, 500) : '';

    if (!estimateId || !token || !decision) {
      return NextResponse.json({ error: 'Invalid quote response parameters.' }, { status: 400 });
    }

    if (!verifyQuoteApprovalToken(estimateId, token)) {
      return NextResponse.json({ error: 'Invalid or expired quote approval link.' }, { status: 403 });
    }

    const supabaseAdmin = createAdminClient();

    const { data: estimate, error: fetchError } = await supabaseAdmin
      .from('estimates')
      .select(
        `
        id,
        organization_id,
        customer_id,
        title,
        description,
        estimated_amount,
        estimate_number,
        status,
        customers (
          first_name,
          last_name,
          company_name,
          email
        )
      `
      )
      .eq('id', estimateId)
      .maybeSingle();

    if (fetchError || !estimate) {
      return NextResponse.json({ error: 'Quote not found.' }, { status: 404 });
    }

    const currentStatus = String(estimate.status || '').toLowerCase();
    if (currentStatus === 'approved' && decision === 'approved') {
      return NextResponse.json({ success: true, status: 'approved', alreadyResponded: true });
    }
    if (currentStatus === 'declined' && decision === 'declined') {
      return NextResponse.json({ success: true, status: 'declined', alreadyResponded: true });
    }

    const customerRaw = Array.isArray(estimate.customers) ? estimate.customers[0] : estimate.customers;
    const customerName =
      `${customerRaw?.first_name || ''} ${customerRaw?.last_name || ''}`.trim() ||
      customerRaw?.company_name ||
      'A customer';

    // Record the customer's response in audit_logs WITHOUT changing estimates.status,
    // so the Prado user retains full control to approve/convert to a Job or decline/archive.
    if (estimate.organization_id) {
      await supabaseAdmin.from('audit_logs').insert({
        event_type: 'quote_customer_response',
        organization_id: estimate.organization_id,
        actor_email: customerRaw?.email || null,
        metadata: {
          estimate_id: estimateId,
          decision,
          customer_note: customerNote || null,
          customer_name: customerName,
          responded_at: new Date().toISOString(),
        },
      });
    }

    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id, name, owner_id, invoice_currency_code')
      .eq('id', estimate.organization_id)
      .maybeSingle();

    const currencyCode = normalizeCurrencyCode(org?.invoice_currency_code || 'USD');
    const formattedAmount = formatCurrency(Number(estimate.estimated_amount || 0), currencyCode);
    const quoteNum = formatDocumentNumber('estimate', estimate.estimate_number);
    const quoteLabel = quoteNum ? `Quote #${quoteNum}` : 'Quote';
    const isApproved = decision === 'approved';

    const notifTitle = isApproved
      ? `Customer Approved Quote: ${customerName}`
      : `Customer Declined Quote: ${customerName}`;

    const notifBody = isApproved
      ? `${customerName} approved ${quoteLabel} (${estimate.title} — ${formattedAmount}). Review in Quotes to approve and schedule the Job.${customerNote ? ` Note: "${customerNote}"` : ''}`
      : `${customerName} declined ${quoteLabel} (${estimate.title} — ${formattedAmount}). Review in Quotes to decline or archive.${customerNote ? ` Note: "${customerNote}"` : ''}`;

    // 1. Send in-app + Web Push notifications to the organization owner & team
    if (estimate.organization_id) {
      await notifyOrganizationUsers({
        organizationId: estimate.organization_id,
        title: notifTitle,
        body: notifBody,
        type: 'quote',
        linkUrl: '/dashboard/estimates',
      });
    }

    // 2. Also email the organization owner as an instant backup alert
    if (process.env.RESEND_API_KEY && org?.owner_id) {
      try {
        const { data: ownerData } = await supabaseAdmin.auth.admin.getUserById(org.owner_id);
        const ownerEmail = ownerData?.user?.email;
        if (ownerEmail) {
          const resend = new Resend(process.env.RESEND_API_KEY);
          const escapeHtml = (v: string) =>
            v
              .replaceAll('&', '&amp;')
              .replaceAll('<', '&lt;')
              .replaceAll('>', '&gt;')
              .replaceAll('"', '&quot;');

          await resend.emails.send({
            from: getResendFromAddress({ displayName: 'Prado Alerts' }),
            to: ownerEmail,
            subject: notifTitle,
            html: `
              <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff; color: #0f172a;">
                <h2 style="margin-top: 0; color: ${isApproved ? '#059669' : '#e11d48'};">
                  ${isApproved ? 'Customer Approved Your Quote' : 'Customer Declined Your Quote'}
                </h2>
                <p><strong>Customer:</strong> ${escapeHtml(customerName)}</p>
                <p><strong>Quote:</strong> ${escapeHtml(quoteLabel)} — ${escapeHtml(estimate.title || '')}</p>
                <p><strong>Amount:</strong> ${escapeHtml(formattedAmount)}</p>
                ${customerNote ? `<p><strong>Customer Note:</strong> ${escapeHtml(customerNote)}</p>` : ''}
                <p style="margin-top: 20px;">
                  <a href="${(process.env.NEXT_PUBLIC_SITE_URL || 'https://pradojob.com').replace(/\/+$/, '')}/en/dashboard/estimates" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-weight: 700; padding: 10px 18px; border-radius: 8px;">
                    Open Quotes in Prado
                  </a>
                </p>
              </div>
            `,
          });
        }
      } catch (emailErr) {
        console.warn('[QuoteRespond] Owner email alert failed:', emailErr);
      }
    }

    return NextResponse.json({
      success: true,
      status: decision,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to process quote response.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
