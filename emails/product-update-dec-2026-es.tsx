import * as React from 'react';

export type ProductUpdateDec2026EsProps = {
  recipientName?: string;
  organizationName?: string;
  dashboardUrl?: string;
};

export default function ProductUpdateDec2026Es({
  recipientName = 'Equipo',
  organizationName,
  dashboardUrl = 'https://pradojob.com/es/dashboard',
}: ProductUpdateDec2026EsProps) {
  const safeName = recipientName?.trim() || 'Equipo';
  const safeOrg = organizationName?.trim() || '';
  const footerYear = new Date().getFullYear();

  const updates = [
    {
      badge: 'Facturas',
      title: 'Múltiples servicios y precios en línea al crear Facturas',
      body: 'Ahora puedes agregar varios servicios dentro de una misma Factura, ajustar cantidad y precio directamente al lado de cada servicio y vincularla a un Job. Tanto el correo al Cliente como el PDF muestran el desglose completo con un diseño más limpio.',
    },
    {
      badge: 'Fotos de Jobs',
      title: 'Tus fotos ahora se guardan automáticamente en las carpetas del Cliente',
      body: 'Cada vez que subas fotos al marcar un Job como completado o al crear una Factura vinculada a un Job, las imágenes se sincronizan automáticamente en la galería de Fotos de Jobs del Cliente dentro de la carpeta del Job correspondiente.',
    },
    {
      badge: 'Tablas y Claridad',
      title: 'Vistas más organizadas en Cotizaciones, Facturas y Clientes',
      body: 'Separamos el Sitio del Job y los Términos de Pago en columnas propias dentro de Cotizaciones, dividimos Tipo y Notas en Facturas, añadimos flechas de ordenamiento en el historial de Jobs y renovamos el estilo de los estados en toda la plataforma.',
    },
    {
      badge: 'Móvil y Marca',
      title: 'Experiencia móvil más limpia e identidad unificada como Prado',
      body: 'Optimizamos el encabezado y los botones clave en celular para trabajar con mayor rapidez desde campo, y unificamos nuestra identidad como Prado — Field Service Management.',
    },
  ];

  return (
    <div
      style={{
        fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
        backgroundColor: '#f1f5f9',
        margin: 0,
        padding: '24px 16px',
        color: '#1e293b',
      }}
    >
      <div
        style={{
          maxWidth: 600,
          margin: '0 auto',
          background: '#ffffff',
          borderRadius: 12,
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          boxShadow: '0 4px 12px -2px rgba(15, 23, 42, 0.06)',
        }}
      >
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0a9d73 0%, #057a55 60%, #065f46 100%)',
            padding: '32px 24px',
            textAlign: 'center',
            color: '#ffffff',
          }}
        >
          <div
            style={{
              display: 'inline-block',
              background: 'rgba(255, 255, 255, 0.16)',
              color: '#ecfdf5',
              fontWeight: 700,
              padding: '5px 14px',
              borderRadius: 5,
              fontSize: 11,
              marginBottom: 14,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            Novedades en Prado
          </div>
          <h1
            style={{
              margin: 0,
              fontSize: 25,
              fontWeight: 800,
              letterSpacing: '-0.025em',
              lineHeight: 1.25,
            }}
          >
            Nuevas mejoras para operar más rápido
          </h1>
          <p
            style={{
              margin: '8px 0 0 0',
              fontSize: 14,
              opacity: 0.92,
            }}
          >
            Prado &bull; Field Service Management
          </p>
        </div>

        {/* Body */}
        <div style={{ padding: '32px 28px' }}>
          <h2
            style={{
              margin: '0 0 14px 0',
              fontSize: 19,
              fontWeight: 700,
              color: '#0f172a',
            }}
          >
            Hola {safeName},
          </h2>

          <p
            style={{
              margin: '0 0 22px 0',
              fontSize: 15,
              lineHeight: '1.65',
              color: '#334155',
            }}
          >
            Hoy lanzamos una serie de mejoras en <strong>Prado</strong>
            {safeOrg ? (
              <>
                {' '}
                pensadas para ahorrarle tiempo diario a <strong>{safeOrg}</strong>
              </>
            ) : (
              ' pensadas para ahorrarte tiempo en tu operación diaria'
            )}
            , desde la creación de Facturas hasta la organización automática de fotos por Job y Cliente.
          </p>

          {/* Updates List */}
          <div>
            {updates.map((item) => (
              <div
                key={item.title}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderLeft: '4px solid #0a9d73',
                  borderRadius: 8,
                  padding: '16px 18px',
                  marginBottom: 14,
                }}
              >
                <div
                  style={{
                    display: 'inline-block',
                    background: '#ecfdf5',
                    color: '#047857',
                    border: '1px solid #a7f3d0',
                    borderRadius: 5,
                    padding: '2px 8px',
                    fontSize: 10,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: 8,
                  }}
                >
                  {item.badge}
                </div>
                <h3
                  style={{
                    margin: '0 0 6px 0',
                    fontSize: 15,
                    fontWeight: 700,
                    color: '#0f172a',
                  }}
                >
                  {item.title}
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13.5,
                    lineHeight: '1.6',
                    color: '#475569',
                  }}
                >
                  {item.body}
                </p>
              </div>
            ))}
          </div>

          <p
            style={{
              margin: '22px 0 0 0',
              fontSize: 14,
              lineHeight: '1.6',
              color: '#475569',
            }}
          >
            Todas estas mejoras ya están activas en tu cuenta. Inicia sesión para probarlas y, si tienes alguna idea o sugerencia, responde directamente a este correo — nos encanta escucharte.
          </p>

          {/* CTA */}
          <div style={{ textAlign: 'center', margin: '28px 0' }}>
            <a
              href={dashboardUrl}
              style={{
                display: 'inline-block',
                padding: '12px 28px',
                backgroundColor: '#0a9d73',
                color: '#ffffff',
                textDecoration: 'none',
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 700,
                letterSpacing: '0.01em',
              }}
            >
              Ver las novedades en Prado &rarr;
            </a>
          </div>

          <p
            style={{
              margin: '24px 0 0 0',
              fontSize: 14,
              lineHeight: '1.5',
              color: '#64748b',
            }}
          >
            Seguimos mejorando cada semana para ti,
            <br />
            <strong style={{ color: '#0f172a' }}>El equipo de Prado</strong>
          </p>
        </div>

        {/* Footer */}
        <div
          style={{
            background: '#f8fafc',
            padding: '18px 24px',
            textAlign: 'center',
            fontSize: 12,
            color: '#64748b',
            borderTop: '1px solid #e2e8f0',
          }}
        >
          <p style={{ margin: '0 0 8px 0' }}>
            Síguenos en{' '}
            <a
              href="https://www.facebook.com/pradofieldservice/"
              style={{ color: '#0a9d73', textDecoration: 'none', fontWeight: 600 }}
            >
              Facebook
            </a>{' '}
            &bull;{' '}
            <a
              href="https://www.instagram.com/pradofieldservice/"
              style={{ color: '#0a9d73', textDecoration: 'none', fontWeight: 600 }}
            >
              Instagram
            </a>
          </p>
          <p style={{ margin: 0 }}>
            &copy; {footerYear} Prado &bull; Field Service Management. Todos los derechos reservados.
          </p>
        </div>
      </div>
    </div>
  );
}
