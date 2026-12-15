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
}) {
  const safeName = escapeHtml((recipientName || 'Equipo').trim());
  const safeOrg = escapeHtml((organizationName || '').trim());
  const footerYear = new Date().getFullYear();
  const orgClause = safeOrg
    ? ` pensadas para ahorrarle tiempo diario a <strong>${safeOrg}</strong>`
    : ' pensadas para ahorrarte tiempo en tu operación diaria';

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

  const cardsHtml = updates
    .map(
      (item) => `
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #0a9d73; border-radius: 8px; padding: 16px 18px; margin-bottom: 14px;">
        <div style="display: inline-block; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; border-radius: 5px; padding: 2px 8px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">
          ${item.badge}
        </div>
        <h3 style="margin: 0 0 6px 0; font-size: 15px; font-weight: 700; color: #0f172a;">
          ${item.title}
        </h3>
        <p style="margin: 0; font-size: 13.5px; line-height: 1.6; color: #475569;">
          ${item.body}
        </p>
      </div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Novedades en Prado</title>
</head>
<body style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px 16px; color: #1e293b;">
  <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 12px -2px rgba(15, 23, 42, 0.06);">
    <div style="background: linear-gradient(135deg, #0a9d73 0%, #057a55 60%, #065f46 100%); padding: 32px 24px; text-align: center; color: #ffffff;">
      <div style="display: inline-block; background: rgba(255, 255, 255, 0.16); color: #ecfdf5; font-weight: 700; padding: 5px 14px; border-radius: 5px; font-size: 11px; margin-bottom: 14px; text-transform: uppercase; letter-spacing: 0.06em;">
        Novedades en Prado
      </div>
      <h1 style="margin: 0; font-size: 25px; font-weight: 800; letter-spacing: -0.025em; line-height: 1.25;">
        Nuevas mejoras para operar más rápido
      </h1>
      <p style="margin: 8px 0 0 0; font-size: 14px; opacity: 0.92;">
        Prado &bull; Field Service Management
      </p>
    </div>

    <div style="padding: 32px 28px;">
      <h2 style="margin: 0 0 14px 0; font-size: 19px; font-weight: 700; color: #0f172a;">
        Hola ${safeName},
      </h2>

      <p style="margin: 0 0 22px 0; font-size: 15px; line-height: 1.65; color: #334155;">
        Hoy lanzamos una serie de mejoras en <strong>Prado</strong>${orgClause}, desde la creación de Facturas hasta la organización automática de fotos por Job y Cliente.
      </p>

      ${cardsHtml}

      <p style="margin: 22px 0 0 0; font-size: 14px; line-height: 1.6; color: #475569;">
        Todas estas mejoras ya están activas en tu cuenta. Inicia sesión para probarlas y, si tienes alguna idea o sugerencia, responde directamente a este correo &mdash; nos encanta escucharte.
      </p>

      <div style="text-align: center; margin: 28px 0;">
        <a href="${dashboardUrl}" style="display: inline-block; padding: 12px 28px; background-color: #0a9d73; color: #ffffff; text-decoration: none; border-radius: 8px; font-size: 14px; font-weight: 700; letter-spacing: 0.01em;">
          Ver las novedades en Prado &rarr;
        </a>
      </div>

      <p style="margin: 24px 0 0 0; font-size: 14px; line-height: 1.5; color: #64748b;">
        Seguimos mejorando cada semana para ti,<br />
        <strong style="color: #0f172a;">El equipo de Prado</strong>
      </p>
    </div>

    <div style="background: #f8fafc; padding: 18px 24px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
      <p style="margin: 0 0 8px 0;">
        Síguenos en
        <a href="https://www.facebook.com/pradofieldservice/" style="color: #0a9d73; text-decoration: none; font-weight: 600;">Facebook</a>
        &bull;
        <a href="https://www.instagram.com/pradofieldservice/" style="color: #0a9d73; text-decoration: none; font-weight: 600;">Instagram</a>
      </p>
      <p style="margin: 0;">
        &copy; ${footerYear} Prado &bull; Field Service Management. Todos los derechos reservados.
      </p>
    </div>
  </div>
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
  const subject = 'Nuevas mejoras en Prado: Facturas multiservicio, fotos automáticas y tablas más claras';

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
  for (const tenant of tenants) {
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
  }

  console.log(`Completed broadcast: ${sentCount}/${tenants.length} emails sent.`);
}

main().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
