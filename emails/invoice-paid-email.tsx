import * as React from 'react';
import { formatCurrency, normalizeCurrencyCode, SupportedCurrencyCode } from '@/lib/currency';
import { normalizeDocumentEmailHeaderColor } from '@/lib/documentBranding';

type InvoicePaidEmailProps = {
  customerName: string;
  invoiceId: string;
  paidDate: string;
  totalPaid: number;
  currencyCode?: string;
  organizationName?: string;
  organizationSlogan?: string;
  organizationLogoUrl?: string;
  headerColor?: string;
};

const FONT_STACK = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

export default function InvoicePaidEmail({
  customerName,
  invoiceId,
  paidDate,
  totalPaid,
  currencyCode = 'USD',
  organizationName = 'Prado Systems',
  organizationSlogan = '',
  organizationLogoUrl = '',
  headerColor = '#009966',
}: InvoicePaidEmailProps) {
  const normalizedCurrency: SupportedCurrencyCode = normalizeCurrencyCode(currencyCode);
  const accentColor = headerColor ? normalizeDocumentEmailHeaderColor(headerColor) : '#16a34a';
  const safeCustomerName = customerName?.trim() || 'Customer';
  const headerTitle = organizationName?.trim() || 'Prado Systems';
  const amountStr = formatCurrency(Number(totalPaid || 0), normalizedCurrency);
  const footerYear = new Date().getFullYear();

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
                                PAYMENT RECEIPT
                              </div>
                              {invoiceId ? (
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#5C626B', marginTop: 3 }}>
                                  #{invoiceId}
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <h1 style={{ margin: '32px 0 14px 0', fontSize: 30, lineHeight: '38px', fontWeight: 400, color: '#111111', letterSpacing: '-0.7px' }}>
                        Payment received.
                      </h1>
                      <div style={{ width: 24, height: 2, backgroundColor: accentColor, marginBottom: 20 }} />
                      <p style={{ margin: '0 0 8px 0', fontSize: 15, lineHeight: '24px', color: '#111111', fontWeight: 600 }}>
                        Hello {safeCustomerName},
                      </p>
                      <p style={{ margin: 0, fontSize: 15, lineHeight: '24px', color: '#3C4043' }}>
                        We have successfully received your payment. Thank you for your business. Below is your official payment confirmation and receipt.
                      </p>
                    </td>
                  </tr>

                  {/* Band 2: Total Paid Highlight (Deep Midnight #1E2235) */}
                  <tr>
                    <td style={{ padding: '32px 44px', backgroundColor: '#1E2235' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#6AE5A3', textTransform: 'uppercase', letterSpacing: '1.2px', marginBottom: 6 }}>
                        Total Amount Paid &middot; Settled
                      </div>
                      <div style={{ fontSize: 34, lineHeight: '40px', fontWeight: 400, color: '#ffffff', letterSpacing: '-0.8px' }}>
                        {amountStr}
                      </div>
                    </td>
                  </tr>

                  {/* Band 3: Receipt Details (Soft Off-White #F9F9F9) */}
                  <tr>
                    <td style={{ padding: '28px 44px', backgroundColor: '#F9F9F9' }}>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse', fontSize: 14 }}>
                        <tbody>
                          <tr>
                            <td style={{ padding: '8px 12px 8px 0', color: '#676C74', width: '34%', borderBottom: '1px solid #EAECEF' }}>
                              Payment Date
                            </td>
                            <td style={{ padding: '8px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {paidDate}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '8px 12px 8px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                              Invoice ID
                            </td>
                            <td style={{ padding: '8px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {invoiceId}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '8px 12px 8px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                              Status
                            </td>
                            <td style={{ padding: '8px 0', color: '#0a9d73', fontWeight: 700, borderBottom: '1px solid #EAECEF' }}>
                              &#10003; Paid &middot; Fully Settled
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '8px 12px 8px 0', color: '#676C74' }}>
                              Currency
                            </td>
                            <td style={{ padding: '8px 0', color: '#111111', fontWeight: 600 }}>
                              {normalizedCurrency}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Band 4: Confirmation Note (White) */}
                  <tr>
                    <td style={{ padding: '28px 44px 36px 44px', backgroundColor: '#ffffff' }}>
                      <p style={{ margin: '0 0 12px 0', fontSize: 14, lineHeight: '22px', color: '#3C4043' }}>
                        Your balance for this invoice is now settled. A copy of this receipt has been saved to your records.
                      </p>
                      <p style={{ margin: 0, fontSize: 14, color: '#111111' }}>
                        Thank you for choosing <strong>{headerTitle}</strong>.
                      </p>
                    </td>
                  </tr>

                  {/* Band 5: Editorial Footer (#F9F9F9) */}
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
