import * as React from 'react';
import { formatCurrency, normalizeCurrencyCode, SupportedCurrencyCode } from '@/lib/currency';
import { formatDocumentNumber, normalizeDocumentEmailHeaderColor } from '@/lib/documentBranding';

export type LineItem = {
  name: string;
  price: number;
  quantity?: number;
  subtitle?: string;
};

type InvoiceEmailProps = {
  customerName: string;
  serviceName: string;
  dueDate: string;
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
  lineItems?: LineItem[];
  notes?: string | null;
  invoiceDate?: string | null;
  photos?: string[];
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

export default function InvoiceEmail({
  customerName,
  serviceName,
  dueDate,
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
  lineItems: explicitLineItems,
  notes = '',
  invoiceDate,
  photos = [],
}: InvoiceEmailProps) {
  const normalizedCurrency: SupportedCurrencyCode = normalizeCurrencyCode(currencyCode);
  const safeTaxRatePercent = Number.isFinite(taxRatePercent) ? Number(taxRatePercent) : 8.25;
  const headerTitle = organizationName?.trim() || 'Prado Systems';
  const safeCustomerName = customerName?.trim() || 'Customer';
  const safeServiceName = serviceName?.trim() || 'General Service';
  const formattedDueDate = formatDate(dueDate) || dueDate?.trim() || 'Upon Receipt';
  const formattedInvoiceDate = formatDate(invoiceDate) || formatDate(new Date().toISOString());
  const footerYear = new Date().getFullYear();
  const normalizedHeaderColor = normalizeDocumentEmailHeaderColor(headerColor);
  const formattedInvoiceNumber = formatDocumentNumber('invoice', invoiceNumber);

  const activeLineItems: LineItem[] =
    explicitLineItems && explicitLineItems.length > 0
      ? explicitLineItems
      : [
          {
            name: safeServiceName,
            price: Number(baseAmount || 0),
            quantity: 1,
            subtitle: 'Completed service item',
          },
        ];

  const subtotal = activeLineItems.reduce(
    (sum, item) => sum + item.price * (item.quantity || 1),
    0
  );
  const finalSubtotal = subtotal > 0 ? subtotal : Number(baseAmount || 0);
  const computedTotal =
    Number(totalAmount || 0) > 0
      ? Number(totalAmount || 0)
      : finalSubtotal + Number(taxAmount || 0);
  const subtotalStr = formatCurrency(finalSubtotal, normalizedCurrency);
  const taxStr = formatCurrency(taxAmount, normalizedCurrency);
  const totalStr = formatCurrency(computedTotal, normalizedCurrency);
  const hasNotes = Boolean(notes && notes.trim());
  const hasPhotos = Boolean(photos && photos.length > 0);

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
                                INVOICE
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
                        Your invoice is ready.
                      </h1>
                      <div style={{ width: 24, height: 2, backgroundColor: normalizedHeaderColor, marginBottom: 20 }} />
                      <p style={{ margin: '0 0 8px 0', fontSize: 15, lineHeight: '24px', color: '#111111', fontWeight: 600 }}>
                        Hello {safeCustomerName},
                      </p>
                      <p style={{ margin: 0, fontSize: 15, lineHeight: '24px', color: '#3C4043' }}>
                        Thank you for your business. Please find your detailed invoice below for the services rendered.
                      </p>
                    </td>
                  </tr>

                  {/* Band 2: Invoice Dates Overview (Soft Off-White #F9F9F9 — strictly Invoice Date & Due Date) */}
                  <tr>
                    <td style={{ padding: '24px 44px', backgroundColor: '#F9F9F9' }}>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse' }}>
                        <tbody>
                          <tr>
                            <td style={{ width: '50%', paddingRight: 16, verticalAlign: 'top' }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 4 }}>
                                Invoice Date
                              </div>
                              <div style={{ fontSize: 15, fontWeight: 600, color: '#111111' }}>
                                {formattedInvoiceDate}
                              </div>
                            </td>
                            <td style={{ width: '50%', paddingLeft: 16, verticalAlign: 'top', borderLeft: '1px solid #E2E5E9' }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 4 }}>
                                Due Date
                              </div>
                              <div style={{ fontSize: 15, fontWeight: 600, color: '#111111' }}>
                                {formattedDueDate}
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Band 3: Line Items & Subtotals (White) */}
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
                                    {item.subtitle || 'Service item'}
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

                      {/* Subtotals */}
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse', marginTop: 18 }}>
                        <tbody>
                          <tr>
                            <td style={{ width: '48%' }} />
                            <td style={{ padding: '5px 0', fontSize: 13, color: '#676C74', textAlign: 'right', paddingRight: 16 }}>
                              Subtotal
                            </td>
                            <td style={{ padding: '5px 0', fontSize: 14, fontWeight: 600, color: '#111111', textAlign: 'right', width: 110 }}>
                              {subtotalStr}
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
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Band 4: Total Due & Payment CTA (Deep Midnight #1E2235) */}
                  <tr>
                    <td style={{ padding: '32px 44px', backgroundColor: '#1E2235' }}>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse' }}>
                        <tbody>
                          <tr>
                            <td style={{ verticalAlign: 'middle', textAlign: 'left' }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#6AE5A3', textTransform: 'uppercase', letterSpacing: '1.2px', marginBottom: 6 }}>
                                Total Due
                              </div>
                              <div style={{ fontSize: 32, lineHeight: '38px', fontWeight: 400, color: '#ffffff', letterSpacing: '-0.8px' }}>
                                {totalStr}
                              </div>
                            </td>
                            {paymentUrl ? (
                              <td style={{ verticalAlign: 'middle', textAlign: 'right' }}>
                                <a
                                  href={paymentUrl}
                                  style={{
                                    display: 'inline-block',
                                    backgroundColor: normalizedHeaderColor,
                                    color: '#ffffff',
                                    textDecoration: 'none',
                                    fontWeight: 600,
                                    fontSize: 14,
                                    padding: '13px 28px',
                                    borderRadius: 3,
                                    letterSpacing: '0.2px',
                                  }}
                                >
                                  Pay Invoice Online &rarr;
                                </a>
                              </td>
                            ) : null}
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Optional Band 5: Notes & Finished Work Photos (#F9F9F9) */}
                  {hasNotes || hasPhotos ? (
                    <tr>
                      <td style={{ padding: '32px 44px', backgroundColor: '#F9F9F9' }}>
                        {hasNotes ? (
                          <div style={{ marginBottom: hasPhotos ? 28 : 0 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 8 }}>
                              Notes / Payment Terms
                            </div>
                            <div style={{ fontSize: 14, color: '#3C4043', lineHeight: '22px', whiteSpace: 'pre-wrap' }}>
                              {notes!.trim()}
                            </div>
                          </div>
                        ) : null}

                        {hasPhotos ? (
                          <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 12 }}>
                              Finished Work Photos ({photos.length})
                            </div>
                            <table role="presentation" border={0} cellPadding={0} cellSpacing={0} width="100%">
                              <tbody>
                                <tr>
                                  <td>
                                    <div style={{ display: 'grid', gridTemplateColumns: photos.length === 1 ? '1fr' : 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                                      {photos.map((url, idx) => (
                                        <a
                                          key={idx}
                                          href={url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          style={{ display: 'block', borderRadius: 3, overflow: 'hidden', border: '1px solid #E2E5E9', textDecoration: 'none' }}
                                        >
                                          <img
                                            src={url}
                                            alt={`Finished work photo ${idx + 1}`}
                                            style={{ width: '100%', height: 160, objectFit: 'cover', display: 'block' }}
                                          />
                                        </a>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                            <p style={{ margin: '10px 0 0 0', fontSize: 12, color: '#676C74' }}>
                              Click any photo to view full resolution. Photos are also attached to this invoice.
                            </p>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ) : null}

                  {/* Band 6: Closing Note (White) */}
                  <tr>
                    <td style={{ padding: '28px 44px 36px 44px', backgroundColor: '#ffffff' }}>
                      <p style={{ margin: '0 0 12px 0', fontSize: 14, lineHeight: '22px', color: '#3C4043' }}>
                        Please review and submit your payment at your earliest convenience. If you have any questions regarding this invoice, reply directly to this email.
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
