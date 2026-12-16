import * as React from 'react';
import { formatDocumentNumber, normalizeDocumentEmailHeaderColor } from '@/lib/documentBranding';
import { formatCurrency, normalizeCurrencyCode, SupportedCurrencyCode } from '@/lib/currency';

export type LineItem = {
  name: string;
  price: number;
  quantity?: number;
  subtitle?: string;
};

type EstimateLike = {
  title?: string;
  estimated_amount?: number;
  description?: string | null;
  created_at?: string;
  estimate_number?: number | null;
  payment_terms?: string | null;
};

type EstimateEmailProps = {
  customerName: string;
  estimate: EstimateLike;
  organizationSlogan?: string;
  organizationName?: string;
  organizationLogoUrl?: string;
  headerColor?: string;
  paymentTerms?: string | null;
  currencyCode?: string;
  lineItems?: LineItem[];
  notes?: string | null;
  approveUrl?: string;
  declineUrl?: string;
};

const FONT_STACK = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

export function parseEstimateDescription(rawDescription: string | null | undefined) {
  const text = (rawDescription || '').trim();
  const breakdownLabels = [
    'Detalle de servicios:',
    'Service breakdown:',
    'Detalle de Servicios:',
    'Service Breakdown:',
  ];
  const breakdownLabel = breakdownLabels.find((label) => text.includes(label));

  let notes = text;
  let breakdownText = '';

  if (breakdownLabel) {
    const parts = text.split(breakdownLabel);
    notes = (parts[0] || '').trim();
    breakdownText = (parts.slice(1).join(breakdownLabel) || '').trim();
  }

  const items: LineItem[] = [];

  if (breakdownText) {
    const lines = breakdownText.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('- ')) continue;
      const cleaned = line.replace(/^-\s*/, '');
      const match = cleaned.match(/^(.*):\s*\$?([0-9]+(?:\.[0-9]+)?)$/);
      if (match) {
        const serviceName = (match[1] || '').trim();
        const servicePrice = Number.parseFloat(match[2] || '0');
        if (serviceName && Number.isFinite(servicePrice) && servicePrice > 0) {
          items.push({
            name: serviceName,
            price: servicePrice,
            quantity: 1,
            subtitle: 'Quoted service item',
          });
        }
      }
    }
  }

  // Fallback: If no breakdown header was present, inspect bullet lines matching "- Item: $Price"
  if (items.length === 0 && text) {
    const lines = text.split(/\r?\n/);
    const nonItemLines: string[] = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const match = line.match(/^-\s*(.*?):\s*\$?([0-9]+(?:\.[0-9]+)?)$/);
      if (match) {
        const serviceName = (match[1] || '').trim();
        const servicePrice = Number.parseFloat(match[2] || '0');
        if (serviceName && Number.isFinite(servicePrice) && servicePrice > 0) {
          items.push({
            name: serviceName,
            price: servicePrice,
            quantity: 1,
            subtitle: 'Quoted service item',
          });
          continue;
        }
      }
      nonItemLines.push(rawLine);
    }
    if (items.length > 0) {
      notes = nonItemLines.join('\n').trim();
    }
  }

  return { lineItems: items, notes };
}

