import { createAdminClient } from '@/lib/supabaseAdmin';
import { verifyQuoteApprovalToken } from '@/lib/quoteApprovalToken';
import { formatDocumentNumber, normalizeDocumentEmailHeaderColor } from '@/lib/documentBranding';
import { formatCurrency, normalizeCurrencyCode } from '@/lib/currency';
import QuoteResponseClient from './QuoteResponseClient';

export const dynamic = 'force-dynamic';

export default async function QuoteResponsePage({
  params,
  searchParams,
}: {
  params: Promise<{ lng?: string }>;
  searchParams: Promise<{ id?: string; token?: string; action?: string }>;
}) {
  const resolvedParams = await params;
  const resolvedSearch = await searchParams;
  const locale = resolvedParams.lng || 'en';
  const isEs = locale.toLowerCase().startsWith('es');

  const estimateId = (resolvedSearch.id || '').trim();
  const token = (resolvedSearch.token || '').trim();
  const actionParam = resolvedSearch.action === 'approve' || resolvedSearch.action === 'decline'
    ? resolvedSearch.action
    : null;

  if (!estimateId || !token || !verifyQuoteApprovalToken(estimateId, token)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm space-y-2">
          <h1 className="text-lg font-bold text-slate-900">
            {isEs ? 'Enlace de cotización inválido' : 'Invalid Quote Link'}
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            {isEs
              ? 'Este enlace no es válido o ha expirado. Por favor abre el enlace directamente desde el correo electrónico de tu cotización.'
              : 'This approval link is invalid or incomplete. Please open the link directly from your quote email.'}
          </p>
        </div>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();
  const { data: estimate } = await supabaseAdmin
    .from('estimates')
    .select(
      `
      id,
      organization_id,
      title,
      description,
      estimated_amount,
      estimate_number,
      status,
      customers (
        first_name,
        last_name,
        company_name
      )
    `
    )
    .eq('id', estimateId)
    .maybeSingle();

  if (!estimate) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm space-y-2">
          <h1 className="text-lg font-bold text-slate-900">
            {isEs ? 'Cotización no encontrada' : 'Quote Not Found'}
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            {isEs
              ? 'No pudimos encontrar esta cotización. Es posible que haya sido eliminada.'
              : 'We could not find this quote. It may have been removed by the service provider.'}
          </p>
        </div>
      </div>
    );
  }

  const [{ data: org }, { data: responseLogs }] = await Promise.all([
    supabaseAdmin
      .from('organizations')
      .select('name, logo_url, document_email_header_color, invoice_currency_code')
      .eq('id', estimate.organization_id)
      .maybeSingle(),
    supabaseAdmin
      .from('audit_logs')
      .select('metadata, created_at')
      .eq('organization_id', estimate.organization_id)
      .eq('event_type', 'quote_customer_response')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  const priorCustomerResponse = (responseLogs || []).find(
    (row: any) => row?.metadata?.estimate_id === estimate.id
  );
  const priorDecision =
    priorCustomerResponse?.metadata?.decision === 'approved' ||
    priorCustomerResponse?.metadata?.decision === 'declined'
      ? (priorCustomerResponse.metadata.decision as string)
      : null;

  const effectiveInitialStatus =
    estimate.status === 'approved' || estimate.status === 'declined'
      ? estimate.status
      : priorDecision || estimate.status || 'sent';

  const customerRaw = Array.isArray(estimate.customers) ? estimate.customers[0] : estimate.customers;
  const customerName =
    `${customerRaw?.first_name || ''} ${customerRaw?.last_name || ''}`.trim() ||
    customerRaw?.company_name ||
    (isEs ? 'Cliente' : 'Customer');

  const currencyCode = normalizeCurrencyCode(org?.invoice_currency_code || 'USD');
  const formattedAmount = formatCurrency(Number(estimate.estimated_amount || 0), currencyCode);
  const quoteNumber = formatDocumentNumber('estimate', estimate.estimate_number);
  const headerColor = normalizeDocumentEmailHeaderColor(org?.document_email_header_color);

  return (
    <QuoteResponseClient
      estimateId={estimate.id}
      token={token}
      initialStatus={effectiveInitialStatus}
      initialAction={actionParam}
      organizationName={org?.name?.trim() || 'Prado Systems'}
      organizationLogoUrl={org?.logo_url || null}
      headerColor={headerColor}
      quoteNumber={quoteNumber}
      quoteTitle={estimate.title || (isEs ? 'Servicio cotizado' : 'Quoted Service')}
      customerName={customerName}
      formattedAmount={formattedAmount}
      notes={estimate.description || null}
      locale={locale}
    />
  );
}
