import * as React from 'react';
import { formatDocumentNumber, normalizeDocumentEmailHeaderColor } from '@/lib/documentBranding';
import { formatCurrency, normalizeCurrencyCode, SupportedCurrencyCode } from '@/lib/currency';
import { LineItem, parseEstimateDescription } from '@/emails/estimate-email';

export type { LineItem };

type EstimateLike = {
  id?: string;
  title?: string;
  estimated_amount?: number;
  description?: string | null;
  created_at?: string;
  estimate_number?: number | null;
  payment_terms?: string | null;
};

export type QuoteApprovedEmailProps = {
  customerName: string;
  estimate: EstimateLike;
  scheduledDate: string;
  serviceLocation?: string | null;
  truckName?: string | null;
  calendarUrl?: string | null;
  organizationName?: string;
  organizationSlogan?: string;
  organizationLogoUrl?: string;
  headerColor?: string;
  currencyCode?: string;
  paymentTerms?: string | null;
  lineItems?: LineItem[];
  notes?: string | null;
};

const FONT_STACK = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

function formatDate(value: string | null | undefined, locale = 'en-US') {
  if (!value) return null;
  const d = new Date(value.includes('T') ? value : `${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(d);
}

export default function QuoteApprovedEmail({
  customerName,
  estimate,
  scheduledDate,
  serviceLocation,
  truckName,
  calendarUrl,
  organizationName = 'Prado Systems',
  organizationSlogan = '',
  organizationLogoUrl = '',
  headerColor = '#009966',
  currencyCode = 'USD',
  paymentTerms = estimate?.payment_terms,
  lineItems: explicitLineItems,
  notes: explicitNotes,
}: QuoteApprovedEmailProps) {
  const normalizedCurrency: SupportedCurrencyCode = normalizeCurrencyCode(currencyCode);
  const totalAmount = Number(estimate?.estimated_amount || 0);
  const serviceTitle = estimate?.title?.trim() || 'General Service';
  const safeCustomerName = customerName?.trim() || 'Customer';
  const headerTitle = organizationName?.trim() || 'Prado Systems';
  const footerYear = new Date().getFullYear();
  const normalizedHeaderColor = normalizeDocumentEmailHeaderColor(headerColor);
  const formattedEstimateNumber = formatDocumentNumber('estimate', estimate?.estimate_number);
  const formattedScheduledDate = formatDate(scheduledDate) || scheduledDate?.trim() || 'To be determined';

  const parsed =
    explicitLineItems && explicitLineItems.length > 0
      ? { lineItems: explicitLineItems, notes: explicitNotes || '' }
      : parseEstimateDescription(estimate?.description);

  const activeLineItems: LineItem[] =
    parsed.lineItems.length > 0
      ? parsed.lineItems
      : [
          {
            name: serviceTitle,
            price: totalAmount,
            quantity: 1,
            subtitle: 'Approved quoted service item',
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
                                QUOTE APPROVED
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
                        Your quote is approved and scheduled.
                      </h1>
                      <div style={{ width: 24, height: 2, backgroundColor: normalizedHeaderColor, marginBottom: 20 }} />
                      <p style={{ margin: '0 0 8px 0', fontSize: 15, lineHeight: '24px', color: '#111111', fontWeight: 600 }}>
                        Hello {safeCustomerName},
                      </p>
                      <p style={{ margin: 0, fontSize: 15, lineHeight: '24px', color: '#3C4043' }}>
                        Great news. Your quote has been approved and converted into a scheduled service job. Below is your confirmation and full breakdown.
                      </p>
                    </td>
                  </tr>

                  {/* Band 2: Confirmation & Total Highlight (Deep Midnight #1E2235) */}
                  <tr>
                    <td style={{ padding: '32px 44px', backgroundColor: '#1E2235' }}>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse' }}>
                        <tbody>
                          <tr>
                            <td style={{ verticalAlign: 'middle', textAlign: 'left' }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#6AE5A3', textTransform: 'uppercase', letterSpacing: '1.2px', marginBottom: 6 }}>
                                &#10003; Confirmed &middot; Total Approved
                              </div>
                              <div style={{ fontSize: 32, lineHeight: '38px', fontWeight: 400, color: '#ffffff', letterSpacing: '-0.8px' }}>
                                {grandTotalStr}
                              </div>
                              <div style={{ fontSize: 13, color: '#D8DEE9', marginTop: 6 }}>
                                Scheduled for <strong style={{ color: '#ffffff' }}>{formattedScheduledDate}</strong>
                              </div>
                            </td>
                            {calendarUrl ? (
                              <td style={{ verticalAlign: 'middle', textAlign: 'right' }}>
                                <a
                                  href={calendarUrl}
                                  style={{
                                    display: 'inline-block',
                                    backgroundColor: normalizedHeaderColor,
                                    color: '#ffffff',
                                    textDecoration: 'none',
                                    fontWeight: 600,
                                    fontSize: 14,
                                    padding: '13px 26px',
                                    borderRadius: 3,
                                    letterSpacing: '0.2px',
                                  }}
                                >
                                  Add to Calendar &rarr;
                                </a>
                              </td>
                            ) : null}
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Band 3: Quote & Schedule Overview (Soft Off-White #F9F9F9) */}
                  <tr>
                    <td style={{ padding: '24px 44px', backgroundColor: '#F9F9F9' }}>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse', fontSize: 14 }}>
                        <tbody>
                          {formattedEstimateNumber ? (
                            <tr>
                              <td style={{ padding: '7px 12px 7px 0', color: '#676C74', width: '34%', borderBottom: '1px solid #EAECEF' }}>
                                Quote #
                              </td>
                              <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                                {formattedEstimateNumber}
                              </td>
                            </tr>
                          ) : null}
                          <tr>
                            <td style={{ padding: '7px 12px 7px 0', color: '#676C74', width: '34%', borderBottom: '1px solid #EAECEF' }}>
                              Scheduled Service
                            </td>
                            <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {serviceTitle}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '7px 12px 7px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                              Scheduled Date
                            </td>
                            <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {formattedScheduledDate}
                            </td>
                          </tr>
                          {serviceLocation ? (
                            <tr>
                              <td style={{ padding: '7px 12px 7px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                                Service Location
                              </td>
                              <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                                {serviceLocation}
                              </td>
                            </tr>
                          ) : null}
                          {truckName ? (
                            <tr>
                              <td style={{ padding: '7px 12px 7px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                                Assigned Vehicle
                              </td>
                              <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                                {truckName}
                              </td>
                            </tr>
                          ) : null}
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

                  {/* Band 4: Line Items Table (White) */}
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
                                    {item.subtitle || 'Approved quoted service item'}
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
                          <tr>
                            <td />
                            <td style={{ padding: '10px 16px 0 0', fontSize: 13, fontWeight: 700, color: normalizedHeaderColor, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.6px', borderTop: '1px solid #EAECEF' }}>
                              Total Approved
                            </td>
                            <td style={{ padding: '10px 0 0 0', fontSize: 16, fontWeight: 700, color: normalizedHeaderColor, textAlign: 'right', borderTop: '1px solid #EAECEF' }}>
                              {grandTotalStr}
                            </td>
                          </tr>
                        </tbody>
                      </table>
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
                    <td style={{ padding: '28px 44px 36px 44px', backgroundColor: '#ffffff', borderTop: hasNotes ? 'none' : '1px solid #EAECEF' }}>
                      <p style={{ margin: '0 0 12px 0', fontSize: 14, lineHeight: '22px', color: '#3C4043' }}>
                        Our team will arrive as scheduled. If you need to make any changes or have any questions, reply directly to this email.
                      </p>
                      <p style={{ margin: '0 0 16px 0', fontSize: 14, color: '#111111' }}>
                        Thank you for choosing <strong>{headerTitle}</strong>.
                      </p>
                      <p style={{ margin: 0, fontSize: 14, color: '#676C74' }}>
                        Best regards,<br />
                        <strong style={{ color: '#111111' }}>The {headerTitle} Team</strong>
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

export const EstimateApprovedEmail = QuoteApprovedEmail;
