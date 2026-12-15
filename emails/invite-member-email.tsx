import * as React from 'react';

type InviteMemberEmailProps = {
  inviteeEmail: string;
  inviterName: string;
  organizationName?: string;
  organizationSlogan?: string;
  organizationLogoUrl?: string;
  role: string;
  inviteLink?: string;
};

const FONT_STACK = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

const roleLabels: Record<string, { label: string; description: string }> = {
  owner: {
    label: 'Admin / Owner',
    description: 'Full access. Manages billing, team, and all settings.',
  },
  manager: {
    label: 'Manager',
    description: 'Can manage team members, settings, and view all data.',
  },
  supervisor: {
    label: 'Supervisor',
    description: 'Can create and edit jobs, quotes, and customer data.',
  },
  dispatcher: {
    label: 'Dispatcher',
    description: 'Can schedule jobs, assign resources, and view related data.',
  },
  billing: {
    label: 'Billing',
    description: 'Can view data and manage invoices and financial records.',
  },
  subcontractor: {
    label: 'Subcontractor',
    description: 'External contractor. Can view and update assigned jobs only.',
  },
  driver: {
    label: 'Driver',
    description: 'Vehicle driver. Can manage shift clock-in, broadcast GPS telematics, and complete route stops.',
  },
  member: {
    label: 'Team Member',
    description: 'Access to assigned modules and features.',
  },
};

export default function InviteMemberEmail({
  inviteeEmail,
  inviterName,
  organizationName = 'Prado Systems',
  organizationSlogan = 'Field Service Management',
  organizationLogoUrl = '',
  role = 'supervisor',
  inviteLink = '#',
}: InviteMemberEmailProps) {
  const headerTitle = organizationName?.trim() || 'Prado Systems';
  const roleInfo = roleLabels[role] || roleLabels.supervisor;
  const ctaText = 'Set Password & Accept Invitation';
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
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#0a9d73', textTransform: 'uppercase', letterSpacing: '1.2px' }}>
                                TEAM INVITATION
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <h1 style={{ margin: '32px 0 14px 0', fontSize: 30, lineHeight: '38px', fontWeight: 400, color: '#111111', letterSpacing: '-0.7px' }}>
                        You&apos;re invited to join {headerTitle}.
                      </h1>
                      <div style={{ width: 24, height: 2, backgroundColor: '#0a9d73', marginBottom: 20 }} />
                      <p style={{ margin: 0, fontSize: 15, lineHeight: '24px', color: '#3C4043' }}>
                        <strong>{inviterName}</strong> has invited <strong>{inviteeEmail}</strong> to collaborate on <strong>{headerTitle}</strong>. Accept below to set your password and access your workspace.
                      </p>
                    </td>
                  </tr>

                  {/* Band 2: Invitation & Role Details (Soft Off-White #F9F9F9) */}
                  <tr>
                    <td style={{ padding: '28px 44px', backgroundColor: '#F9F9F9' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#676C74', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 14 }}>
                        Assigned Role &amp; Access
                      </div>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse', fontSize: 14 }}>
                        <tbody>
                          <tr>
                            <td style={{ padding: '8px 12px 8px 0', color: '#676C74', width: '30%', borderBottom: '1px solid #EAECEF' }}>
                              Invited Email
                            </td>
                            <td style={{ padding: '8px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {inviteeEmail}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '8px 12px 8px 0', color: '#676C74', borderBottom: '1px solid #EAECEF' }}>
                              Invited By
                            </td>
                            <td style={{ padding: '8px 0', color: '#111111', fontWeight: 600, borderBottom: '1px solid #EAECEF' }}>
                              {inviterName}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '10px 12px 0 0', color: '#676C74', verticalAlign: 'top' }}>
                              Your Role
                            </td>
                            <td style={{ padding: '10px 0 0 0', verticalAlign: 'top' }}>
                              <div style={{ fontSize: 15, fontWeight: 700, color: '#0a9d73' }}>
                                {roleInfo.label}
                              </div>
                              <div style={{ fontSize: 13, color: '#3C4043', lineHeight: '20px', marginTop: 4 }}>
                                {roleInfo.description}
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* Band 3: Next Steps & Primary CTA (Deep Midnight #1E2235) */}
                  <tr>
                    <td style={{ padding: '40px 44px', backgroundColor: '#1E2235' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#6AE5A3', textTransform: 'uppercase', letterSpacing: '1.2px', marginBottom: 14 }}>
                        Getting Started
                      </div>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ borderCollapse: 'collapse' }}>
                        <tbody>
                          <tr>
                            <td style={{ padding: '10px 0', borderBottom: '1px solid #2F354D' }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: '#6AE5A3', marginRight: 12 }}>01</span>
                              <span style={{ fontSize: 14, color: '#ffffff' }}>Open the invitation link below</span>
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '10px 0', borderBottom: '1px solid #2F354D' }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: '#6AE5A3', marginRight: 12 }}>02</span>
                              <span style={{ fontSize: 14, color: '#ffffff' }}>Set your password to verify your invitation</span>
                            </td>
                          </tr>
                          <tr>
                            <td style={{ padding: '10px 0 28px 0' }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: '#6AE5A3', marginRight: 12 }}>03</span>
                              <span style={{ fontSize: 14, color: '#ffffff' }}>Sign in for immediate access to {headerTitle}</span>
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <a
                        href={inviteLink}
                        style={{
                          display: 'inline-block',
                          padding: '13px 32px',
                          backgroundColor: '#0a9d73',
                          color: '#ffffff',
                          textDecoration: 'none',
                          borderRadius: 3,
                          fontSize: 15,
                          fontWeight: 600,
                          letterSpacing: '0.2px',
                        }}
                      >
                        {ctaText} &rarr;
                      </a>
                    </td>
                  </tr>

                  {/* Band 4: Questions Note (White) */}
                  <tr>
                    <td style={{ padding: '28px 44px 36px 44px', backgroundColor: '#ffffff' }}>
                      <p style={{ margin: 0, fontSize: 14, lineHeight: '22px', color: '#3C4043' }}>
                        <strong style={{ color: '#111111' }}>Questions?</strong> Contact your team administrator or reply directly to this email.
                      </p>
                    </td>
                  </tr>

                  {/* Band 5: Editorial Footer (#F9F9F9) */}
                  <tr>
                    <td style={{ padding: '24px 44px 32px 44px', backgroundColor: '#F9F9F9', borderTop: '1px solid #BCC0C3', textAlign: 'left', fontSize: 12, color: '#676C74' }}>
                      This is an official team invitation from {headerTitle}. &copy; {footerYear} {headerTitle}.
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
