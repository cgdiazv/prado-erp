import * as React from 'react';
import { normalizeDocumentEmailHeaderColor } from '@/lib/documentBranding';

type JobScheduledEmailProps = {
  customerName: string;
  jobType: string;
  scheduledDate: string;
  address?: string | null;
  costAmount: number;
  truckName?: string | null;
  calendarUrl?: string | null;
  organizationName?: string;
  organizationSlogan?: string;
  organizationLogoUrl?: string;
  headerColor?: string;
};

const FONT_STACK = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

export default function JobScheduledEmail({
  customerName,
  jobType,
  scheduledDate,
  address,
  costAmount,
  truckName,
  calendarUrl,
  organizationName = 'Prado Systems',
  organizationSlogan = '',
  organizationLogoUrl = '',
  headerColor = '#009966',
}: JobScheduledEmailProps) {
  const normalizedHeaderColor = normalizeDocumentEmailHeaderColor(headerColor);
  const headerTitle = organizationName?.trim() || 'Prado Systems';
  const safeCustomerName = customerName?.trim() || 'Customer';
  const safeJobType = jobType?.trim() || 'General Service';
  const footerYear = new Date().getFullYear();
  const parsedDate = new Date(scheduledDate);
  const formattedDate = Number.isNaN(parsedDate.getTime())
    ? scheduledDate
    : parsedDate.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      });
  const formattedCost = `$${Number(costAmount || 0).toFixed(2)}`;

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
                                JOB SCHEDULED
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <h1 style={{ margin: '32px 0 14px 0', fontSize: 30, lineHeight: '38px', fontWeight: 400, color: '#111111', letterSpacing: '-0.7px' }}>
                        Your service is scheduled.
                      </h1>
                      <div style={{ width: 24, height: 2, backgroundColor: normalizedHeaderColor, marginBottom: 20 }} />
                      <p style={{ margin: '0 0 8px 0', fontSize: 15, lineHeight: '24px', color: '#111111', fontWeight: 600 }}>
                        Hello {safeCustomerName},
                      </p>
                      <p style={{ margin: 0, fontSize: 15, lineHeight: '24px', color: '#3C4043' }}>
                        Your upcoming job with <strong>{headerTitle}</strong> is confirmed on our schedule. Review the details below.
                      </p>
                    </td>
                  </tr>

                  {/* Band 2: Scheduled Date & Calendar CTA (Deep Midnight #1E2235) */}
                  <tr>
                    <td style={{ padding: '32px 44px', backgroundColor: '#1E2235' }}>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse' }}>
                        <tbody>
                          <tr>
                            <td style={{ verticalAlign: 'middle', textAlign: 'left' }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#6AE5A3', textTransform: 'uppercase', letterSpacing: '1.2px', marginBottom: 6 }}>
                                Scheduled Date
                              </div>
                              <div style={{ fontSize: 24, lineHeight: '32px', fontWeight: 400, color: '#ffffff', letterSpacing: '-0.5px' }}>
                                {formattedDate}
                              </div>
                              <div style={{ fontSize: 13, color: '#D8DEE9', marginTop: 6 }}>
                                Service Total: <strong style={{ color: '#ffffff' }}>{formattedCost}</strong>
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

                  {/* Band 3: Job Details Table (Soft Off-White #F9F9F9) */}
                  <tr>
                    <td style={{ padding: '28px 44px', backgroundColor: '#F9F9F9' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 14 }}>
                        Job Details
                      </div>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse', fontSize: 14 }}>
                        <tbody>
                          <tr>
                            <td style={{ padding: '8px 12px 8px 0', color: '#676C74', width: '34%', borderBottom: '1px solid #EAECEF' }}>
                              Scheduled For
                            </td>
                            <td style={{ padding: '8px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {safeCustomerName}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '8px 12px 8px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                              Service
                            </td>
                            <td style={{ padding: '8px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {safeJobType}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '8px 12px 8px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                              Scheduled Date
                            </td>
                            <td style={{ padding: '8px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {formattedDate}
                            </td>
                          </tr>
                          {address ? (
                            <tr>
                              <td style={{ padding: '8px 12px 8px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                                Job Site
                              </td>
                              <td style={{ padding: '8px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                                {address}
                              </td>
                            </tr>
                          ) : null}
                          {truckName ? (
                            <tr>
                              <td style={{ padding: '8px 12px 8px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                                Assigned Vehicle
                              </td>
                              <td style={{ padding: '8px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                                {truckName}
                              </td>
                            </tr>
                          ) : null}
                          <tr>
                            <td style={{ padding: '8px 12px 8px 0', color: '#676C74' }}>
                              Service Total
                            </td>
                            <td style={{ padding: '8px 0', color: '#111111', fontWeight: 700 }}>
                              {formattedCost}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Band 4: Closing Note (White) */}
                  <tr>
                    <td style={{ padding: '28px 44px 36px 44px', backgroundColor: '#ffffff' }}>
                      {calendarUrl ? (
                        <p style={{ margin: '0 0 12px 0', fontSize: 13, lineHeight: '20px', color: '#676C74' }}>
                          Use the Add to Calendar button above to save this appointment in Apple Calendar, Google Calendar, or Outlook.
                        </p>
                      ) : null}
                      <p style={{ margin: '0 0 12px 0', fontSize: 14, lineHeight: '22px', color: '#3C4043' }}>
                        If you have any questions or need to reschedule, reply directly to this email.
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
