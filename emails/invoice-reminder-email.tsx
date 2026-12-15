import * as React from 'react';
import { formatCurrency, normalizeCurrencyCode, SupportedCurrencyCode } from '@/lib/currency';
import { formatDocumentNumber, normalizeDocumentEmailHeaderColor } from '@/lib/documentBranding';

export type InvoiceReminderEmailProps = {
  customerName: string;
  serviceName: string;
  dueDate: string;
  daysOverdue?: number;
  baseAmount: number;
  taxAmount: number;
  taxRatePercent?: number;
  currencyCode?: string;
  totalAmount: number;
  invoiceNumber?: number | null;
  paymentUrl?: string;
  organizationName?: string;
  organizationSlogan?: string;
  organizationLogoUrl?: string;
  headerColor?: string;
  notes?: string | null;
};

const FONT_STACK = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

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

export default function InvoiceReminderEmail({
  customerName,
  serviceName,
  dueDate,
  daysOverdue = 0,
  baseAmount,
  taxAmount,
  taxRatePercent = 8.25,
  currencyCode = 'USD',
  totalAmount,
  invoiceNumber,
  paymentUrl,
  organizationName = 'Prado Systems',
  organizationSlogan = '',
  organizationLogoUrl = '',
  headerColor = '#009966',
  notes = '',
}: InvoiceReminderEmailProps) {
  const normalizedCurrency: SupportedCurrencyCode = normalizeCurrencyCode(currencyCode);
  const safeTaxRatePercent = Number.isFinite(taxRatePercent) ? Number(taxRatePercent) : 8.25;
  const headerTitle = organizationName?.trim() || 'Prado Systems';
  const safeCustomerName = customerName?.trim() || 'Customer';
  const safeServiceName = serviceName?.trim() || 'General Service';
  const formattedDueDate = formatDate(dueDate) || dueDate?.trim() || 'Upon Receipt';
  const baseStr = formatCurrency(baseAmount, normalizedCurrency);
  const taxStr = formatCurrency(taxAmount, normalizedCurrency);
  const totalStr = formatCurrency(totalAmount, normalizedCurrency);
  const footerYear = new Date().getFullYear();
  const normalizedHeaderColor = normalizeDocumentEmailHeaderColor(headerColor);
  const formattedInvoiceNumber = formatDocumentNumber('invoice', invoiceNumber);
  const isOverdue = daysOverdue > 0;
  const accentColor = isOverdue ? '#dc2626' : normalizedHeaderColor;
  const hasNotes = Boolean(notes && notes.trim());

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
                              <div style={{ fontSize: 11, fontWeight: 700, color: accentColor, textTransform: 'uppercase', letterSpacing: '1.2px' }}>
                                {isOverdue ? 'OVERDUE INVOICE' : 'PAYMENT REMINDER'}
                              </div>
                              {formattedInvoiceNumber ? (
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#5C626B', marginTop: 3 }}>
                                  #{formattedInvoiceNumber}
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <h1 style={{ margin: '32px 0 14px 0', fontSize: 30, lineHeight: '38px', fontWeight: 400, color: '#111111', letterSpacing: '-0.7px' }}>
                        {isOverdue ? 'Your invoice is past due.' : 'A friendly payment reminder.'}
                      </h1>
                      <div style={{ width: 24, height: 2, backgroundColor: accentColor, marginBottom: 20 }} />
                      <p style={{ margin: '0 0 8px 0', fontSize: 15, lineHeight: '24px', color: '#111111', fontWeight: 600 }}>
                        Hello {safeCustomerName},
                      </p>
                      <p style={{ margin: 0, fontSize: 15, lineHeight: '24px', color: '#3C4043' }}>
                        This is a reminder from <strong>{headerTitle}</strong> regarding{' '}
                        {formattedInvoiceNumber ? <strong>Invoice #{formattedInvoiceNumber}</strong> : 'your invoice'} for{' '}
                        <em>{safeServiceName}</em>.
                        {isOverdue
                          ? ` Our records indicate this balance was due on ${formattedDueDate} (${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'} ago) and remains outstanding.`
                          : ` This is a courtesy reminder that payment for this invoice is due on ${formattedDueDate}.`}
                      </p>
                    </td>
                  </tr>

                  {/* Band 2: Outstanding Balance & CTA (Deep Midnight #1E2235) */}
                  <tr>
                    <td style={{ padding: '32px 44px', backgroundColor: '#1E2235' }}>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse' }}>
                        <tbody>
                          <tr>
                            <td style={{ verticalAlign: 'middle', textAlign: 'left' }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: isOverdue ? '#FCA5A5' : '#6AE5A3', textTransform: 'uppercase', letterSpacing: '1.2px', marginBottom: 6 }}>
                                Outstanding Balance Due
                              </div>
                              <div style={{ fontSize: 34, lineHeight: '40px', fontWeight: 400, color: '#ffffff', letterSpacing: '-0.8px' }}>
                                {totalStr}
                              </div>
                              <div style={{ fontSize: 13, color: '#D8DEE9', marginTop: 6 }}>
                                Due Date: <strong style={{ color: '#ffffff' }}>{formattedDueDate}</strong>
                                {isOverdue ? ` (${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'} overdue)` : ''}
                              </div>
                            </td>
                            {paymentUrl ? (
                              <td style={{ verticalAlign: 'middle', textAlign: 'right' }}>
                                <a
                                  href={paymentUrl}
                                  style={{
                                    display: 'inline-block',
                                    backgroundColor: accentColor,
                                    color: '#ffffff',
                                    textDecoration: 'none',
                                    fontWeight: 600,
                                    fontSize: 14,
                                    padding: '13px 26px',
                                    borderRadius: 3,
                                    letterSpacing: '0.2px',
                                  }}
                                >
                                  Pay Balance Online &rarr;
                                </a>
                              </td>
                            ) : null}
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Band 3: Overview Details (Soft Off-White #F9F9F9) */}
                  <tr>
                    <td style={{ padding: '24px 44px', backgroundColor: '#F9F9F9' }}>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse', fontSize: 14 }}>
                        <tbody>
                          <tr>
                            <td style={{ padding: '7px 12px 7px 0', color: '#676C74', width: '34%', borderBottom: '1px solid #EAECEF' }}>
                              Due Date
                            </td>
                            <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {formattedDueDate}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '7px 12px 7px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                              Status
                            </td>
                            <td style={{ padding: '7px 0', color: isOverdue ? '#dc2626' : '#d97706', fontWeight: 700, borderBottom: '1px solid #EAECEF' }}>
                              {isOverdue ? `${daysOverdue} days overdue` : 'Payment Pending'}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '7px 12px 7px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                              Service
                            </td>
                            <td style={{ padding: '7px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {safeServiceName}
                            </td>
                          </tr>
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

                  {/* Band 4: Line Item & Totals Breakdown (White) */}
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
                          <tr>
                            <td style={{ padding: '14px 8px 14px 0', textAlign: 'left', borderBottom: '1px solid #EAECEF', verticalAlign: 'top' }}>
                              <div style={{ fontSize: 14, fontWeight: 600, color: '#111111' }}>
                                {safeServiceName}
                              </div>
                              <div style={{ fontSize: 12, color: '#676C74', marginTop: 2 }}>
                                Pending invoice balance
                              </div>
                            </td>
                            <td style={{ padding: '14px 8px', textAlign: 'center', fontSize: 14, color: '#3C4043', borderBottom: '1px solid #EAECEF', verticalAlign: 'top' }}>
                              1
                            </td>
                            <td style={{ padding: '14px 8px', textAlign: 'right', fontSize: 14, color: '#3C4043', borderBottom: '1px solid #EAECEF', verticalAlign: 'top' }}>
                              {baseStr}
                            </td>
                            <td style={{ padding: '14px 0 14px 8px', textAlign: 'right', fontSize: 14, fontWeight: 600, color: '#111111', borderBottom: '1px solid #EAECEF', verticalAlign: 'top' }}>
                              {baseStr}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse', marginTop: 18 }}>
                        <tbody>
                          <tr>
                            <td style={{ width: '48%' }} />
                            <td style={{ padding: '5px 0', fontSize: 13, color: '#676C74', textAlign: 'right', paddingRight: 16 }}>
                              Subtotal
                            </td>
                            <td style={{ padding: '5px 0', fontSize: 14, fontWeight: 600, color: '#111111', textAlign: 'right', width: 110 }}>
                              {baseStr}
                            </td>
                          </tr>
                          {taxAmount > 0 ? (
                            <tr>
                              <td />
                              <td style={{ padding: '5px 0', fontSize: 13, color: '#676C74', textAlign: 'right', paddingRight: 16 }}>
                                Sales Tax ({safeTaxRatePercent.toFixed(2)}%)
                              </td>
                              <td style={{ padding: '5px 0', fontSize: 14, fontWeight: 600, color: '#111111', textAlign: 'right' }}>
                                {taxStr}
                              </td>
                            </tr>
                          ) : null}
                          <tr>
                            <td />
                            <td style={{ padding: '10px 16px 0 0', fontSize: 13, fontWeight: 700, color: accentColor, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.6px', borderTop: '1px solid #EAECEF' }}>
                              Total Due
                            </td>
                            <td style={{ padding: '10px 0 0 0', fontSize: 16, fontWeight: 700, color: accentColor, textAlign: 'right', borderTop: '1px solid #EAECEF' }}>
                              {totalStr}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Optional Band 5: Payment Instructions (#F9F9F9) */}
                  {hasNotes ? (
                    <tr>
                      <td style={{ padding: '28px 44px', backgroundColor: '#F9F9F9' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 8 }}>
                          Payment Instructions
                        </div>
                        <div style={{ fontSize: 14, color: '#3C4043', lineHeight: '22px', whiteSpace: 'pre-wrap' }}>
                          {notes!.trim()}
                        </div>
                      </td>
                    </tr>
                  ) : null}

                  {/* Band 6: Action & Closing Note (White) */}
                  <tr>
                    <td style={{ padding: '28px 44px 36px 44px', backgroundColor: '#ffffff', borderTop: hasNotes ? 'none' : '1px solid #EAECEF' }}>
                      <p style={{ margin: '0 0 12px 0', fontSize: 14, lineHeight: '22px', color: '#3C4043' }}>
                        If you have already submitted your payment, please disregard this message. If you have any questions or need payment options, reply directly to this email.
                      </p>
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
