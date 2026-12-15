import * as React from 'react';
import { normalizeDocumentEmailHeaderColor } from '@/lib/documentBranding';

type WelcomeCustomerEmailProps = {
  customerName: string;
  organizationName?: string;
  organizationSlogan?: string;
  organizationLogoUrl?: string;
  headerColor?: string;
  companyName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
};

const FONT_STACK = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

export default function WelcomeCustomerEmail({
  customerName,
  organizationName = 'Prado Systems',
  organizationSlogan = '',
  organizationLogoUrl = '',
  headerColor = '#009966',
  companyName,
  contactEmail,
  contactPhone,
}: WelcomeCustomerEmailProps) {
  const normalizedHeaderColor = normalizeDocumentEmailHeaderColor(headerColor);
  const headerTitle = organizationName?.trim() || 'Prado Systems';
  const safeCustomerName = customerName?.trim() || 'Valued Customer';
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
                    <td style={{ padding: '32px 44px 40px 44px', backgroundColor: '#ffffff' }}>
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
                                WELCOME
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <h1 style={{ margin: '32px 0 14px 0', fontSize: 30, lineHeight: '38px', fontWeight: 400, color: '#111111', letterSpacing: '-0.7px' }}>
                        Welcome to {headerTitle}.
                      </h1>
                      <div style={{ width: 24, height: 2, backgroundColor: normalizedHeaderColor, marginBottom: 20 }} />
                      <p style={{ margin: '0 0 10px 0', fontSize: 15, lineHeight: '24px', color: '#111111', fontWeight: 600 }}>
                        Hello {safeCustomerName},
                      </p>
                      <p style={{ margin: companyName ? '0 0 14px 0' : 0, fontSize: 15, lineHeight: '25px', color: '#3C4043' }}>
                        We are glad to have you on board with <strong>{headerTitle}</strong>. We are committed to delivering reliable service and a smooth experience from your first job onward.
                      </p>
                      {companyName ? (
                        <p style={{ margin: 0, fontSize: 15, lineHeight: '25px', color: '#3C4043' }}>
                          We look forward to serving <strong>{companyName}</strong> and supporting all of your service needs.
                        </p>
                      ) : null}
                    </td>
                  </tr>

                  {/* Band 2: Getting in Touch (Deep Midnight #1E2235) */}
                  <tr>
                    <td style={{ padding: '36px 44px', backgroundColor: '#1E2235' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#6AE5A3', textTransform: 'uppercase', letterSpacing: '1.2px', marginBottom: 10 }}>
                        Getting in Touch
                      </div>
                      <p style={{ margin: contactPhone || contactEmail ? '0 0 20px 0' : 0, fontSize: 15, lineHeight: '24px', color: '#D8DEE9' }}>
                        If you have any questions, need to request a quote, or want to schedule a job, reply directly to this email anytime.
                      </p>

                      {contactPhone || contactEmail ? (
                        <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse', borderTop: '1px solid #2F354D' }}>
                          <tbody>
                            {contactPhone ? (
                              <tr>
                                <td style={{ padding: '12px 12px 12px 0', fontSize: 13, color: '#9BA3B4', width: '24%', borderBottom: contactEmail ? '1px solid #2F354D' : 'none' }}>
                                  Phone
                                </td>
                                <td style={{ padding: '12px 0', fontSize: 14, fontWeight: 600, color: '#ffffff', borderBottom: contactEmail ? '1px solid #2F354D' : 'none' }}>
                                  {contactPhone}
                                </td>
                              </tr>
                            ) : null}
                            {contactEmail ? (
                              <tr>
                                <td style={{ padding: '12px 12px 0 0', fontSize: 13, color: '#9BA3B4', width: '24%' }}>
                                  Email
                                </td>
                                <td style={{ padding: '12px 0 0 0', fontSize: 14, fontWeight: 600, color: '#ffffff' }}>
                                  <a href={`mailto:${contactEmail}`} style={{ color: '#6AE5A3', textDecoration: 'none' }}>
                                    {contactEmail}
                                  </a>
                                </td>
                              </tr>
                            ) : null}
                          </tbody>
                        </table>
                      ) : null}
                    </td>
                  </tr>

                  {/* Band 3: Sign-Off (White) */}
                  <tr>
                    <td style={{ padding: '32px 44px 36px 44px', backgroundColor: '#ffffff' }}>
                      <p style={{ margin: '0 0 16px 0', fontSize: 15, color: '#111111' }}>
                        Thank you for choosing <strong>{headerTitle}</strong>.
                      </p>
                      <p style={{ margin: 0, fontSize: 14, lineHeight: '22px', color: '#676C74' }}>
                        Warm regards,<br />
                        <strong style={{ color: '#111111' }}>The {headerTitle} Team</strong>
                      </p>
                    </td>
                  </tr>

                  {/* Band 4: Editorial Footer (#F9F9F9) */}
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
