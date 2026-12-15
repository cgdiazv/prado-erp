import * as React from 'react';

export type ProductUpdateDec2026EsProps = {
  recipientName?: string;
  organizationName?: string;
  dashboardUrl?: string;
  websiteUrl?: string;
  blogUrl?: string;
  supportUrl?: string;
};

export default function ProductUpdateDec2026Es({
  recipientName = 'Equipo',
  organizationName,
  dashboardUrl = 'https://pradojob.com/es/dashboard',
  websiteUrl = 'https://pradojob.com/es',
  blogUrl = 'https://pradojob.com/es/blog',
  supportUrl = 'https://pradojob.com/es/support',
}: ProductUpdateDec2026EsProps) {
  const safeName = recipientName?.trim() || 'Equipo';
  const safeOrg = organizationName?.trim() || '';
  const footerYear = new Date().getFullYear();

  const fontStack = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

  const quickHighlights = [
    {
      title: 'Facturas multiservicio',
      body: 'Agrega varios servicios, cantidades y precios en línea dentro de una misma Factura.',
    },
    {
      title: 'Fotos organizadas',
      body: 'Las fotos al completar Jobs o crear Facturas se guardan solas en la carpeta del Job.',
    },
    {
      title: 'Tablas más claras',
      body: 'Columnas independientes, ordenamiento completo y mejor lectura desde celular.',
    },
  ];

  const detailedUpdates = [
    {
      num: '01',
      title: 'Facturas con múltiples servicios y precios en línea',
      body: 'Ahora puedes agregar varios servicios en una misma Factura, editar cantidad y precio directamente junto a cada concepto y vincular la Factura a un Job. Tanto el correo al Cliente como el PDF muestran cada servicio por separado con un diseño más limpio.',
    },
    {
      num: '02',
      title: 'Sincronización automática de fotos por Job',
      body: 'Al subir fotos al marcar un Job como completado o al crear una Factura vinculada a un Job, las imágenes se sincronizan automáticamente en la pestaña Fotos de Jobs del Cliente dentro de la carpeta correspondiente.',
    },
    {
      num: '03',
      title: 'Tablas más organizadas en Cotizaciones, Facturas y Clientes',
      body: 'Separamos Sitio del Job y Términos de Pago en Cotizaciones, dividimos Tipo y Notas en Facturas, añadimos flechas de ordenamiento en todas las columnas del historial de Jobs y renovamos el estilo de todos los estados.',
    },
    {
      num: '04',
      title: 'Mejor experiencia móvil e identidad como Prado',
      body: 'Optimizamos el encabezado en celular y los botones clave en el perfil del Cliente, y unificamos toda la plataforma bajo nuestra identidad Prado — Field Service Management.',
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
                        Novedades en Prado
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
                        Más claridad y velocidad para tu operación diaria.
                      </p>

                      <p
                        style={{
                          margin: '0 0 24px 0',
                          fontFamily: fontStack,
                          fontSize: 14,
                          fontWeight: 400,
                          lineHeight: '22px',
                          color: '#334155',
                          maxWidth: 520,
                        }}
                      >
                        Hola {safeName}, hoy lanzamos nuevas mejoras en Prado
                        {safeOrg ? (
                          <>
                            {' '}
                            para ayudar a <strong style={{ color: '#111111', fontWeight: 600 }}>{safeOrg}</strong>
                          </>
                        ) : (
                          ' para ayudarte'
                        )}{' '}
                        a facturar varios servicios en segundos, organizar automáticamente tus fotos por Job y revisar cada tabla con mayor rapidez.
                      </p>

                      {/* Waymo-style Inline Text CTA */}
                      <a
                        href={dashboardUrl}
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
                        Abrir mi panel de Prado &nbsp;&rarr;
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
                        Lo nuevo de un vistazo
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
                        Qué mejoramos hoy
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
                          {detailedUpdates.map((step, idx) => (
                            <tr key={step.num}>
                              <td
                                valign="top"
                                style={{
                                  paddingTop: idx === 0 ? 0 : 28,
                                  paddingBottom: idx === detailedUpdates.length - 1 ? 0 : 28,
                                  borderBottom:
                                    idx === detailedUpdates.length - 1 ? 'none' : '1px solid #2F354D',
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
                          href={dashboardUrl}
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
                          Explorar mejoras en Prado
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
                        Sigue nuestras novedades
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
                        Acompaña el crecimiento de Prado y recibe consejos prácticos en{' '}
                        <a
                          href="https://www.facebook.com/pradofieldservice/"
                          style={{ color: '#0a9d73', textDecoration: 'none', fontWeight: 500 }}
                        >
                          Facebook
                        </a>{' '}
                        e{' '}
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
                        ¿Necesitas ayuda?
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
                        Visita nuestro centro de soporte o responde directamente a este correo. Nuestro equipo estará encantado de ayudarte.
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
                        Centro de Soporte &rarr;
                      </a>
                      <a
                        href={dashboardUrl}
                        style={{
                          display: 'inline-block',
                          fontFamily: fontStack,
                          fontSize: 15,
                          fontWeight: 500,
                          color: '#FFFFFF',
                          textDecoration: 'none',
                        }}
                      >
                        Ir al Panel &rarr;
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
                                Sitio web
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
                                Soporte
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
                              Recibiste este correo porque tienes una cuenta activa en Prado. Todas estas actualizaciones ya están disponibles en tu espacio de trabajo sin costo adicional.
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
