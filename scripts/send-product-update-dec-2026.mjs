import fs from 'node:fs';
import path from 'node:path';
import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';

// Load .env.local
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildProductUpdateEmailHtml({
  recipientName = 'Equipo',
  organizationName = '',
  dashboardUrl = 'https://pradojob.com/es/dashboard',
  websiteUrl = 'https://pradojob.com/es',
  blogUrl = 'https://pradojob.com/es/blog',
  supportUrl = 'https://pradojob.com/es/support',
}) {
  const safeName = escapeHtml((recipientName || 'Equipo').trim());
  const safeOrg = escapeHtml((organizationName || '').trim());
  const footerYear = new Date().getFullYear();
  const fontStack = "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

  const orgClause = safeOrg
    ? ` para ayudar a <strong style="color:#111111;font-weight:600;">${safeOrg}</strong>`
    : ' para ayudarte';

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

  const highlightsHtml = quickHighlights
    .map(
      (item, idx) => `
      <td class="stack-col" valign="top" width="33.33%" style="padding-right:${idx < 2 ? '20px' : '0'};vertical-align:top;">
        <div style="width:24px;height:3px;background-color:#0a9d73;margin-bottom:14px;"></div>
        <div style="font-family:${fontStack};font-size:15px;font-weight:600;line-height:22px;color:#050F1E;margin-bottom:8px;">
          ${item.title}
        </div>
        <div style="font-family:${fontStack};font-size:13.5px;font-weight:400;line-height:21px;color:#5D6E83;">
          ${item.body}
        </div>
      </td>`
    )
    .join('');

  const stepsHtml = detailedUpdates
    .map(
      (step, idx) => `
      <tr>
        <td valign="top" style="padding-top:${idx === 0 ? '0' : '28px'};padding-bottom:${idx === detailedUpdates.length - 1 ? '0' : '28px'};border-bottom:${idx === detailedUpdates.length - 1 ? 'none' : '1px solid #2F354D'};">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
            <tr>
              <td valign="top" width="76" style="font-family:${fontStack};font-size:38px;font-weight:400;line-height:42px;letter-spacing:-1px;color:#6AE5A3;padding-right:16px;vertical-align:top;">
                ${step.num}
              </td>
              <td valign="top" style="vertical-align:top;">
                <div style="font-family:${fontStack};font-size:19px;font-weight:400;line-height:26px;letter-spacing:-0.4px;color:#FFFFFF;margin-bottom:8px;">
                  ${step.title}
                </div>
                <div style="font-family:${fontStack};font-size:14px;font-weight:400;line-height:22px;color:#D8DEE9;">
                  ${step.body}
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Novedades en Prado</title>
  <style>
    @media only screen and (max-width: 620px) {
      .band-pad { padding-left: 24px !important; padding-right: 24px !important; }
      .stack-col { display: block !important; width: 100% !important; padding-right: 0 !important; padding-bottom: 24px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:${fontStack};color:#111111;-webkit-font-smoothing:antialiased;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#ffffff;width:100%;border-collapse:collapse;">
    <tr>
      <td align="center" valign="top" style="padding:0;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:680px;width:100%;border-collapse:collapse;background-color:#ffffff;">

          <!-- BAND 1: Editorial White Hero -->
          <tr>
            <td class="band-pad" style="padding:36px 44px 48px 44px;background-color:#ffffff;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td align="left" valign="middle" style="padding-bottom:38px;">
                    <span style="display:inline-block;width:10px;height:10px;background-color:#0a9d73;border-radius:2px;margin-right:10px;vertical-align:middle;"></span>
                    <span style="font-family:${fontStack};font-size:19px;font-weight:700;letter-spacing:-0.5px;color:#111111;vertical-align:middle;">Prado</span>
                    <span style="font-family:${fontStack};font-size:10px;font-weight:500;letter-spacing:0.12em;text-transform:uppercase;color:#676C74;margin-left:10px;vertical-align:middle;">Field Service Management</span>
                  </td>
                </tr>
              </table>

              <h1 style="margin:0;font-family:${fontStack};font-size:32px;font-weight:400;line-height:38px;letter-spacing:-0.8px;color:#111111;">
                Novedades en Prado
              </h1>
              <div style="width:24px;height:2px;background-color:#0a9d73;margin-top:14px;margin-bottom:14px;"></div>

              <p style="margin:0 0 26px 0;font-family:${fontStack};font-size:18px;font-weight:400;line-height:27px;letter-spacing:-0.3px;color:#111111;">
                Más claridad y velocidad para tu operación diaria.
              </p>

              <p style="margin:0 0 24px 0;font-family:${fontStack};font-size:14px;font-weight:400;line-height:22px;color:#334155;max-width:520px;">
                Hola ${safeName}, hoy lanzamos nuevas mejoras en Prado${orgClause} a facturar varios servicios en segundos, organizar automáticamente tus fotos por Job y revisar cada tabla con mayor rapidez.
              </p>

              <a href="${dashboardUrl}" style="display:inline-block;font-family:${fontStack};font-size:16px;font-weight:500;line-height:24px;letter-spacing:-0.2px;color:#0a9d73;text-decoration:none;">
                Abrir mi panel de Prado &nbsp;&rarr;
              </a>
            </td>
          </tr>

          <!-- BAND 2: 3-Column Clean Highlights (#F9F9F9) -->
          <tr>
            <td class="band-pad" style="padding:44px 44px 46px 44px;background-color:#F9F9F9;">
              <h2 style="margin:0 0 28px 0;font-family:${fontStack};font-size:24px;font-weight:400;line-height:32px;letter-spacing:-0.6px;color:#050F1E;">
                Lo nuevo de un vistazo
              </h2>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;">
                <tr>
                  ${highlightsHtml}
                </tr>
              </table>
            </td>
          </tr>

          <!-- BAND 3: Deep Midnight Numbered Walkthrough (#1E2235) -->
          <tr>
            <td class="band-pad" style="padding:52px 44px 52px 44px;background-color:#1E2235;">
              <h2 style="margin:0 0 38px 0;font-family:${fontStack};font-size:28px;font-weight:400;line-height:36px;letter-spacing:-0.7px;text-align:center;color:#FFFFFF;">
                Qué mejoramos hoy
              </h2>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;">
                ${stepsHtml}
              </table>
              <div style="text-align:center;padding-top:42px;">
                <a href="${dashboardUrl}" style="display:inline-block;background-color:#0a9d73;color:#FFFFFF;font-family:${fontStack};font-size:15px;font-weight:600;line-height:22px;padding:13px 32px;border-radius:3px;text-decoration:none;letter-spacing:-0.2px;">
                  Explorar mejoras en Prado
                </a>
              </div>
            </td>
          </tr>

          <!-- BAND 4: Community & Social (#FFFFFF) -->
          <tr>
            <td class="band-pad" style="padding:42px 44px;background-color:#FFFFFF;">
              <h2 style="margin:0 0 10px 0;font-family:${fontStack};font-size:22px;font-weight:400;line-height:30px;letter-spacing:-0.5px;color:#050F1E;">
                Sigue nuestras novedades
              </h2>
              <p style="margin:0;font-family:${fontStack};font-size:14px;font-weight:400;line-height:22px;color:#5D6E83;">
                Acompaña el crecimiento de Prado y recibe consejos prácticos en
                <a href="https://www.facebook.com/pradofieldservice/" style="color:#0a9d73;text-decoration:none;font-weight:500;">Facebook</a>
                e
                <a href="https://www.instagram.com/pradofieldservice/" style="color:#0a9d73;text-decoration:none;font-weight:500;">Instagram</a>.
              </p>
            </td>
          </tr>

          <!-- BAND 5: Need Help (#1E2235) -->
          <tr>
            <td class="band-pad" style="padding:46px 44px;background-color:#1E2235;text-align:center;">
              <h2 style="margin:0 0 10px 0;font-family:${fontStack};font-size:26px;font-weight:400;line-height:34px;letter-spacing:-0.6px;color:#FFFFFF;">
                ¿Necesitas ayuda?
              </h2>
              <p style="margin:0 auto 24px auto;max-width:440px;font-family:${fontStack};font-size:14px;font-weight:400;line-height:22px;color:#D8DEE9;">
                Visita nuestro centro de soporte o responde directamente a este correo. Nuestro equipo estará encantado de ayudarte.
              </p>
              <a href="${supportUrl}" style="display:inline-block;font-family:${fontStack};font-size:15px;font-weight:500;color:#6AE5A3;text-decoration:none;margin-right:28px;">
                Centro de Soporte &rarr;
              </a>
              <a href="${dashboardUrl}" style="display:inline-block;font-family:${fontStack};font-size:15px;font-weight:500;color:#FFFFFF;text-decoration:none;">
                Ir al Panel &rarr;
              </a>
            </td>
          </tr>

          <!-- BAND 6: Editorial Footer (#F9F9F9) -->
          <tr>
            <td class="band-pad" style="padding:36px 44px 34px 44px;background-color:#F9F9F9;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td align="left" valign="top" style="padding-bottom:24px;">
                    <span style="font-family:${fontStack};font-size:17px;font-weight:700;letter-spacing:-0.4px;color:#111111;">Prado</span>
                  </td>
                  <td align="right" valign="top" style="padding-bottom:24px;">
                    <a href="${websiteUrl}" style="font-family:${fontStack};font-size:14px;color:#676C74;text-decoration:none;margin-right:20px;">Sitio web</a>
                    <a href="${blogUrl}" style="font-family:${fontStack};font-size:14px;color:#676C74;text-decoration:none;margin-right:20px;">Blog</a>
                    <a href="${supportUrl}" style="font-family:${fontStack};font-size:14px;color:#676C74;text-decoration:none;">Soporte</a>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="font-family:${fontStack};font-size:12px;line-height:18px;color:#676C74;padding-bottom:24px;">
                    Recibiste este correo porque tienes una cuenta activa en Prado. Todas estas actualizaciones ya están disponibles en tu espacio de trabajo sin costo adicional.
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="border-top:1px solid #BCC0C3;padding-top:22px;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                      <tr>
                        <td align="left" valign="top" style="font-family:${fontStack};font-size:12px;line-height:18px;color:#676C74;">
                          &copy; ${footerYear} Prado &bull; Field Service Management<br />
                          12828 Willow Centre Dr Ste D, Houston, TX 77066
                        </td>
                        <td align="right" valign="bottom" style="font-family:${fontStack};font-size:12px;color:#676C74;">
                          <a href="https://www.facebook.com/pradofieldservice/" style="color:#676C74;text-decoration:none;margin-right:16px;">Facebook</a>
                          <a href="https://www.instagram.com/pradofieldservice/" style="color:#676C74;text-decoration:none;">Instagram</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function resolveTenants(supabase) {
  const [{ data: orgs }, { data: profiles }, { data: authUsersRes }] = await Promise.all([
    supabase.from('organizations').select('id, name, owner_id'),
    supabase.from('user_profiles').select('user_id, first_name, last_name'),
    supabase.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const profileByUserId = new Map();
  for (const p of profiles || []) {
    profileByUserId.set(p.user_id, p);
  }

  const orgByOwnerId = new Map();
  for (const org of orgs || []) {
    if (org.owner_id && !orgByOwnerId.has(org.owner_id)) {
      orgByOwnerId.set(org.owner_id, org);
    }
  }

  const tenantsByEmail = new Map();
  const authUsers = authUsersRes?.users || [];

  for (const u of authUsers) {
    const email = (u.email || '').trim().toLowerCase();
    if (!email) continue;

    const org = orgByOwnerId.get(u.id);
    const prof = profileByUserId.get(u.id);
    const firstName =
      prof?.first_name?.trim() ||
      u.user_metadata?.first_name?.trim() ||
      (u.user_metadata?.full_name || '').split(' ')[0]?.trim() ||
      '';

    if (org || !tenantsByEmail.has(email)) {
      tenantsByEmail.set(email, {
        email,
        recipientName: firstName || 'Equipo',
        organizationName: org?.name?.trim() || '',
      });
    }
  }

  return Array.from(tenantsByEmail.values());
}

async function main() {
  const args = process.argv.slice(2);
  const sendAll = args.includes('--all');
  const testIdx = args.indexOf('--test');
  const testEmail =
    testIdx !== -1 && args[testIdx + 1]
      ? args[testIdx + 1].trim().toLowerCase()
      : 'cgdiazv@gmail.com';

  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    console.error('Missing RESEND_API_KEY in environment.');
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabase =
    supabaseUrl && supabaseServiceKey
      ? createClient(supabaseUrl, supabaseServiceKey)
      : null;

  const tenants = supabase ? await resolveTenants(supabase) : [];
  console.log(`Discovered ${tenants.length} tenant account(s) in database.`);

  const resend = new Resend(resendApiKey);
  const fromEmail = (process.env.RESEND_FROM_EMAIL || 'notifications@pradocommerce.com').trim();
  const fromAddress = `Prado <${fromEmail}>`;
  const replyTo = process.env.RESEND_REPLY_TO_EMAIL || undefined;
  const subject = 'Novedades en Prado: Facturas multiservicio, fotos automáticas y tablas más claras';

  if (!sendAll) {
    const matchedTenant = tenants.find((t) => t.email === testEmail);
    const recipientName = matchedTenant?.recipientName || 'Carlos';
    const organizationName = matchedTenant?.organizationName || '';

    const html = buildProductUpdateEmailHtml({
      recipientName,
      organizationName,
    });

    console.log(
      `Sending TEST product update email to ${testEmail} (Name: "${recipientName}", Org: "${organizationName}")...`
    );

    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: testEmail,
      subject,
      html,
      replyTo,
    });

    if (error) {
      console.error('Failed to send test email:', error);
      process.exit(1);
    }

    console.log(`Test email sent successfully to ${testEmail}! Resend ID: ${data?.id}`);
    return;
  }

  console.log(`Broadcasting product update email to all ${tenants.length} tenant(s)...`);
  let sentCount = 0;
  for (let i = 0; i < tenants.length; i++) {
    const tenant = tenants[i];
    const html = buildProductUpdateEmailHtml({
      recipientName: tenant.recipientName,
      organizationName: tenant.organizationName,
    });

    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: tenant.email,
      subject,
      html,
      replyTo,
    });

    if (error) {
      console.error(`Failed for ${tenant.email}:`, error.message);
    } else {
      sentCount++;
      console.log(`Sent to ${tenant.email} (${tenant.organizationName || 'No Org'}) -> ID: ${data?.id}`);
    }

    if (i < tenants.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 650));
    }
  }

  console.log(`Completed broadcast: ${sentCount}/${tenants.length} emails sent.`);
}

main().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