function formatDate(value: string | null | undefined, locale = 'en-US') {
  if (!value) return null;
  const d = new Date(value.includes('T') ? value : `${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export default function EstimateEmail({
  customerName,
  estimate,
  organizationSlogan = '',
  organizationName = 'Prado Systems',
  organizationLogoUrl = '',
  headerColor = '#009966',
  paymentTerms = estimate?.payment_terms,
  currencyCode = 'USD',
  lineItems: explicitLineItems,
  notes: explicitNotes,
  approveUrl,
  declineUrl,
}: EstimateEmailProps) {
  const normalizedCurrency: SupportedCurrencyCode = normalizeCurrencyCode(currencyCode);
  const totalAmount = Number(estimate?.estimated_amount || 0);
  const estimateTitle = estimate?.title?.trim() || 'General Service';
  const safeCustomerName = customerName?.trim() || 'Customer';
  const headerTitle = organizationName?.trim() || 'Prado Systems';
  const footerYear = new Date().getFullYear();
  const normalizedHeaderColor = normalizeDocumentEmailHeaderColor(headerColor);
  const formattedEstimateNumber = formatDocumentNumber('estimate', estimate?.estimate_number);
  const formattedDate = formatDate(estimate?.created_at) || formatDate(new Date().toISOString());

  // Parse items from description if not explicitly provided
  const parsed =
    explicitLineItems && explicitLineItems.length > 0
      ? { lineItems: explicitLineItems, notes: explicitNotes || '' }
      : parseEstimateDescription(estimate?.description);

  const activeLineItems: LineItem[] =
    parsed.lineItems.length > 0
      ? parsed.lineItems
      : [
          {
            name: estimateTitle,
            price: totalAmount,
            quantity: 1,
            subtitle: 'Quoted service item',
          },
        ];

  const subtotal = activeLineItems.reduce(
    (sum, item) => sum + item.price * (item.quantity || 1),
    0
  );
  const finalTotal = totalAmount > 0 ? totalAmount : subtotal;
  const subtotalStr = formatCurrency(subtotal > 0 ? subtotal : finalTotal, normalizedCurrency);
  const grandTotalStr = formatCurrency(finalTotal, normalizedCurrency);
  const displayNotes = explicitNotes ?? parsed.notes;
  const hasNotes = Boolean(displayNotes && displayNotes.trim());

  return (
    <div style={{ fontFamily: FONT_STACK, backgroundColor: '#ffffff', margin: 0, padding: 0, color: '#262626' }}>
      <table
        role="presentation"
        cellPadding={0}
        cellSpacing={0}
        border={0}
        width="100%"
        style={{ backgroundColor: '#ffffff', borderCollapse: 'collapse' }}
      >
        <tbody>
          <tr>
            <td align="center" style={{ padding: 0 }}>
              <table
                role="presentation"
                cellPadding={0}
                cellSpacing={0}
                border={0}
                width="100%"
                style={{ maxWidth: 680, width: '100%', margin: '0 auto', borderCollapse: 'collapse', backgroundColor: '#ffffff' }}
              >
                <tbody>
                  {/* Band 1: Brand Header & Editorial Hero (White) */}
                  <tr>
                    <td style={{ padding: '32px 44px 36px 44px', backgroundColor: '#ffffff' }}>
                      <table
                        role="presentation"
                        cellPadding={0}
                        cellSpacing={0}
                        border={0}
                        width="100%"
                        style={{ borderCollapse: 'collapse', borderBottom: '1px solid #EAECEF' }}
                      >
                        <tbody>
                          <tr>
                            <td style={{ paddingBottom: 20, verticalAlign: 'middle', textAlign: 'left' }}>
                              {organizationLogoUrl ? (
                                <img
                                  src={organizationLogoUrl}
                                  alt={`${headerTitle} logo`}
                                  width="38"
                                  height="38"
                                  style={{
                                    display: 'inline-block',
                                    verticalAlign: 'middle',
                                    width: 38,
                                    height: 38,
                                    marginRight: 12,
                                    objectFit: 'contain',
                                  }}
                                />
                              ) : null}
                              <div style={{ display: 'inline-block', verticalAlign: 'middle' }}>
                                <div style={{ fontSize: 18, fontWeight: 700, color: '#111111', letterSpacing: '-0.3px', lineHeight: '22px' }}>
                                  {headerTitle}
                                </div>
                                {organizationSlogan?.trim() ? (
                                  <div style={{ fontSize: 12, color: '#676C74', marginTop: 2 }}>
                                    {organizationSlogan.trim()}
                                  </div>
                                ) : null}
                              </div>
                            </td>
                            <td style={{ paddingBottom: 20, verticalAlign: 'middle', textAlign: 'right' }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: normalizedHeaderColor, textTransform: 'uppercase', letterSpacing: '1.2px' }}>
                                QUOTE
                              </div>
                              {formattedEstimateNumber ? (
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#5C626B', marginTop: 3 }}>
                                  #{formattedEstimateNumber}
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <h1 style={{ margin: '32px 0 14px 0', fontSize: 30, lineHeight: '38px', fontWeight: 400, color: '#111111', letterSpacing: '-0.7px' }}>
                        Your quote is ready.
                      </h1>
                      <div style={{ width: 24, height: 2, backgroundColor: normalizedHeaderColor, marginBottom: 20 }} />
                      <p style={{ margin: '0 0 8px 0', fontSize: 15, lineHeight: '24px', color: '#111111', fontWeight: 600 }}>
                        Hello {safeCustomerName},
                      </p>
                      <p style={{ margin: 0, fontSize: 15, lineHeight: '24px', color: '#3C4043' }}>
                        We have prepared a detailed quote for your review. Below is the complete breakdown of the requested services.
                      </p>
                    </td>
                  </tr>

                  {/* Band 2: Quote Overview (Soft Off-White #F9F9F9) */}
                  <tr>
                    <td style={{ padding: '24px 44px', backgroundColor: '#F9F9F9' }}>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse', fontSize: 14 }}>
                        <tbody>
                          <tr>
                            <td style={{ padding: '7px 12px 7px 0', color: '#676C74', width: '34%', borderBottom: '1px solid #EAECEF' }}>
                              Quote Date
                            </td>
                            <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {formattedDate}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '7px 12px 7px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                              Service Title
                            </td>
                            <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {estimateTitle}
                            </td>
                          </tr>
                          {paymentTerms ? (
                            <tr>
                              <td style={{ padding: '7px 12px 7px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                                Payment Terms
                              </td>
                              <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                                {paymentTerms}
                              </td>
                            </tr>
                          ) : null}
                          <tr>
                            <td style={{ padding: '7px 12px 7px 0', color: '#676C74' }}>
                              Currency
                            </td>
                            <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600 }}>
                              {normalizedCurrency}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Band 3: Detailed Line Items Table (White) */}
                  <tr>
                    <td style={{ padding: '32px 44px', backgroundColor: '#ffffff' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr>
                            <th style={{ padding: '0 8px 12px 0', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '0.9px', borderBottom: '1px solid #111111' }}>
                              Description
                            </th>
                            <th style={{ padding: '0 8px 12px 8px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '0.9px', borderBottom: '1px solid #111111', width: 48 }}>
                              Qty
                            </th>
                            <th style={{ padding: '0 8px 12px 8px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '0.9px', borderBottom: '1px solid #111111', width: 96 }}>
                              Unit Price
                            </th>
                            <th style={{ padding: '0 0 12px 8px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '0.9px', borderBottom: '1px solid #111111', width: 96 }}>
                              Amount
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeLineItems.map((item, idx) => {
                            const qty = item.quantity || 1;
                            const lineAmount = item.price * qty;
                            return (
                              <tr key={idx}>
                                <td style={{ padding: '14px 8px 14px 0', textAlign: 'left', borderBottom: '1px solid #EAECEF', verticalAlign: 'top' }}>
                                  <div style={{ fontSize: 14, fontWeight: 600, color: '#111111' }}>
                                    {item.name}
                                  </div>
                                  <div style={{ fontSize: 12, color: '#676C74', marginTop: 2 }}>
                                    {item.subtitle || 'Quoted service item'}
                                  </div>
                                </td>
                                <td style={{ padding: '14px 8px', textAlign: 'center', fontSize: 14, color: '#3C4043', borderBottom: '1px solid #EAECEF', verticalAlign: 'top' }}>
                                  {qty}
                                </td>
                                <td style={{ padding: '14px 8px', textAlign: 'right', fontSize: 14, color: '#3C4043', borderBottom: '1px solid #EAECEF', verticalAlign: 'top' }}>
                                  {formatCurrency(item.price, normalizedCurrency)}
                                </td>
                                <td style={{ padding: '14px 0 14px 8px', textAlign: 'right', fontSize: 14, fontWeight: 600, color: '#111111', borderBottom: '1px solid #EAECEF', verticalAlign: 'top' }}>
                                  {formatCurrency(lineAmount, normalizedCurrency)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>

                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse', marginTop: 18 }}>
                        <tbody>
                          <tr>
                            <td style={{ width: '48%' }} />
                            <td style={{ padding: '5px 0', fontSize: 13, color: '#676C74', textAlign: 'right', paddingRight: 16 }}>
                              Quoted Subtotal
                            </td>
                            <td style={{ padding: '5px 0', fontSize: 14, fontWeight: 600, color: '#111111', textAlign: 'right', width: 110 }}>
                              {subtotalStr}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Band 4: Total Quote Highlight (Deep Midnight #1E2235) */}
                  <tr>
                    <td style={{ padding: '32px 44px', backgroundColor: '#1E2235' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#6AE5A3', textTransform: 'uppercase', letterSpacing: '1.2px', marginBottom: 6 }}>
                        Total Quote
                      </div>
                      <div style={{ fontSize: 32, lineHeight: '38px', fontWeight: 400, color: '#ffffff', letterSpacing: '-0.8px' }}>
                        {grandTotalStr}
                      </div>
                    </td>
                  </tr>

                  {/* Optional Band 5: Notes / Scope of Work (#F9F9F9) */}
                  {hasNotes ? (
                    <tr>
                      <td style={{ padding: '28px 44px', backgroundColor: '#F9F9F9' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 8 }}>
                          Notes / Scope of Work
                        </div>
                        <div style={{ fontSize: 14, color: '#3C4043', lineHeight: '22px', whiteSpace: 'pre-wrap' }}>
                          {displayNotes!.trim()}
                        </div>
                      </td>
                    </tr>
                  ) : null}

                  {/* Band 6: Action & Closing Note (White) */}
                  <tr>
                    <td style={{ padding: '28px 44px 36px 44px', backgroundColor: '#ffffff' }}>
                      {approveUrl ? (
                        <div style={{ marginBottom: 22 }}>
                          <p style={{ margin: '0 0 14px 0', fontSize: 14, lineHeight: '22px', color: '#3C4043' }}>
                            Ready to move forward? Click below to approve this quote directly — no account or login needed.
                          </p>
                          <table role="presentation" cellPadding={0} cellSpacing={0} border={0}>
                            <tbody>
                              <tr>
                                <td style={{ paddingRight: 10 }}>
                                  <a
                                    href={approveUrl}
                                    style={{
                                      display: 'inline-block',
                                      backgroundColor: normalizedHeaderColor,
                                      color: '#ffffff',
                                      textDecoration: 'none',
                                      fontSize: 14,
                                      fontWeight: 700,
                                      padding: '12px 24px',
                                      borderRadius: 8,
                                    }}
                                  >
                                    Approve Quote
                                  </a>
                                </td>
                                {declineUrl ? (
                                  <td>
                                    <a
                                      href={declineUrl}
                                      style={{
                                        display: 'inline-block',
                                        backgroundColor: '#F3F4F6',
                                        color: '#374151',
                                        textDecoration: 'none',
                                        fontSize: 13,
                                        fontWeight: 600,
                                        padding: '12px 18px',
                                        borderRadius: 8,
                                        border: '1px solid #E5E7EB',
                                      }}
                                    >
                                      Decline
                                    </a>
                                  </td>
                                ) : null}
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p style={{ margin: '0 0 12px 0', fontSize: 14, lineHeight: '22px', color: '#3C4043' }}>
                          If you approve this quote, please let us know or reply directly to this email to schedule your service.
                        </p>
                      )}
                      <p style={{ margin: 0, fontSize: 14, color: '#111111' }}>
                        Thank you for choosing <strong>{headerTitle}</strong>.
                      </p>
                    </td>
                  </tr>

                  {/* Band 7: Editorial Footer (#F9F9F9) */}
                  <tr>
                    <td style={{ padding: '24px 44px 32px 44px', backgroundColor: '#F9F9F9', borderTop: '1px solid #BCC0C3', textAlign: 'left', fontSize: 12, color: '#676C74' }}>
                      &copy; {footerYear} {headerTitle}. All rights reserved.
                    </td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
