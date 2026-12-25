import * as React from 'react';

export type DispatchDriverPortalUpdateEmailProps = {
  recipientName?: string;
  organizationName?: string;
  dispatchUrl?: string;
  driverPortalUrl?: string;
  dashboardUrl?: string;
  websiteUrl?: string;
  blogUrl?: string;
  supportUrl?: string;
};

export default function DispatchDriverPortalUpdateEmail({
  recipientName = 'Team',
  organizationName,
  dispatchUrl = 'https://pradojob.com/en/dashboard/routing',
  driverPortalUrl = 'https://pradojob.com/en/dashboard/driver-shift',
  dashboardUrl = 'https://pradojob.com/en/dashboard',
  websiteUrl = 'https://pradojob.com/en',
  blogUrl = 'https://pradojob.com/en/blog',
  supportUrl = 'https://pradojob.com/en/support',
}: DispatchDriverPortalUpdateEmailProps) {
  const safeName = recipientName?.trim() || 'Team';
  const safeOrg = organizationName?.trim() || '';
  const footerYear = new Date().getFullYear();

  const fontStack = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

  const quickHighlights = [
    {
      title: 'Assign Driver or Vehicle',
      body: 'Assign a Job to a Driver, a Vehicle, or both — it moves straight into Assigned Jobs.',
    },
    {
      title: 'Smart Vehicle Locking',
      body: 'Claimed Vehicles show as In Use to other drivers and release automatically on End Shift.',
    },
    {
      title: 'Field Job Completion',
      body: 'Drivers start, navigate, call Customers, and complete Jobs with photos from one table.',
    },
  ];

  const detailedSteps = [
    {
      num: '01',
      title: 'Flexible Dispatching with Grid & List Views',
      body: 'In Dispatch Routing, assign any Job to a Driver, a Vehicle, or both. As soon as either is assigned, the Job moves automatically from Unassigned Jobs to Assigned Jobs. Switch effortlessly between card Grid view and compact Table (List) view on both tabs.',
    },
    {
      num: '02',
      title: 'Driver-First Shift Portal & Pre-Assigned Vehicle Jobs',
      body: 'The rebuilt Driver Shift Portal is focused strictly on each driver. Drivers see the Jobs assigned directly to them — plus any open Jobs a dispatcher pre-assigned to the Vehicle they select — keeping completed jobs from earlier shifts out of the way.',
    },
    {
      num: '03',
      title: 'Vehicle Reservations, Auto-Start Shift & Auto-Release',
      body: 'Drivers select an available Vehicle right next to Start Shift before clocking in. Once reserved by a dispatcher or driver, that Vehicle becomes unavailable to other drivers. Starting a Job automatically starts the shift and live GPS broadcast, and clicking End Shift releases the Vehicle for the next driver.',
    },
    {
      num: '04',
      title: 'One-Tap Icon Actions & Full Complete Job Modal',
      body: 'Each row shows a single primary icon to Start or Complete the Job, with Google Maps Navigation and Call Customer inside the three-dot menu. Completing a Job opens the full Complete Job modal — capturing photos, technician notes, Customer emails, recurring Jobs, and Invoices in sync with Job Scheduling.',
    },
  ];

  return (
    <div style={{ margin: 0, padding: 0, backgroundColor: '#ffffff', fontFamily: fontStack, color: '#111111' }}>
      <table
        role="presentation"
        cellPadding={0}
        cellSpacing={0}
        border={0}
        width="100%"
        style={{ backgroundColor: '#ffffff', width: '100%', borderCollapse: 'collapse' }}
      >
        <tbody>
          <tr>
            <td align="center" valign="top" style={{ padding: 0 }}>
              <table
                role="presentation"
                cellPadding={0}
                cellSpacing={0}
                border={0}
                width="100%"
                style={{ maxWidth: 680, width: '100%', borderCollapse: 'collapse', backgroundColor: '#ffffff' }}
              >
                <tbody>
                  {/* BAND 1: Editorial White Hero */}
                  <tr>
                    <td style={{ padding: '36px 44px 48px 44px', backgroundColor: '#ffffff' }}>
                      {/* Brand Header */}
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%">
                        <tbody>
                          <tr>
                            <td align="left" valign="middle" style={{ paddingBottom: 38 }}>
                              <span
                                style={{
                                  display: 'inline-block',
                                  width: 10,
                                  height: 10,
                                  backgroundColor: '#0a9d73',
                                  borderRadius: 2,
                                  marginRight: 10,
                                  verticalAlign: 'middle',
                                }}
                              />
                              <span
                                style={{
                                  fontFamily: fontStack,
                                  fontSize: 19,
                                  fontWeight: 700,
                                  letterSpacing: '-0.5px',
                                  color: '#111111',
                                  verticalAlign: 'middle',
                                }}
                              >
                                Prado
                              </span>
                              <span
                                style={{
                                  fontFamily: fontStack,
                                  fontSize: 10,
                                  fontWeight: 500,
                                  letterSpacing: '0.12em',
                                  textTransform: 'uppercase',
                                  color: '#676C74',
                                  marginLeft: 10,
                                  verticalAlign: 'middle',
                                }}
                              >
                                Field Service Management
                              </span>
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      {/* Display Headline */}
                      <h1
                        style={{
                          margin: 0,
                          fontFamily: fontStack,
                          fontSize: 32,
                          fontWeight: 400,
                          lineHeight: '38px',
                          letterSpacing: '-0.8px',
                          color: '#111111',
                        }}
                      >
                        New Dispatch &amp; Driver Shift Portal
                      </h1>

                      {/* Minimal Accent Divider */}
                      <div
                        style={{
                          width: 24,
                          height: 2,
                          backgroundColor: '#0a9d73',
                          marginTop: 14,
                          marginBottom: 14,
                        }}
                      />

                      <p
                        style={{
                          margin: '0 0 26px 0',
                          fontFamily: fontStack,
                          fontSize: 18,
                          fontWeight: 400,
                          lineHeight: '27px',
                          letterSpacing: '-0.3px',
                          color: '#111111',
                        }}
                      >
                        Faster dispatching, smart vehicle locking, and a cleaner driver workflow.
                      </p>

                      <p
                        style={{
                          margin: '0 0 24px 0',
                          fontFamily: fontStack,
                          fontSize: 14,
                          fontWeight: 400,
                          lineHeight: '22px',
                          color: '#334155',
                          maxWidth: 540,
                        }}
                      >
                        Hello {safeName}, we just released a major upgrade to Dispatch Routing and the Driver Shift
                        Portal
                        {safeOrg ? (
                          <>
                            {' '}
                            to help <strong style={{ color: '#111111', fontWeight: 600 }}>{safeOrg}</strong>
                          </>
                        ) : (
                          ' to help your team'
                        )}{' '}
                        assign Jobs faster, prevent double-booked Vehicles, and keep office and field crews synced in
                        real time.
                      </p>

                      {/* Inline Text CTA */}
                      <a
                        href={dispatchUrl}
                        style={{
                          display: 'inline-block',
                          fontFamily: fontStack,
                          fontSize: 16,
                          fontWeight: 500,
                          lineHeight: '24px',
                          letterSpacing: '-0.2px',
                          color: '#0a9d73',
                          textDecoration: 'none',
                        }}
                      >
                        Open Dispatch Routing &nbsp;&rarr;
                      </a>
                    </td>
                  </tr>

                  {/* BAND 2: 3-Column Clean Highlights (#F9F9F9) */}
                  <tr>
                    <td style={{ padding: '44px 44px 46px 44px', backgroundColor: '#F9F9F9' }}>
                      <h2
                        style={{
                          margin: '0 0 28px 0',
                          fontFamily: fontStack,
                          fontSize: 24,
                          fontWeight: 400,
                          lineHeight: '32px',
                          letterSpacing: '-0.6px',
                          color: '#050F1E',
                        }}
                      >
                        What&rsquo;s new at a glance
                      </h2>

                      <table
                        role="presentation"
                        cellPadding={0}
                        cellSpacing={0}
                        border={0}
                        width="100%"
                        style={{ width: '100%', borderCollapse: 'collapse' }}
                      >
                        <tbody>
                          <tr>
                            {quickHighlights.map((item, idx) => (
                              <td
                                key={item.title}
                                valign="top"
                                width="33.33%"
                                style={{
                                  paddingRight: idx < 2 ? 20 : 0,
                                  verticalAlign: 'top',
                                }}
                              >
                                <div
                                  style={{
                                    width: 24,
                                    height: 3,
                                    backgroundColor: '#0a9d73',
                                    marginBottom: 14,
                                  }}
                                />
                                <div
                                  style={{
                                    fontFamily: fontStack,
                                    fontSize: 15,
                                    fontWeight: 600,
                                    lineHeight: '22px',
                                    color: '#050F1E',
                                    marginBottom: 8,
                                  }}
                                >
                                  {item.title}
                                </div>
                                <div
                                  style={{
                                    fontFamily: fontStack,
                                    fontSize: 13.5,
                                    fontWeight: 400,
                                    lineHeight: '21px',
                                    color: '#5D6E83',
                                  }}
                                >
                                  {item.body}
                                </div>
                              </td>
                            ))}
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>

                  {/* BAND 3: Deep Midnight Numbered Walkthrough (#1E2235) */}
                  <tr>
                    <td style={{ padding: '52px 44px 52px 44px', backgroundColor: '#1E2235' }}>
                      <h2
                        style={{
                          margin: '0 0 38px 0',
                          fontFamily: fontStack,
                          fontSize: 28,
                          fontWeight: 400,
                          lineHeight: '36px',
                          letterSpacing: '-0.7px',
                          textAlign: 'center',
                          color: '#FFFFFF',
                        }}
                      >
                        How the new workflow works
                      </h2>

                      <table
                        role="presentation"
                        cellPadding={0}
                        cellSpacing={0}
                        border={0}
                        width="100%"
                        style={{ width: '100%', borderCollapse: 'collapse' }}
                      >
                        <tbody>
                          {detailedSteps.map((step, idx) => (
                            <tr key={step.num}>
                              <td
                                valign="top"
                                style={{
                                  paddingTop: idx === 0 ? 0 : 28,
                                  paddingBottom: idx === detailedSteps.length - 1 ? 0 : 28,
                                  borderBottom:
                                    idx === detailedSteps.length - 1 ? 'none' : '1px solid #2F354D',
                                }}
                              >
                                <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%">
                                  <tbody>
                                    <tr>
                                      <td
                                        valign="top"
                                        width={76}
                                        style={{
                                          fontFamily: fontStack,
                                          fontSize: 38,
                                          fontWeight: 400,
                                          lineHeight: '42px',
                                          letterSpacing: '-1px',
                                          color: '#6AE5A3',
                                          paddingRight: 16,
                                          verticalAlign: 'top',
                                        }}
                                      >
                                        {step.num}
                                      </td>
                                      <td valign="top" style={{ verticalAlign: 'top' }}>
                                        <div
                                          style={{
                                            fontFamily: fontStack,
                                            fontSize: 19,
                                            fontWeight: 400,
                                            lineHeight: '26px',
                                            letterSpacing: '-0.4px',
                                            color: '#FFFFFF',
                                            marginBottom: 8,
                                          }}
                                        >
                                          {step.title}
                                        </div>
                                        <div
                                          style={{
                                            fontFamily: fontStack,
                                            fontSize: 14,
                                            fontWeight: 400,
                                            lineHeight: '22px',
                                            color: '#D8DEE9',
                                          }}
                                        >
                                          {step.body}
                                        </div>
                                      </td>
                                    </tr>
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      {/* Primary Crisp Rectangular CTA */}
                      <div style={{ textAlign: 'center', paddingTop: 42 }}>
                        <a
                          href={dispatchUrl}
                          style={{
                            display: 'inline-block',
                            backgroundColor: '#0a9d73',
                            color: '#FFFFFF',
                            fontFamily: fontStack,
                            fontSize: 15,
                            fontWeight: 600,
                            lineHeight: '22px',
                            padding: '13px 32px',
                            borderRadius: 3,
                            textDecoration: 'none',
                            letterSpacing: '-0.2px',
                          }}
                        >
                          Try Dispatch &amp; Driver Portal
                        </a>
                      </div>
                    </td>
                  </tr>

                  {/* BAND 4: Community & Social (#FFFFFF) */}
                  <tr>
                    <td style={{ padding: '42px 44px', backgroundColor: '#FFFFFF' }}>
                      <h2
                        style={{
                          margin: '0 0 10px 0',
                          fontFamily: fontStack,
                          fontSize: 22,
                          fontWeight: 400,
                          lineHeight: '30px',
                          letterSpacing: '-0.5px',
                          color: '#050F1E',
                        }}
                      >
                        Follow our updates
                      </h2>
                      <p
                        style={{
                          margin: 0,
                          fontFamily: fontStack,
                          fontSize: 14,
                          fontWeight: 400,
                          lineHeight: '22px',
                          color: '#5D6E83',
                        }}
                      >
                        Follow Prado for new features and field service tips on{' '}
                        <a
                          href="https://www.facebook.com/pradofieldservice/"
                          style={{ color: '#0a9d73', textDecoration: 'none', fontWeight: 500 }}
                        >
                          Facebook
                        </a>{' '}
                        and{' '}
                        <a
                          href="https://www.instagram.com/pradofieldservice/"
                          style={{ color: '#0a9d73', textDecoration: 'none', fontWeight: 500 }}
                        >
                          Instagram
                        </a>
                        .
                      </p>
                    </td>
                  </tr>

                  {/* BAND 5: Need Help (#1E2235) */}
                  <tr>
                    <td style={{ padding: '46px 44px', backgroundColor: '#1E2235', textAlign: 'center' }}>
                      <h2
                        style={{
                          margin: '0 0 10px 0',
                          fontFamily: fontStack,
                          fontSize: 26,
                          fontWeight: 400,
                          lineHeight: '34px',
                          letterSpacing: '-0.6px',
                          color: '#FFFFFF',
                        }}
                      >
                        Need help?
                      </h2>
                      <p
                        style={{
                          margin: '0 auto 24px auto',
                          maxWidth: 440,
                          fontFamily: fontStack,
                          fontSize: 14,
                          fontWeight: 400,
                          lineHeight: '22px',
                          color: '#D8DEE9',
                        }}
                      >
                        Visit our support center or reply directly to this email. Our team is always happy to help you
                        set up your drivers and routes.
                      </p>
                      <a
                        href={supportUrl}
                        style={{
                          display: 'inline-block',
                          fontFamily: fontStack,
                          fontSize: 15,
                          fontWeight: 500,
                          color: '#6AE5A3',
                          textDecoration: 'none',
                          marginRight: 28,
                        }}
                      >
                        Support Center &rarr;
                      </a>
                      <a
                        href={driverPortalUrl}
                        style={{
                          display: 'inline-block',
                          fontFamily: fontStack,
                          fontSize: 15,
                          fontWeight: 500,
                          color: '#FFFFFF',
                          textDecoration: 'none',
                        }}
                      >
                        Driver Shift Portal &rarr;
                      </a>
                    </td>
                  </tr>

                  {/* BAND 6: Editorial Footer (#F9F9F9) */}
                  <tr>
                    <td style={{ padding: '36px 44px 34px 44px', backgroundColor: '#F9F9F9' }}>
                      <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%">
                        <tbody>
                          <tr>
                            <td align="left" valign="top" style={{ paddingBottom: 24 }}>
                              <span
                                style={{
                                  fontFamily: fontStack,
                                  fontSize: 17,
                                  fontWeight: 700,
                                  letterSpacing: '-0.4px',
                                  color: '#111111',
                                }}
                              >
                                Prado
                              </span>
                            </td>
                            <td align="right" valign="top" style={{ paddingBottom: 24 }}>
                              <a
                                href={websiteUrl}
                                style={{
                                  fontFamily: fontStack,
                                  fontSize: 14,
                                  color: '#676C74',
                                  textDecoration: 'none',
                                  marginRight: 20,
                                }}
                              >
                                Website
                              </a>
                              <a
                                href={blogUrl}
                                style={{
                                  fontFamily: fontStack,
                                  fontSize: 14,
                                  color: '#676C74',
                                  textDecoration: 'none',
                                  marginRight: 20,
                                }}
                              >
                                Blog
                              </a>
                              <a
                                href={supportUrl}
                                style={{
                                  fontFamily: fontStack,
                                  fontSize: 14,
                                  color: '#676C74',
                                  textDecoration: 'none',
                                }}
                              >
                                Support
                              </a>
                            </td>
                          </tr>
                          <tr>
                            <td
                              colSpan={2}
                              style={{
                                fontFamily: fontStack,
                                fontSize: 12,
                                lineHeight: '18px',
                                color: '#676C74',
                                paddingBottom: 24,
                              }}
                            >
                              You received this email because you have an active Prado workspace. All of these updates
                              are already live in your account at no extra cost.
                            </td>
                          </tr>
                          <tr>
                            <td
                              colSpan={2}
                              style={{
                                borderTop: '1px solid #BCC0C3',
                                paddingTop: 22,
                              }}
                            >
                              <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%">
                                <tbody>
                                  <tr>
                                    <td
                                      align="left"
                                      valign="top"
                                      style={{
                                        fontFamily: fontStack,
                                        fontSize: 12,
                                        lineHeight: '18px',
                                        color: '#676C74',
                                      }}
                                    >
                                      &copy; {footerYear} Prado &bull; Field Service Management
                                      <br />
                                      12828 Willow Centre Dr Ste D, Houston, TX 77066
                                    </td>
                                    <td
                                      align="right"
                                      valign="bottom"
                                      style={{
                                        fontFamily: fontStack,
                                        fontSize: 12,
                                        color: '#676C74',
                                      }}
                                    >
                                      <a
                                        href="https://www.facebook.com/pradofieldservice/"
                                        style={{ color: '#676C74', textDecoration: 'none', marginRight: 16 }}
                                      >
                                        Facebook
                                      </a>
                                      <a
                                        href="https://www.instagram.com/pradofieldservice/"
                                        style={{ color: '#676C74', textDecoration: 'none' }}
                                      >
                                        Instagram
                                      </a>
                                    </td>
                                  </tr>
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        </tbody>
                      </table>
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
