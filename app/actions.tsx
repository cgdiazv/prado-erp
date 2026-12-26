'use server';

import { createClient } from '@/lib/supabaseServer';
import { createAdminClient } from '@/lib/supabaseAdmin';
import { revalidatePath } from 'next/cache';
import { randomUUID } from 'crypto';
import { Resend } from 'resend';
import { render } from '@react-email/render';
import EstimateEmail from '@/emails/estimate-email';
import InvoiceEmail from '@/emails/invoice-email';
import InvoicePaidEmail from '@/emails/invoice-paid-email';
import InviteMemberEmail from '@/emails/invite-member-email';
import JobScheduledEmail from '@/emails/job-scheduled-email';
import JobCompletedEmail from '@/emails/job-completed-email';
import WelcomeCustomerEmail from '@/emails/welcome-customer-email';
import QuoteApprovedEmail from '@/emails/quote-approved-email';
import { enqueueXeroCompletedJobInvoice, enqueueXeroExpenseBill } from '@/app/actions/xeroActions';
import { syncInvoiceToQBO } from '@/app/actions/qboActions';
import { geocodeAddressServer } from '@/lib/googleMapsServer';
import {
  DASHBOARD_MODULES,
  getDefaultModulesForRole,
  hasDashboardModuleAccess,
  isDashboardModule,
  isEditableDashboardRole,
  persistOrganizationRolePermissions,
} from '@/lib/dashboardRolePermissions';
import { getUserOrganization, verifyUserOrganizationAccess } from '@/lib/organization';
import { findAuthUserIndexByEmail, findAuthUserIndexByUserIds, normalizeAuthEmail, upsertAuthUserIndex } from '@/lib/userAuthIndex';
import { normalizeCurrencyCode, toStripeCurrency } from '@/lib/currency';
import { formatDocumentNumber, normalizeDocumentEmailHeaderColor } from '@/lib/documentBranding';
import { loadCustomLaborRates } from '@/lib/customLaborRates';
import { loadCustomMaterialsCatalog } from '@/lib/customMaterialsCatalog';
import { reserveDocumentNumber } from '@/lib/documentNumbers';
import { syncUploadedPhotosToCustomerGallery, type SyncPhotoInput } from '@/lib/customerPhotos';
import { buildQuoteResponseUrl } from '@/lib/quoteApprovalToken';
import {
  computeVehicleLocks,
  driverMatchesJob,
  enrichJobsWithDriverAssignments,
  getAssignableDrivers,
  getDriverKey,
  isLockOwnedByDriver,
  loadDriverShiftHistory,
  loadDriverShiftStates,
  normalizeDriverEmail,
  releaseDriverVehicles,
  saveDriverShiftAction,
  saveJobDriverAssignment,
} from '@/lib/driverAssignments';
import { notifyOrganizationUsers } from '@/lib/webPush';
import {
  isMissingLineItemsColumnError,
  loadQuoteInternalCostsFallback,
  logQuoteCostsToExpensesOnJobCompletion,
  saveQuoteInternalCostsFallback,
  type StoredQuoteLineItem,
} from '@/lib/quoteCostSync';
import { getResendFromAddress } from '@/lib/resend';
import { canUseOnlineInvoicePayments, getSeatLimitForPlan, normalizeSubscriptionStatus } from '@/lib/subscriptionAccess';
import Stripe from 'stripe';

const ARCHIVED_SERVICE_PREFIX = '[[ARCHIVED]] ';
const DEFAULT_INVOICE_TAX_RATE_PERCENT = 8.25;

function normalizeInvoiceTaxRatePercent(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_INVOICE_TAX_RATE_PERCENT;
  }

  return Math.round(parsed * 100) / 100;
}

function formatTaxRatePercent(value: number): string {
  return Number(value.toFixed(2)).toString();
}

function getAppBaseUrl() {
  const configured = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL;

  if (configured) {
    return configured.replace(/\/$/, '');
  }

  return 'https://pradojob.com';
}

function buildJobCalendarUrl({
  id,
  scheduledDate,
  jobType,
  address,
  truckName,
  costAmount,
}: {
  id: string;
  scheduledDate: string;
  jobType: string;
  address?: string | null;
  truckName?: string | null;
  costAmount: number;
}) {
  const baseUrl = getAppBaseUrl();
  const params = new URLSearchParams({
    id,
    scheduledDate,
    jobType,
    costAmount: String(costAmount),
  });

  if (address) {
    params.set('address', address);
  }

  if (truckName) {
    params.set('truckName', truckName);
  }

  return `${baseUrl}/api/calendar/job?${params.toString()}`;
}

function addDaysToIsoDate(isoDate: string, days: number): string | null {
  if (!isoDate || !Number.isFinite(days) || days <= 0) return null;

  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return null;

  base.setUTCDate(base.getUTCDate() + Math.floor(days));
  return base.toISOString().slice(0, 10);
}

async function createInvoiceCheckoutSession({
  invoiceId,
  organizationId,
  customerId,
  stripeAccountId,
  customerEmail,
  customerName,
  serviceName,
  baseAmount,
  taxAmount,
  taxRatePercent,
  currencyCode,
  totalAmount,
  enableAutopayIfPossible,
}: {
  invoiceId: string;
  organizationId: string;
  customerId: string;
  stripeAccountId: string;
  customerEmail: string;
  customerName: string;
  serviceName: string;
  baseAmount: number;
  taxAmount: number;
  taxRatePercent: number;
  currencyCode: string;
  totalAmount: number;
  enableAutopayIfPossible: boolean;
}) {
  if (!process.env.STRIPE_SECRET_KEY) {
    return null;
  }

  const totalAmountCents = Math.round(Number(totalAmount || 0) * 100);
  const baseAmountCents = Math.round(Number(baseAmount || 0) * 100);
  const taxAmountCents = Math.round(Number(taxAmount || 0) * 100);
  const taxRateLabel = formatTaxRatePercent(normalizeInvoiceTaxRatePercent(taxRatePercent));
  const stripeCurrency = toStripeCurrency(normalizeCurrencyCode(currencyCode));

  if (totalAmountCents <= 0 || baseAmountCents < 0 || taxAmountCents < 0) {
    return null;
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

  const baseUrl = getAppBaseUrl();

  const session = await stripe.checkout.sessions.create(
    {
      mode: 'payment',
      client_reference_id: invoiceId,
      customer_email: customerEmail,
      success_url: `${baseUrl}/en/payment/success?invoice=${encodeURIComponent(invoiceId)}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/en/payment/cancel?invoice=${encodeURIComponent(invoiceId)}`,
      metadata: {
        platform: 'prado',
        invoiceId,
        organizationId,
        customerId,
        customerName,
        source: 'prado_invoice',
        enableAutopayIfPossible: enableAutopayIfPossible ? 'true' : 'false',
      },
      payment_intent_data: {
        transfer_data: {
          destination: stripeAccountId,
        },
        setup_future_usage: enableAutopayIfPossible ? 'off_session' : undefined,
        metadata: {
          platform: 'prado',
          invoiceId,
          organizationId,
          customerId,
          source: 'prado_invoice',
          enableAutopayIfPossible: enableAutopayIfPossible ? 'true' : 'false',
        },
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: stripeCurrency,
            unit_amount: baseAmountCents,
            product_data: {
              name: serviceName,
            },
          },
        },
        ...(taxAmountCents > 0
          ? [
              {
                quantity: 1,
                price_data: {
                  currency: stripeCurrency,
                  unit_amount: taxAmountCents,
                  product_data: {
                    name: `Estimated Tax (${taxRateLabel}%)`,
                  },
                },
              },
            ]
          : []),
      ],
    },
    {
      idempotencyKey: `invoice-session-${invoiceId}`,
    }
  );

  return {
    sessionId: session.id,
    paymentUrl: session.url,
  };
}

export async function createJob(formData: FormData) {
  const propertyId = formData.get('propertyId') as string;
  const scheduledDate = formData.get('scheduledDate') as string;
  const serviceId = (formData.get('serviceId') as string) || null;
  const jobTypeInput = (formData.get('jobType') as string) || '';
  const costAmountInput = parseFloat(formData.get('costAmount') as string || '0');
  const notes = formData.get('notes') as string;
  const truckId = formData.get('truckId') as string || null;
  const assignedDriverKey = ((formData.get('assignedDriverKey') as string) || '').trim() || null;
  const subcontractorId = (formData.get('subcontractorId') as string) || null;
  const subcontractorPayInput = parseFloat((formData.get('subcontractorPayAmount') as string) || '0');
  const subcontractorPayAmount = Number.isFinite(subcontractorPayInput) && subcontractorPayInput > 0 ? subcontractorPayInput : 0;
  const formRecurring = (formData.get('isRecurring') as string) === 'true';
  const formRecurrenceIntervalDays = Number.parseInt((formData.get('recurrenceIntervalDays') as string) || '0', 10);
  const formAutoChargeEnabled = (formData.get('autoChargeEnabled') as string) === 'true';

  const supabase = await createClient();

  let resolvedJobType = jobTypeInput;
  let resolvedCostAmount = Number.isFinite(costAmountInput) ? costAmountInput : 0;
  let resolvedIsRecurring = formRecurring;
  let resolvedRecurrenceIntervalDays = Number.isFinite(formRecurrenceIntervalDays) && formRecurrenceIntervalDays > 0 ? formRecurrenceIntervalDays : null;
  let resolvedAutoChargeEnabled = formAutoChargeEnabled;

  if (serviceId) {
    const { data: service } = await supabase
      .from('services')
      .select('id, name, base_price, is_recurring_default, recurrence_interval_days, auto_charge_default')
      .eq('id', serviceId)
      .maybeSingle();

    if (service) {
      resolvedJobType = service.name || resolvedJobType;

      if (!Number.isFinite(costAmountInput) || costAmountInput <= 0) {
        resolvedCostAmount = Number(service.base_price || 0);
      }

      resolvedIsRecurring = Boolean(service.is_recurring_default);
      resolvedRecurrenceIntervalDays = resolvedIsRecurring && Number(service.recurrence_interval_days || 0) > 0
        ? Number(service.recurrence_interval_days)
        : null;
      resolvedAutoChargeEnabled = resolvedIsRecurring ? Boolean(service.auto_charge_default) : false;
    }
  }

  if (!propertyId || !scheduledDate || !resolvedJobType) {
    return { error: 'Missing required fields' };
  }

  if (!Number.isFinite(resolvedCostAmount) || resolvedCostAmount < 0) {
    return { error: 'Invalid cost amount.' };
  }

  if (resolvedIsRecurring && (!resolvedRecurrenceIntervalDays || resolvedRecurrenceIntervalDays < 1)) {
    return { error: 'Recurring jobs require a valid recurrence interval.' };
  }

  const { data: insertedJobs, error } = await supabase
    .from('jobs')
    .insert([
      {
        property_id: propertyId,
        scheduled_date: scheduledDate,
        job_type: resolvedJobType,
        cost_amount: resolvedCostAmount,
        notes: notes,
        status: 'scheduled',
        truck_id: truckId ? truckId : null,
        subcontractor_id: subcontractorId,
        subcontractor_pay_amount: subcontractorPayAmount,
        service_id: serviceId,
        is_recurring: resolvedIsRecurring,
        recurrence_interval_days: resolvedRecurrenceIntervalDays,
        auto_charge_enabled: resolvedAutoChargeEnabled,
      }
    ])
    .select('id')
    .single();

  if (error) {
    return { error: error.message };
  }

  const jobId = insertedJobs?.id;

  // Persist optional driver assignment
  if (jobId && assignedDriverKey) {
    try {
      const { data: { user: assignUser } } = await supabase.auth.getUser();
      const orgCtx = assignUser ? await getUserOrganization(assignUser.id) : null;
      if (orgCtx?.organization) {
        const assignable = await getAssignableDrivers(orgCtx.organization.id);
        const matchedDriver = assignable.find(
          (d) => d.key === assignedDriverKey || d.userId === assignedDriverKey || d.email === normalizeDriverEmail(assignedDriverKey)
        ) || null;
        if (matchedDriver) {
          await saveJobDriverAssignment(
            orgCtx.organization.id,
            jobId,
            matchedDriver,
            assignUser?.id || null,
            assignUser?.email || null
          );
        }
      }
    } catch (driverAssignErr) {
      console.warn('[createJob] Driver assignment warning:', driverAssignErr);
    }
  }

  // Send job scheduled confirmation email to the customer
  try {
    const supabase2 = await createClient();
    const { data: { user } } = await supabase2.auth.getUser();

    const { data: org } = await supabase2
      .from('organizations')
      .select('id, name, slogan, logo_url, document_email_header_color')
      .eq('id', user ? (await getUserOrganization(user.id)).organization?.id ?? '' : '')
      .single();

    const { data: property } = await supabase2
      .from('properties')
      .select('street_address, customer_id, customers(first_name, last_name, email, company_name)')
      .eq('id', propertyId)
      .single();

    const customerMeta = (property as any)?.customers;
    const customerEmail = customerMeta?.email;

    if (customerEmail && org) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const organizationName = org.name?.trim() || 'Prado ERP';
      const customerDisplayName =
        `${customerMeta.first_name || ''} ${customerMeta.last_name || ''}`.trim() ||
        customerMeta.company_name ||
        'Valued Customer';

      let truckName: string | null = null;
      if (truckId) {
        const { data: truck } = await supabase2.from('trucks').select('name').eq('id', truckId).single();
        truckName = truck?.name ?? null;
      }

      const calendarUrl = jobId
        ? buildJobCalendarUrl({
            id: jobId,
            scheduledDate,
            jobType: resolvedJobType,
            address: property?.street_address ?? null,
            truckName,
            costAmount: resolvedCostAmount,
          })
        : null;

      const emailHtml = await render(
        JobScheduledEmail({
          customerName: customerDisplayName,
          jobType: resolvedJobType,
          scheduledDate,
          address: property?.street_address ?? null,
          costAmount: resolvedCostAmount,
          truckName,
          calendarUrl,
          organizationName,
          organizationSlogan: org.slogan?.trim() || '',
          organizationLogoUrl: org.logo_url?.trim() || '',
          headerColor: normalizeDocumentEmailHeaderColor(org.document_email_header_color),
        })
      );

      await resend.emails.send({
        from: getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: organizationName }),
        to: customerEmail,
        replyTo: user?.email || process.env.RESEND_REPLY_TO_EMAIL || undefined,
        subject: `Service Scheduled: ${resolvedJobType} on ${scheduledDate}`,
        html: emailHtml,
      });
    }
  } catch (emailErr) {
    console.error('⚠️ Job created but scheduled email failed to send:', emailErr);
  }

  revalidatePath('/');
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/schedule');
  revalidatePath('/[lng]/dashboard/schedule', 'page');
  revalidatePath('/dashboard/routing');
  revalidatePath('/[lng]/dashboard/routing', 'page');
  revalidatePath('/dashboard/driver-shift');
  revalidatePath('/[lng]/dashboard/driver-shift', 'page');
  revalidatePath('/dashboard/print-reports');
  return { success: true };
}

export async function updateJobTruckAssignment(jobId: string, truckId: string | null, routeOrder?: number | null) {
  if (!jobId) return { error: 'Missing Job ID' };

  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org, role } = await getUserOrganization(user.id);
    if (!org) return { error: 'No organizational profile found.' };

    const admin = createAdminClient();
    const { data: customers } = await admin
      .from('customers')
      .select('id')
      .eq('organization_id', org.id);
    const customerIds = (customers || []).map((c) => c.id);

    const { data: properties } = customerIds.length > 0
      ? await admin.from('properties').select('id').in('customer_id', customerIds)
      : { data: [] };
    const propertyIds = (properties || []).map((p) => p.id);

    const { data: jobRow } = propertyIds.length > 0
      ? await admin
          .from('jobs')
          .select('*')
          .eq('id', jobId)
          .in('property_id', propertyIds)
          .maybeSingle()
      : { data: null };

    if (!jobRow) {
      return { error: 'Job not found for this organization.' };
    }

    const normalizedRole = String(role || '').toLowerCase();
    const canManageAnyJob = ['owner', 'admin', 'manager', 'dispatcher', 'supervisor'].includes(normalizedRole);

    if (!canManageAnyJob) {
      const [enriched] = await enrichJobsWithDriverAssignments(org.id, [jobRow]);
      const selfDriver = {
        key: getDriverKey(user.id, user.email),
        userId: user.id,
        email: normalizeDriverEmail(user.email),
      };
      if (!enriched || !driverMatchesJob(selfDriver, enriched)) {
        return { error: 'You can only update vehicles on jobs assigned to you.' };
      }
    }

    if (truckId) {
      const { data: validTruck } = await admin
        .from('trucks')
        .select('id')
        .eq('id', truckId)
        .eq('organization_id', org.id)
        .maybeSingle();
      if (!validTruck) {
        return { error: 'Selected vehicle was not found for this organization.' };
      }
    }

    const updatePayload: { truck_id: string | null; route_order?: number | null } = { truck_id: truckId };
    if (routeOrder !== undefined) {
      updatePayload.route_order = routeOrder;
    }

    let { error } = await admin
      .from('jobs')
      .update(updatePayload)
      .eq('id', jobId);

    if (error && routeOrder !== undefined && error.message?.includes('route_order')) {
      const fallback = await admin
        .from('jobs')
        .update({ truck_id: truckId })
        .eq('id', jobId);
      error = fallback.error;
    }

    if (error) return { error: error.message };

    revalidatePath('/dashboard/routing');
    revalidatePath('/[lng]/dashboard/routing', 'page');
    revalidatePath('/dashboard/schedule');
    revalidatePath('/[lng]/dashboard/schedule', 'page');
    revalidatePath('/dashboard/driver-shift');
    revalidatePath('/[lng]/dashboard/driver-shift', 'page');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to update job assignment.' };
  }
}

export async function assignVehicleToDriverJobs(truckId: string | null, driverKey?: string | null) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org, role } = await getUserOrganization(user.id);
    if (!org) return { error: 'No organizational profile found.' };

    const admin = createAdminClient();
    const normalizedRole = String(role || '').toLowerCase();
    const canManageOthers = ['owner', 'admin', 'manager', 'dispatcher', 'supervisor'].includes(normalizedRole);

    const [orgTrucksRes, drivers, shiftStates] = await Promise.all([
      admin
        .from('trucks')
        .select('id, name, plate_number, assigned_driver_id, driver_name, driver_email')
        .eq('organization_id', org.id)
        .eq('is_active', true),
      getAssignableDrivers(org.id),
      loadDriverShiftStates(org.id),
    ]);

    const orgTrucks = orgTrucksRes.data || [];
    if (truckId && !orgTrucks.some((t: any) => t.id === truckId)) {
      return { error: 'Selected vehicle was not found for this organization.' };
    }

    const selfDriver =
      drivers.find((d) => d.userId === user.id || d.email === normalizeDriverEmail(user.email)) || {
        key: getDriverKey(user.id, user.email),
        userId: user.id,
        email: normalizeDriverEmail(user.email),
        name: (user.user_metadata as any)?.full_name || user.email || 'Driver',
      };

    let targetDriver = selfDriver;
    if (canManageOthers && driverKey && driverKey.trim()) {
      const matched = drivers.find(
        (d) =>
          d.key === driverKey.trim() ||
          d.userId === driverKey.trim() ||
          d.email === normalizeDriverEmail(driverKey)
      );
      if (matched) {
        targetDriver = matched;
      }
    }

    const activeShiftForDriver = shiftStates[targetDriver.key];
    if (!canManageOthers && activeShiftForDriver?.isActive) {
      return { error: 'End your active shift before changing vehicles.' };
    }

    const currentLocks = computeVehicleLocks(orgTrucks as any, shiftStates);
    if (truckId) {
      const existingLock = currentLocks[truckId];
      if (existingLock && !isLockOwnedByDriver(existingLock, targetDriver) && !canManageOthers) {
        return { error: `This vehicle is currently assigned to ${existingLock.driverName}.` };
      }
    }

    const { data: customers } = await admin
      .from('customers')
      .select('id')
      .eq('organization_id', org.id);
    const customerIds = (customers || []).map((c) => c.id);

    const { data: properties } = customerIds.length > 0
      ? await admin.from('properties').select('id').in('customer_id', customerIds)
      : { data: [] };
    const propertyIds = (properties || []).map((p) => p.id);

    const { data: openJobs } = propertyIds.length > 0
      ? await admin
          .from('jobs')
          .select('*')
          .in('property_id', propertyIds)
          .neq('status', 'archived')
          .neq('status', 'completed')
      : { data: [] };

    const enrichedOpenJobs = await enrichJobsWithDriverAssignments(org.id, openJobs || []);
    const matchingJobIds = enrichedOpenJobs
      .filter((job) => driverMatchesJob(targetDriver, job))
      .map((job) => job.id);

    if (matchingJobIds.length > 0) {
      const { error: updateJobsErr } = await admin
        .from('jobs')
        .update({ truck_id: truckId || null })
        .in('id', matchingJobIds);

      if (updateJobsErr) {
        return { error: updateJobsErr.message };
      }
    }

    // Release any other vehicles previously held by this driver, then reserve the newly selected one
    await releaseDriverVehicles(org.id, targetDriver, truckId || null);

    if (truckId) {
      try {
        await admin
          .from('trucks')
          .update({
            assigned_driver_id: targetDriver.userId || null,
            driver_name: targetDriver.name || null,
            driver_email: targetDriver.email || null,
          } as any)
          .eq('id', truckId)
          .eq('organization_id', org.id);
      } catch {
        // Optional columns may not exist yet
      }
    }

    const { data: refreshedTrucks } = await admin
      .from('trucks')
      .select('id, name, plate_number, assigned_driver_id, driver_name, driver_email')
      .eq('organization_id', org.id)
      .eq('is_active', true);

    const updatedLocks = computeVehicleLocks((refreshedTrucks || []) as any, shiftStates);

    revalidatePath('/dashboard/driver-shift');
    revalidatePath('/[lng]/dashboard/driver-shift', 'page');
    revalidatePath('/dashboard/routing');
    revalidatePath('/[lng]/dashboard/routing', 'page');
    revalidatePath('/dashboard/schedule');
    revalidatePath('/[lng]/dashboard/schedule', 'page');
    revalidatePath('/dashboard/tracking');
    revalidatePath('/[lng]/dashboard/tracking', 'page');

    return {
      success: true,
      updatedJobIds: matchingJobIds,
      vehicleLocks: updatedLocks,
    };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to assign vehicle to driver jobs.' };
  }
}

export async function updateJobStatusByDriver(
  jobId: string,
  status: 'scheduled' | 'dispatched' | 'in_progress' | 'completed',
  driverKey?: string | null,
  vehicleId?: string | null
) {
  if (!jobId) return { error: 'Missing Job ID' };

  // public.jobs enforces jobs_status_check: ('scheduled', 'dispatched', 'completed', 'archived')
  const dbStatus: 'scheduled' | 'dispatched' | 'completed' =
    status === 'in_progress' ? 'dispatched' : status;
  const isStartedOrDone = dbStatus === 'dispatched' || dbStatus === 'completed';

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org, role } = await getUserOrganization(user.id);
    if (!org) return { error: 'No organizational profile found.' };

    const admin = createAdminClient();
    const { data: customers } = await admin
      .from('customers')
      .select('id')
      .eq('organization_id', org.id);
    const customerIds = (customers || []).map((c) => c.id);

    const { data: properties } = customerIds.length > 0
      ? await admin.from('properties').select('id').in('customer_id', customerIds)
      : { data: [] };
    const propertyIds = (properties || []).map((p) => p.id);

    const { data: jobRow } = propertyIds.length > 0
      ? await admin
          .from('jobs')
          .select('*, properties(street_address, customers(first_name, last_name, company_name))')
          .eq('id', jobId)
          .in('property_id', propertyIds)
          .maybeSingle()
      : { data: null };

    if (!jobRow) {
      return { error: 'Job not found for this organization.' };
    }

    const normalizedRole = String(role || '').toLowerCase();
    const canManageAnyJob = ['owner', 'admin', 'manager', 'dispatcher', 'supervisor'].includes(normalizedRole);

    const [enriched] = await enrichJobsWithDriverAssignments(org.id, [jobRow]);
    const hasAssignedDriver = Boolean(enriched?.assigned_driver_id || enriched?.assigned_driver_email);
    const selfDriver = {
      key: getDriverKey(user.id, user.email),
      userId: user.id,
      email: normalizeDriverEmail(user.email),
      name: (user.user_metadata as any)?.full_name || user.email || 'Driver',
    };

    if (!canManageAnyJob) {
      const directlyAssigned = Boolean(enriched && driverMatchesJob(selfDriver, enriched));

      let assignedViaHeldVehicle = false;
      if (!directlyAssigned && !hasAssignedDriver && jobRow.truck_id) {
        const [{ data: orgTrucks }, shiftStates] = await Promise.all([
          admin
            .from('trucks')
            .select('id, name, plate_number, assigned_driver_id, driver_name, driver_email')
            .eq('organization_id', org.id)
            .eq('is_active', true),
          loadDriverShiftStates(org.id),
        ]);
        const locks = computeVehicleLocks((orgTrucks || []) as any, shiftStates);
        const lock = locks[jobRow.truck_id];
        assignedViaHeldVehicle = Boolean(lock && isLockOwnedByDriver(lock, selfDriver));
      }

      if (!directlyAssigned && !assignedViaHeldVehicle) {
        return { error: 'You can only update jobs assigned to you or your reserved vehicle.' };
      }
    }

    // Resolve the target driver for stamping and shift auto-start
    const drivers = await getAssignableDrivers(org.id);
    let targetDriver =
      drivers.find((d) => d.userId === user.id || d.email === selfDriver.email) || {
        key: selfDriver.key,
        userId: selfDriver.userId,
        email: selfDriver.email,
        name: selfDriver.name,
        role: normalizedRole || 'driver',
        phone: null,
        status: 'accepted' as const,
      };

    if (canManageAnyJob && driverKey && driverKey.trim()) {
      const matched = drivers.find(
        (d) =>
          d.key === driverKey.trim() ||
          d.userId === driverKey.trim() ||
          d.email === normalizeDriverEmail(driverKey)
      );
      if (matched) targetDriver = matched;
    }

    // If starting a job while Off Duty, require a selected/assigned vehicle before starting the job & shift
    let needsAutoStartShift = false;
    let autoStartVehicleId: string | null = null;
    if (dbStatus === 'dispatched') {
      const currentShifts = await loadDriverShiftStates(org.id);
      const existingShift = currentShifts[targetDriver.key];
      if (!existingShift?.isActive) {
        autoStartVehicleId = (vehicleId || '').trim() || jobRow.truck_id || null;
        if (!autoStartVehicleId) {
          return { error: 'Please select a vehicle before starting a job.' };
        }
        needsAutoStartShift = true;
      }
    }

    // If this was a pre-assigned vehicle job with no driver yet, record the driver once started/completed
    if (!hasAssignedDriver && isStartedOrDone) {
      await saveJobDriverAssignment(org.id, jobId, targetDriver, user.id, user.email);
    }

    const { error } = await admin
      .from('jobs')
      .update({
        status: dbStatus,
        completed_at: dbStatus === 'completed' ? new Date().toISOString() : null,
      })
      .eq('id', jobId);

    if (error) return { error: error.message };

    // Auto-start the driver's shift if they start a job while still Off Duty
    let autoStartedShift = null;
    let updatedLocks = null;
    let updatedShiftHistory = null;
    if (needsAutoStartShift && autoStartVehicleId) {
      try {
        const currentShifts = await loadDriverShiftStates(org.id);
        const { data: orgTrucks } = await admin
          .from('trucks')
          .select('id, name, plate_number, assigned_driver_id, driver_name, driver_email')
          .eq('organization_id', org.id)
          .eq('is_active', true);
        const locks = computeVehicleLocks((orgTrucks || []) as any, currentShifts);
        const lock = locks[autoStartVehicleId];
        if (!lock || isLockOwnedByDriver(lock, targetDriver) || canManageAnyJob) {
          await releaseDriverVehicles(org.id, targetDriver, autoStartVehicleId);
          await admin
            .from('trucks')
            .update({
              assigned_driver_id: targetDriver.userId || null,
              driver_name: targetDriver.name || null,
              driver_email: targetDriver.email || null,
            } as any)
            .eq('id', autoStartVehicleId)
            .eq('organization_id', org.id);
        }

        const shiftResult = await saveDriverShiftAction(
          org.id,
          targetDriver,
          'start',
          user.id,
          user.email,
          autoStartVehicleId
        );
        if (shiftResult.success && shiftResult.shift) {
          autoStartedShift = shiftResult.shift;
          const [{ data: refreshedTrucks }, refreshedShifts, allShiftHistory] = await Promise.all([
            admin
              .from('trucks')
              .select('id, name, plate_number, assigned_driver_id, driver_name, driver_email')
              .eq('organization_id', org.id)
              .eq('is_active', true),
            loadDriverShiftStates(org.id),
            loadDriverShiftHistory(org.id),
          ]);
          updatedLocks = computeVehicleLocks((refreshedTrucks || []) as any, refreshedShifts);
          updatedShiftHistory = canManageAnyJob
            ? allShiftHistory
            : allShiftHistory.filter(
                (entry) =>
                  entry.driverKey === targetDriver.key ||
                  (targetDriver.userId && entry.driverUserId === targetDriver.userId) ||
                  (targetDriver.email && entry.driverEmail === targetDriver.email)
              );
        }
      } catch (autoShiftErr) {
        console.warn('[updateJobStatusByDriver] Auto-start shift warning:', autoShiftErr);
      }
    }

    if (isStartedOrDone) {
      const propRaw = Array.isArray((jobRow as any)?.properties)
        ? (jobRow as any).properties[0]
        : (jobRow as any)?.properties;
      const custRaw = Array.isArray(propRaw?.customers) ? propRaw.customers[0] : propRaw?.customers;
      const customerLabel =
        `${custRaw?.first_name || ''} ${custRaw?.last_name || ''}`.trim() ||
        custRaw?.company_name ||
        propRaw?.street_address ||
        'Customer';
      const jobLabel = jobRow?.job_type || 'Job';
      const statusText = dbStatus === 'completed' ? 'completed' : 'started';

      await notifyOrganizationUsers({
        organizationId: org.id,
        title: dbStatus === 'completed' ? `Job Completed: ${jobLabel}` : `Job In Progress: ${jobLabel}`,
        body: `${jobLabel} for ${customerLabel} was marked ${statusText}.`,
        type: 'job',
        linkUrl: '/dashboard/schedule',
        excludeUserId: user.id,
      }).catch((notifyErr) => {
        console.warn('[updateJobStatusByDriver] Push notification warning:', notifyErr);
      });
    }

    revalidatePath('/dashboard/driver-shift');
    revalidatePath('/[lng]/dashboard/driver-shift', 'page');
    revalidatePath('/dashboard/routing');
    revalidatePath('/[lng]/dashboard/routing', 'page');
    revalidatePath('/dashboard/schedule');
    revalidatePath('/[lng]/dashboard/schedule', 'page');
    revalidatePath('/dashboard/customers/[id]', 'page');
    revalidatePath('/[lng]/dashboard/customers/[id]', 'page');
    return {
      success: true,
      status: dbStatus,
      ...(autoStartedShift ? { shift: autoStartedShift } : {}),
      ...(updatedLocks ? { vehicleLocks: updatedLocks } : {}),
      ...(updatedShiftHistory ? { shiftHistory: updatedShiftHistory } : {}),
    };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to update job status.' };
  }
}

export async function assignDriverToJob(jobId: string, driverKey: string | null) {
  if (!jobId) return { error: 'Missing Job ID.' };

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org, role } = await getUserOrganization(user.id);
    if (!org) return { error: 'No organizational profile found.' };

    const normalizedRole = String(role || '').toLowerCase();
    const canAssign = ['owner', 'admin', 'manager', 'dispatcher', 'supervisor'].includes(normalizedRole);
    if (!canAssign) {
      return { error: 'Only managers or dispatchers can assign drivers to jobs.' };
    }

    const admin = createAdminClient();
    const { data: customers } = await admin
      .from('customers')
      .select('id')
      .eq('organization_id', org.id);
    const customerIds = (customers || []).map((c) => c.id);

    const { data: properties } = customerIds.length > 0
      ? await admin.from('properties').select('id').in('customer_id', customerIds)
      : { data: [] };
    const propertyIds = (properties || []).map((p) => p.id);

    const { data: targetJob } = propertyIds.length > 0
      ? await admin
          .from('jobs')
          .select('id, job_type, scheduled_date, properties(street_address, customers(first_name, last_name, company_name))')
          .eq('id', jobId)
          .in('property_id', propertyIds)
          .maybeSingle()
      : { data: null };

    if (!targetJob) {
      return { error: 'Job not found for this organization.' };
    }

    let matchedDriver = null;
    if (driverKey && driverKey.trim()) {
      const normalizedKey = driverKey.trim();
      const drivers = await getAssignableDrivers(org.id);
      matchedDriver =
        drivers.find(
          (d) =>
            d.key === normalizedKey ||
            d.userId === normalizedKey ||
            d.email === normalizeDriverEmail(normalizedKey)
        ) || null;
      if (!matchedDriver) {
        return { error: 'Selected driver was not found in this organization.' };
      }
    }

    const saveResult = await saveJobDriverAssignment(org.id, jobId, matchedDriver, user.id, user.email);
    if (!saveResult.success) {
      return { error: saveResult.error || 'Failed to assign driver.' };
    }

    // Notify organization / assigned driver if someone else was assigned
    if (matchedDriver && matchedDriver.userId && matchedDriver.userId !== user.id) {
      const propRaw = Array.isArray((targetJob as any)?.properties)
        ? (targetJob as any).properties[0]
        : (targetJob as any)?.properties;
      const custRaw = Array.isArray(propRaw?.customers) ? propRaw.customers[0] : propRaw?.customers;
      const customerLabel =
        `${custRaw?.first_name || ''} ${custRaw?.last_name || ''}`.trim() ||
        custRaw?.company_name ||
        propRaw?.street_address ||
        'Customer';

      await notifyOrganizationUsers({
        organizationId: org.id,
        title: `Job Assigned: ${targetJob.job_type || 'Job'}`,
        body: `${matchedDriver.name} was assigned to ${targetJob.job_type || 'Job'} for ${customerLabel}.`,
        type: 'job',
        linkUrl: '/dashboard/driver-shift',
        excludeUserId: user.id,
      }).catch(() => {});
    }

    revalidatePath('/dashboard/driver-shift');
    revalidatePath('/[lng]/dashboard/driver-shift', 'page');
    revalidatePath('/dashboard/schedule');
    revalidatePath('/[lng]/dashboard/schedule', 'page');
    revalidatePath('/dashboard/routing');
    revalidatePath('/[lng]/dashboard/routing', 'page');
    return {
      success: true,
      driver: matchedDriver,
    };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to assign driver to job.' };
  }
}

export async function setDriverShiftState(
  action: 'start' | 'end',
  driverKey?: string | null,
  vehicleId?: string | null
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org, role } = await getUserOrganization(user.id);
    if (!org) return { error: 'No organizational profile found.' };

    const admin = createAdminClient();
    const normalizedRole = String(role || '').toLowerCase();
    const canManageOthers = ['owner', 'admin', 'manager', 'dispatcher', 'supervisor'].includes(normalizedRole);

    const [drivers, orgTrucksRes, shiftStates] = await Promise.all([
      getAssignableDrivers(org.id),
      admin
        .from('trucks')
        .select('id, name, plate_number, assigned_driver_id, driver_name, driver_email')
        .eq('organization_id', org.id)
        .eq('is_active', true),
      loadDriverShiftStates(org.id),
    ]);

    const orgTrucks = orgTrucksRes.data || [];

    const selfDriver =
      drivers.find((d) => d.userId === user.id || d.email === normalizeDriverEmail(user.email)) || {
        key: getDriverKey(user.id, user.email),
        userId: user.id,
        email: normalizeDriverEmail(user.email),
        name: (user.user_metadata as any)?.full_name || user.email || 'Driver',
      };

    let targetDriver = selfDriver;
    if (canManageOthers && driverKey && driverKey.trim()) {
      const matched = drivers.find(
        (d) =>
          d.key === driverKey.trim() ||
          d.userId === driverKey.trim() ||
          d.email === normalizeDriverEmail(driverKey)
      );
      if (matched) {
        targetDriver = matched;
      }
    }

    const normalizedVehicleId = (vehicleId || '').trim() || null;

    if (action === 'start' && !normalizedVehicleId) {
      return { error: 'Please select a vehicle before starting your shift.' };
    }

    if (action === 'start' && normalizedVehicleId) {
      const currentLocks = computeVehicleLocks(orgTrucks as any, shiftStates);
      const existingLock = currentLocks[normalizedVehicleId];
      if (existingLock && !isLockOwnedByDriver(existingLock, targetDriver) && !canManageOthers) {
        return { error: `This vehicle is currently assigned to ${existingLock.driverName}.` };
      }

      // Reserve the vehicle for this driver while on shift
      await releaseDriverVehicles(org.id, targetDriver, normalizedVehicleId);
      try {
        await admin
          .from('trucks')
          .update({
            assigned_driver_id: targetDriver.userId || null,
            driver_name: targetDriver.name || null,
            driver_email: targetDriver.email || null,
          } as any)
          .eq('id', normalizedVehicleId)
          .eq('organization_id', org.id);
      } catch {
        // Optional columns may not exist
      }
    }

    const result = await saveDriverShiftAction(
      org.id,
      targetDriver,
      action,
      user.id,
      user.email,
      action === 'start' ? normalizedVehicleId : null
    );
    if (!result.success) {
      return { error: result.error || 'Failed to update shift status.' };
    }

    // Auto-release any vehicle held by this driver when they end their shift
    if (action === 'end') {
      await releaseDriverVehicles(org.id, targetDriver);
    }

    const [{ data: refreshedTrucks }, refreshedShifts, allShiftHistory] = await Promise.all([
      admin
        .from('trucks')
        .select('id, name, plate_number, assigned_driver_id, driver_name, driver_email')
        .eq('organization_id', org.id)
        .eq('is_active', true),
      loadDriverShiftStates(org.id),
      loadDriverShiftHistory(org.id),
    ]);

    const updatedLocks = computeVehicleLocks((refreshedTrucks || []) as any, refreshedShifts);
    const scopedShiftHistory = canManageOthers
      ? allShiftHistory
      : allShiftHistory.filter(
          (entry) =>
            entry.driverKey === targetDriver.key ||
            (targetDriver.userId && entry.driverUserId === targetDriver.userId) ||
            (targetDriver.email && entry.driverEmail === targetDriver.email)
        );

    revalidatePath('/dashboard/driver-shift');
    revalidatePath('/[lng]/dashboard/driver-shift', 'page');
    revalidatePath('/dashboard/routing');
    revalidatePath('/[lng]/dashboard/routing', 'page');
    revalidatePath('/dashboard/schedule');
    revalidatePath('/[lng]/dashboard/schedule', 'page');
    revalidatePath('/dashboard/tracking');
    revalidatePath('/[lng]/dashboard/tracking', 'page');
    return {
      success: true,
      shift: result.shift,
      vehicleLocks: updatedLocks,
      shiftHistory: scopedShiftHistory,
    };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to update shift status.' };
  }
}

export async function syncVehicleRouteOrder(
  truckRoutes: Record<string, string[]>,
  unassignedJobIds?: string[]
) {
  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org } = await getUserOrganization(user.id);
    if (!org) return { error: 'No organizational profile found.' };

    const updatePromises: Promise<any>[] = [];

    Object.entries(truckRoutes).forEach(([truckId, jobIds]) => {
      jobIds.forEach((jobId, index) => {
        updatePromises.push(
          (async () => {
            const { error } = await supabase
              .from('jobs')
              .update({
                truck_id: truckId,
                route_order: index + 1,
              })
              .eq('id', jobId);

            if (error && error.message?.includes('route_order')) {
              await supabase
                .from('jobs')
                .update({ truck_id: truckId })
                .eq('id', jobId);
            }
          })()
        );
      });
    });

    if (unassignedJobIds && unassignedJobIds.length > 0) {
      updatePromises.push(
        (async () => {
          const { error } = await supabase
            .from('jobs')
            .update({
              truck_id: null,
              route_order: null,
            })
            .in('id', unassignedJobIds);

          if (error && error.message?.includes('route_order')) {
            await supabase
              .from('jobs')
              .update({ truck_id: null })
              .in('id', unassignedJobIds);
          }
        })()
      );
    }

    await Promise.all(updatePromises);

    revalidatePath('/dashboard/routing');
    revalidatePath('/[lng]/dashboard/routing', 'page');
    revalidatePath('/dashboard/schedule');
    revalidatePath('/[lng]/dashboard/schedule', 'page');
    revalidatePath('/dashboard/driver-shift');
    revalidatePath('/[lng]/dashboard/driver-shift', 'page');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to sync route order.' };
  }
}

export async function updateJobScheduleDetails(
  jobId: string,
  scheduledDate: string,
  truckId: string | null,
  options?: {
    isRecurring?: boolean;
    recurrenceIntervalDays?: number | null;
    autoChargeEnabled?: boolean;
    subcontractorId?: string | null;
    subcontractorPayAmount?: number | null;
    assignedDriverKey?: string | null;
  }
) {
  if (!jobId || !scheduledDate) return { error: 'Missing scheduling parameters.' };

  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org } = await getUserOrganization(user.id);
    if (!org) return { error: 'No organizational profile found.' };

    const { data: customers } = await supabase
      .from('customers')
      .select('id')
      .eq('organization_id', org.id);

    const customerIds = (customers || []).map((customer) => customer.id);
    if (customerIds.length === 0) {
      return { error: 'No customers found for this organization.' };
    }

    const { data: properties } = await supabase
      .from('properties')
      .select('id')
      .in('customer_id', customerIds);

    const propertyIds = (properties || []).map((property) => property.id);
    if (propertyIds.length === 0) {
      return { error: 'No properties found for this organization.' };
    }

    const { data: targetJob } = await supabase
      .from('jobs')
      .select('id')
      .eq('id', jobId)
      .in('property_id', propertyIds)
      .maybeSingle();

    if (!targetJob) {
      return { error: 'Job not found for this organization.' };
    }

    const normalizedIsRecurring = Boolean(options?.isRecurring);
    const requestedInterval = Number(options?.recurrenceIntervalDays || 0);
    const normalizedRecurrenceIntervalDays = normalizedIsRecurring
      ? (Number.isFinite(requestedInterval) && requestedInterval > 0 ? Math.floor(requestedInterval) : null)
      : null;
    const normalizedAutoChargeEnabled = normalizedIsRecurring ? Boolean(options?.autoChargeEnabled) : false;

    if (normalizedIsRecurring && !normalizedRecurrenceIntervalDays) {
      return { error: 'Recurring jobs require a valid recurrence interval.' };
    }

    const { error } = await supabase
      .from('jobs')
      .update({
        scheduled_date: scheduledDate,
        truck_id: truckId || null,
        subcontractor_id: options?.subcontractorId !== undefined ? options.subcontractorId : undefined,
        subcontractor_pay_amount: options?.subcontractorPayAmount !== undefined ? (Number(options.subcontractorPayAmount) >= 0 ? Number(options.subcontractorPayAmount) : 0) : undefined,
        is_recurring: normalizedIsRecurring,
        recurrence_interval_days: normalizedRecurrenceIntervalDays,
        auto_charge_enabled: normalizedAutoChargeEnabled,
      })
      .eq('id', jobId);

    if (error) return { error: error.message };

    if (options?.assignedDriverKey !== undefined) {
      const normalizedKey = (options.assignedDriverKey || '').trim();
      let matchedDriver = null;
      if (normalizedKey) {
        const assignable = await getAssignableDrivers(org.id);
        matchedDriver =
          assignable.find(
            (d) =>
              d.key === normalizedKey ||
              d.userId === normalizedKey ||
              d.email === normalizeDriverEmail(normalizedKey)
          ) || null;
      }
      await saveJobDriverAssignment(org.id, jobId, matchedDriver, user.id, user.email);
    }

    revalidatePath('/dashboard/schedule');
    revalidatePath('/[lng]/dashboard/schedule', 'page');
    revalidatePath('/dashboard/routing');
    revalidatePath('/[lng]/dashboard/routing', 'page');
    revalidatePath('/dashboard/driver-shift');
    revalidatePath('/[lng]/dashboard/driver-shift', 'page');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to update schedule details.' };
  }
}

export async function completeJob(
  jobId: string,
  completionData?: {
    photoUrls?: string[];
    uploadedPhotos?: SyncPhotoInput[];
    notes?: string;
    completionDate?: string;
    attachments?: Array<{ filename: string; content: Buffer }>;
  }
) {
  if (!jobId) return { error: 'Missing Job ID' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: org } = await supabase
    .from('organizations')
    .select('id, name, slogan, logo_url, subscription_status, stripe_account_id, stripe_account_charges_enabled, stripe_account_payouts_enabled, invoice_tax_rate_percent, invoice_currency_code, document_email_header_color, default_labor_cost, default_materials_markup')
    .eq('id', user ? (await getUserOrganization(user.id)).organization?.id ?? '' : '')
    .single();

  const organizationName = org?.name?.trim() || 'Prado ERP';
  const organizationSlogan = org?.slogan?.trim() || '';
  const organizationLogoUrl = org?.logo_url?.trim() || '';
  const documentEmailHeaderColor = normalizeDocumentEmailHeaderColor(org?.document_email_header_color);

  if (!org?.id) {
    return { error: 'No organizational profile found.' };
  }

  const adminClient = createAdminClient();

  // Verify the job belongs to this organization
  const { data: orgCustomers } = await adminClient
    .from('customers')
    .select('id')
    .eq('organization_id', org.id);
  const orgCustomerIds = (orgCustomers || []).map((c) => c.id);
  const { data: orgProperties } = orgCustomerIds.length > 0
    ? await adminClient.from('properties').select('id').in('customer_id', orgCustomerIds)
    : { data: [] };
  const orgPropertyIds = (orgProperties || []).map((p) => p.id);

  // 1. Fetch job details AND include nested customer profile information for email delivery
  const { data: job, error: fetchError } = orgPropertyIds.length > 0
    ? await adminClient
        .from('jobs')
        .select('*, properties(customer_id, street_address, customers(id, first_name, last_name, email, company_name, autopay_enabled, stripe_payment_customer_id, stripe_default_payment_method_id))')
        .eq('id', jobId)
        .in('property_id', orgPropertyIds)
        .single()
    : { data: null, error: { message: 'Job not found' } as any };

  if (fetchError || !job) {
    return { error: fetchError?.message || 'Job not found' };
  }

  const requestedCompletionDate = completionData?.completionDate?.trim();
  let completedAt = new Date().toISOString();
  if (requestedCompletionDate) {
    const parsedCompletionDate = new Date(`${requestedCompletionDate}T12:00:00.000Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(requestedCompletionDate) ||
      Number.isNaN(parsedCompletionDate.getTime()) ||
      parsedCompletionDate.toISOString().slice(0, 10) !== requestedCompletionDate
    ) {
      return { error: 'Invalid completion date.' };
    }
    completedAt = parsedCompletionDate.toISOString();
  }

  // 2. Update the job status to 'completed' with optional photos and notes (via adminClient so driver-role users don't hit RLS update blocks)
  const updatePayload: Record<string, any> = {
    status: 'completed',
    completed_at: completedAt,
  };
  if (completionData?.photoUrls && completionData.photoUrls.length > 0) {
    updatePayload.completion_photos = completionData.photoUrls;
  }
  if (completionData?.notes) {
    updatePayload.completion_notes = completionData.notes;
  }

  const { error: updateError } = await adminClient
    .from('jobs')
    .update(updatePayload)
    .eq('id', jobId);

  if (updateError) {
    // Keep completion status and date when optional photo or notes columns are unavailable.
    const { error: retryError } = await adminClient
      .from('jobs')
      .update({
        status: 'completed',
        completed_at: updatePayload.completed_at,
      })
      .eq('id', jobId);
    if (retryError) {
      return {
        error: `Failed to save the Job completion date. Apply the completed_at migration and try again: ${retryError.message}`,
      };
    }
    if (completionData?.photoUrls && completionData.photoUrls.length > 0) {
      return {
        error: `The Job was marked completed, but its photos could not be saved. Apply the completion photos migration and try again: ${updateError.message}`,
      };
    }
    console.warn('Job completion photos or notes were not saved:', updateError.message);
  }

  // If this was a pre-assigned vehicle job with no driver recorded yet, stamp the completing user so it remains in their Done tab
  if (user) {
    try {
      const [enrichedJob] = await enrichJobsWithDriverAssignments(org.id, [job]);
      if (enrichedJob && !enrichedJob.assigned_driver_id && !enrichedJob.assigned_driver_email) {
        const assignable = await getAssignableDrivers(org.id);
        const matched =
          assignable.find(
            (d) => d.userId === user.id || d.email === normalizeDriverEmail(user.email)
          ) || {
            key: getDriverKey(user.id, user.email),
            userId: user.id,
            email: normalizeDriverEmail(user.email),
            name: (user.user_metadata as any)?.full_name || user.email || 'Driver',
            role: 'driver',
            phone: null,
            status: 'accepted' as const,
          };
        await saveJobDriverAssignment(org.id, jobId, matched, user.id, user.email);
      }
    } catch {
      // Non-blocking
    }
  }

  // 2a. Sync uploaded job completion photos into Customer's Job Photos folder
  if (completionData?.uploadedPhotos && completionData.uploadedPhotos.length > 0) {
    const jobCustomerId = job.properties?.customer_id || job.properties?.customers?.id || null;
    if (jobCustomerId) {
      try {
        const adminClient = createAdminClient();
        const folderDateSuffix = job.scheduled_date ? ` (${job.scheduled_date})` : '';
        const jobFolderName = `${job.job_type || 'Completed Job'}${folderDateSuffix}`;
        await syncUploadedPhotosToCustomerGallery(adminClient, {
          organizationId: org.id,
          customerId: jobCustomerId,
          userId: user?.id || org.id,
          jobId: job.id,
          jobFolderName,
          photos: completionData.uploadedPhotos.map((photo) => ({
            ...photo,
            caption: completionData.notes?.trim() || photo.caption || null,
          })),
        });
        revalidatePath(`/dashboard/customers/${jobCustomerId}`);
        revalidatePath(`/[lng]/dashboard/customers/${jobCustomerId}`);
      } catch (gallerySyncErr) {
        console.warn('Failed to sync job completion photos to customer gallery:', gallerySyncErr);
      }
    }
  }

  // 2b. Automatically log Subcontractor Payout expense if applicable
  if (job.subcontractor_pay_amount && Number(job.subcontractor_pay_amount) > 0) {
    try {
      const { data: existingExpense } = await supabase
        .from('expenses')
        .select('id')
        .eq('job_id', job.id)
        .in('category', ['Subcontractor', 'Subcontractor Payout'])
        .maybeSingle();

      if (!existingExpense) {
        let vendorName = 'Subcontractor';
        if (job.subcontractor_id) {
          const { data: subProfile } = await supabase
            .from('user_profiles')
            .select('first_name, last_name')
            .eq('user_id', job.subcontractor_id)
            .maybeSingle();

          if (subProfile?.first_name || subProfile?.last_name) {
            vendorName = `${subProfile.first_name || ''} ${subProfile.last_name || ''}`.trim();
          }
        }

        const expenseDate = new Date().toISOString().split('T')[0];
        const payAmount = Number(job.subcontractor_pay_amount);

        const { data: expenseRecord } = await supabase
          .from('expenses')
          .insert([
            {
              expense_date: expenseDate,
              category: 'Subcontractor',
              amount: payAmount,
              vendor: vendorName,
              description: `Subcontractor payout for Job (${job.job_type})`,
              job_id: job.id,
              organization_id: org.id,
            },
          ])
          .select('id')
          .single();

        if (expenseRecord?.id) {
          await enqueueXeroExpenseBill({
            organizationId: org.id,
            expenseId: expenseRecord.id,
            vendorName,
            expenseDate,
            reference: `Job Payout - ${job.job_type}`,
            description: `Subcontractor payout for Job (${job.job_type})`,
            amount: payAmount,
          });
        }
      }
    } catch (expErr) {
      console.error('Failed to log automated subcontractor payout expense:', expErr);
    }
  }

  // 2c. Automatically log Labor & Materials costs from the linked Quote into the Expense Ledger
  await logQuoteCostsToExpensesOnJobCompletion({
    supabase,
    organizationId: org.id,
    job,
    defaultLaborCost: Number((org as any)?.default_labor_cost ?? 45),
    defaultMaterialsMarkup: Number((org as any)?.default_materials_markup ?? 30),
  });
  revalidatePath('/dashboard/expense-ledger');
  revalidatePath('/[lng]/dashboard/expense-ledger');
  if (false) {
    {
    }
  }

  const recurrenceIntervalDays = Number(job.recurrence_interval_days || 0);
  if (Boolean(job.is_recurring) && recurrenceIntervalDays > 0) {
    const nextScheduledDate = addDaysToIsoDate(job.scheduled_date, recurrenceIntervalDays);

    if (nextScheduledDate) {
      const { data: existingNextJob } = await supabase
        .from('jobs')
        .select('id')
        .eq('recurring_source_job_id', job.id)
        .eq('scheduled_date', nextScheduledDate)
        .maybeSingle();

      if (!existingNextJob) {
        await supabase
          .from('jobs')
          .insert([
            {
              property_id: job.property_id,
              scheduled_date: nextScheduledDate,
              job_type: job.job_type,
              cost_amount: Number(job.cost_amount || 0),
              notes: job.notes || null,
              status: 'scheduled',
              truck_id: null,
              service_id: job.service_id || null,
              is_recurring: true,
              recurrence_interval_days: recurrenceIntervalDays,
              auto_charge_enabled: Boolean(job.auto_charge_enabled),
              recurring_source_job_id: job.id,
            },
          ]);
      }
    }
  }

  // 3. Bookkeeping Automation: Auto-generate the customer invoice
  const jobTotalCost = Number(job.cost_amount || 0);
  const taxRatePercent = normalizeInvoiceTaxRatePercent(org?.invoice_tax_rate_percent);
  const invoiceCurrencyCode = normalizeCurrencyCode(org?.invoice_currency_code);

  if (!job.properties) {
    return { error: 'Job properties not found' };
  }
  const customerId = job.properties.customer_id;
  const customerMeta = (job.properties as any).customers;

  // Check if prior invoices (such as deposit invoice) exist for this job
  let priorInvoices: any[] | null = null;
  try {
    const { data: pInvoices, error: pInvErr } = await supabase
      .from('invoices')
      .select('id, total_amount, tax_amount, status')
      .eq('job_id', job.id);
    if (!pInvErr && pInvoices) {
      priorInvoices = pInvoices;
    }
  } catch {
    // job_id column might be pending migration
  }

  const totalPriorInvoicedBase = (priorInvoices || []).reduce((sum, inv) => {
    const invTotal = Number(inv.total_amount || 0);
    const invTax = Number(inv.tax_amount || 0);
    return sum + Math.max(0, invTotal - invTax);
  }, 0);

  const hasPriorInvoices = Boolean(priorInvoices && priorInvoices.length > 0 && totalPriorInvoicedBase > 0);
  const cost = hasPriorInvoices
    ? Math.max(0, parseFloat((jobTotalCost - totalPriorInvoicedBase).toFixed(2)))
    : jobTotalCost;

  const estimatedTax = parseFloat((cost * (taxRatePercent / 100)).toFixed(2));
  const total = parseFloat((cost + estimatedTax).toFixed(2));

  // If the job was already 100% invoiced beforehand (e.g. 100% deposit), skip creating duplicate invoice
  if (hasPriorInvoices && total <= 0) {
    revalidatePath('/dashboard/jobs');
    revalidatePath('/dashboard/invoices-ledger');
    return { success: true };
  }

  // Set the invoice due date to today (due immediately upon completion)
  const todayStr = new Date().toISOString().split('T')[0];
  const invoiceNumber = await reserveDocumentNumber(supabase, org.id, 'invoice');

  const invoiceType = hasPriorInvoices ? 'final' : 'standard';
  const invoiceNotes = hasPriorInvoices ? `Saldo Final - ${job.job_type}` : null;

  const invoiceInsertPayload: Record<string, any> = {
    organization_id: org.id,
    customer_id: customerId,
    invoice_number: invoiceNumber,
    due_date: todayStr,
    status: 'unpaid',
    total_amount: total,
    tax_amount: estimatedTax,
    currency_code: invoiceCurrencyCode,
    job_id: job.id,
    invoice_type: invoiceType,
    notes: invoiceNotes,
  };

  let { data: invoiceRecord, error: invoiceError } = await supabase
    .from('invoices')
    .insert([invoiceInsertPayload])
    .select('id, invoice_number')
    .single();

  if (invoiceError && (invoiceError.message?.includes('schema cache') || invoiceError.message?.includes('column'))) {
    delete invoiceInsertPayload.job_id;
    delete invoiceInsertPayload.invoice_type;
    delete invoiceInsertPayload.notes;
    const retry = await supabase
      .from('invoices')
      .insert([invoiceInsertPayload])
      .select('id, invoice_number')
      .single();
    invoiceRecord = retry.data;
    invoiceError = retry.error;
  }

  if (invoiceError || !invoiceRecord) return { error: invoiceError?.message || 'Failed to create invoice.' };

  const customerDisplayName = `${customerMeta?.first_name || ''} ${customerMeta?.last_name || ''}`.trim() || customerMeta?.company_name || 'Prado Customer';

  let paymentUrl: string | null = null;
  let stripeCheckoutSessionId: string | null = null;
  let invoiceWasAutoCharged = false;

  if (
    org?.id &&
    canUseOnlineInvoicePayments(org?.subscription_status) &&
    org?.stripe_account_id &&
    org?.stripe_account_charges_enabled &&
    org?.stripe_account_payouts_enabled &&
    customerMeta?.email
  ) {
    try {
      if (
        Boolean(job.auto_charge_enabled) &&
        Boolean(customerMeta?.autopay_enabled) &&
        customerMeta?.stripe_payment_customer_id &&
        customerMeta?.stripe_default_payment_method_id &&
        Number(total || 0) > 0
      ) {
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
        const paymentIntent = await stripe.paymentIntents.create({
          amount: Math.round(Number(total || 0) * 100),
          currency: toStripeCurrency(invoiceCurrencyCode),
          customer: customerMeta.stripe_payment_customer_id,
          payment_method: customerMeta.stripe_default_payment_method_id,
          off_session: true,
          confirm: true,
          description: `Prado invoice ${invoiceRecord.id} - ${job.job_type}`,
          transfer_data: {
            destination: org.stripe_account_id,
          },
          metadata: {
            platform: 'prado',
            source: 'prado_invoice_autopay',
            invoiceId: invoiceRecord.id,
            organizationId: org.id,
            customerId,
          },
        });

        if (paymentIntent.status === 'succeeded') {
          invoiceWasAutoCharged = true;
          await supabase
            .from('invoices')
            .update({
              status: 'paid',
              stripe_payment_status: 'paid',
              paid_at: new Date().toISOString(),
            })
            .eq('id', invoiceRecord.id);
        }
      }

      if (!invoiceWasAutoCharged) {
        const paymentSession = await createInvoiceCheckoutSession({
          invoiceId: invoiceRecord.id,
          organizationId: org.id,
          customerId,
          stripeAccountId: org.stripe_account_id,
          customerEmail: customerMeta.email,
          customerName: customerDisplayName,
          serviceName: job.job_type,
          baseAmount: Number(cost || 0),
          taxAmount: Number(estimatedTax || 0),
          taxRatePercent,
          currencyCode: invoiceCurrencyCode,
          totalAmount: Number(total || 0),
          enableAutopayIfPossible: Boolean(job.auto_charge_enabled),
        });

        paymentUrl = paymentSession?.paymentUrl || null;
        stripeCheckoutSessionId = paymentSession?.sessionId || null;
      }
    } catch (paymentErr) {
      console.error('⚠️ Invoice created, but Stripe payment link generation failed:', paymentErr);
    }
  }

  if (!invoiceWasAutoCharged && (paymentUrl || stripeCheckoutSessionId)) {
    const { error: paymentUpdateError } = await supabase
      .from('invoices')
      .update({
        stripe_payment_url: paymentUrl,
        stripe_checkout_session_id: stripeCheckoutSessionId,
        stripe_payment_status: 'open',
      })
      .eq('id', invoiceRecord.id);

    if (paymentUpdateError) {
      console.error('⚠️ Failed to persist Stripe payment metadata on invoice:', paymentUpdateError.message);
    }
  }

  // Queue accounting sync immediately only when no Stripe checkout session exists.
  // For online payments, sync is triggered after successful payment from the Stripe webhook.
  if (org?.id && invoiceRecord?.id && !stripeCheckoutSessionId) {
    const queueResult = await enqueueXeroCompletedJobInvoice({
      organizationId: org.id,
      customerName: customerDisplayName,
      customerEmail: customerMeta?.email || null,
      jobType: job.job_type,
      invoiceId: invoiceRecord.id,
      invoiceNumber: invoiceRecord.invoice_number,
      dueDate: todayStr,
      baseAmount: Number(cost || 0),
      taxAmount: Number(estimatedTax || 0),
      taxRatePercent,
      currencyCode: invoiceCurrencyCode,
    });

    if (!queueResult.success) {
      console.error('Xero queue warning (invoice kept in Prado):', queueResult.error);
    }

    // QBO sync (fire-and-forget, non-blocking)
    syncInvoiceToQBO({
      organizationId: org.id,
      customerName: customerDisplayName,
      customerEmail: customerMeta?.email || null,
      jobType: job.job_type,
      invoiceNumber: invoiceRecord.invoice_number,
      dueDate: todayStr,
      baseAmount: Number(cost || 0),
      taxAmount: Number(estimatedTax || 0),
      taxRatePercent,
      currencyCode: invoiceCurrencyCode,
    }).catch((err) => console.error('QBO sync warning (invoice kept in Prado):', err));
  }

  // 4. EMAIL AUTOMATION ENGINE: Dispatches invoice instantly via Resend if email is verified
  if (customerMeta?.email) {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const fromAddress = getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: organizationName });
    const replyToAddress = user?.email || process.env.RESEND_REPLY_TO_EMAIL || undefined;
    const customerDisplayName = `${customerMeta.first_name || ''} ${customerMeta.last_name || ''}`.trim() || customerMeta.company_name || 'Valued Customer';
    const formattedInvoiceNumber = formatDocumentNumber('invoice', invoiceRecord.invoice_number);
    const invoiceHtml = await render(
      InvoiceEmail({
        customerName: customerDisplayName,
        serviceName: job.job_type,
        dueDate: todayStr,
        baseAmount: cost,
        taxAmount: estimatedTax,
        taxRatePercent,
        currencyCode: invoiceCurrencyCode,
        totalAmount: total,
        invoiceNumber: invoiceRecord.invoice_number,
        paymentUrl: paymentUrl || undefined,
        organizationName,
        organizationSlogan,
        organizationLogoUrl,
        headerColor: documentEmailHeaderColor,
      })
    );

    try {
      await resend.emails.send({
        from: fromAddress,
        to: customerMeta.email,
        replyTo: replyToAddress,
        subject: formattedInvoiceNumber
          ? `${organizationName} Invoice ${formattedInvoiceNumber}`
          : `Invoice for Completed Service - ${job.job_type}`,
        html: invoiceHtml,
      });

      const address = (job.properties as any)?.street_address ?? null;
      const completedHtml = await render(
        JobCompletedEmail({
          customerName: customerDisplayName,
          jobType: job.job_type,
          completedDate: todayStr,
          address,
          baseAmount: cost,
          taxAmount: estimatedTax,
          taxRatePercent,
          currencyCode: invoiceCurrencyCode,
          totalAmount: total,
          organizationName,
          organizationSlogan,
          organizationLogoUrl,
          headerColor: documentEmailHeaderColor,
          photos: completionData?.photoUrls,
          completionNotes: completionData?.notes,
        })
      );
      await resend.emails.send({
        from: fromAddress,
        to: customerMeta.email,
        replyTo: replyToAddress,
        subject: `Service Completed: ${job.job_type}`,
        html: completedHtml,
        attachments:
          completionData?.attachments && completionData.attachments.length > 0
            ? completionData.attachments
            : undefined,
      });
    } catch (emailErr) {
      console.error('⚠️ Invoice recorded in database, but Resend pipe failed to deliver message:', emailErr);
    }
  }

  // Notify organization users of completed job (in-app bell + Web Push)
  const completedCustomerRaw = (job.properties as any)?.customers;
  const completedCustomer = Array.isArray(completedCustomerRaw)
    ? completedCustomerRaw[0]
    : completedCustomerRaw;
  const completedCustomerLabel =
    `${completedCustomer?.first_name || ''} ${completedCustomer?.last_name || ''}`.trim() ||
    completedCustomer?.company_name ||
    'Customer';
  await notifyOrganizationUsers({
    organizationId: org.id,
    title: `Job Completed: ${job.job_type}`,
    body: `${job.job_type} for ${completedCustomerLabel} has been marked completed.`,
    type: 'job',
    linkUrl: completedCustomer?.id
      ? `/dashboard/customers/${completedCustomer.id}?tab=jobs-log`
      : '/dashboard/schedule',
    excludeUserId: user?.id || null,
  }).catch((notifyErr) => {
    console.warn('[completeJob] Push notification warning:', notifyErr);
  });

  revalidatePath('/');
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/schedule');
  revalidatePath('/[lng]/dashboard/schedule', 'page');
  revalidatePath('/dashboard/routing');
  revalidatePath('/[lng]/dashboard/routing', 'page');
  revalidatePath('/dashboard/driver-shift');
  revalidatePath('/[lng]/dashboard/driver-shift', 'page');
  revalidatePath('/dashboard/print-reports');
  revalidatePath('/dashboard/customers/[id]', 'page');
  revalidatePath('/[lng]/dashboard/customers/[id]', 'page');
  return { success: true };
}

export async function completeJobWithPhotos(formData: FormData) {
  const jobId = formData.get('jobId') as string;
  if (!jobId) return { error: 'Missing Job ID' };

  const notes = (formData.get('notes') as string) || '';
  const completionDate = (formData.get('completionDate') as string) || '';
  const photoFiles = formData.getAll('photos') as File[];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: 'Unauthorized' };

  const { organization: org } = await getUserOrganization(user.id);
  const orgId = org?.id;
  const adminClient = createAdminClient();
  const bucket = process.env.SUPABASE_JOB_PHOTOS_BUCKET || 'job-photos';

  // Ensure storage bucket exists
  try {
    const { data: buckets } = await adminClient.storage.listBuckets();
    const bucketExists = buckets?.some((b) => b.name === bucket);
    if (!bucketExists) {
      await adminClient.storage.createBucket(bucket, {
        public: true,
        fileSizeLimit: 10485760, // 10MB
      });
    }
  } catch (bucketErr) {
    console.warn('Storage bucket check notice:', bucketErr);
  }

  const photoUrls: string[] = [];
  const uploadedPhotos: SyncPhotoInput[] = [];
  const attachments: Array<{ filename: string; content: Buffer }> = [];
  let photoUploadFailed = false;

  for (let i = 0; i < photoFiles.length; i++) {
    const file = photoFiles[i];
    if (!(file instanceof File) || file.size === 0) continue;

    const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const cleanFileName = `completion-${Date.now()}-${i + 1}.${extension}`;
    const objectPath = `${orgId || 'org'}/${jobId}/${cleanFileName}`;

    try {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const { error: uploadError } = await adminClient.storage
        .from(bucket)
        .upload(objectPath, buffer, {
          contentType: file.type || 'image/jpeg',
          cacheControl: '3600',
          upsert: true,
        });

      if (!uploadError) {
        const { data: publicData } = adminClient.storage.from(bucket).getPublicUrl(objectPath);
        if (publicData?.publicUrl) {
          photoUrls.push(publicData.publicUrl);
          uploadedPhotos.push({
            storagePath: objectPath,
            publicUrl: publicData.publicUrl,
            fileName: file.name || cleanFileName,
            fileSizeBytes: file.size,
            mimeType: file.type || 'image/jpeg',
          });
        }
        attachments.push({
          filename: `Completed-Job-${cleanFileName}`,
          content: buffer,
        });
      } else {
        photoUploadFailed = true;
        console.error(`Upload error for photo ${i}:`, uploadError.message);
      }
    } catch (err) {
      photoUploadFailed = true;
      console.error(`Error processing photo ${i}:`, err);
    }
  }

  if (photoUploadFailed || photoUrls.length !== photoFiles.filter((file) => file instanceof File && file.size > 0).length) {
    return { error: 'One or more photos could not be uploaded. The Job was not marked completed; please try again.' };
  }

  return await completeJob(jobId, {
    photoUrls,
    uploadedPhotos,
    notes,
    completionDate,
    attachments,
  });
}

export async function createExpense(formData: FormData) {
  const expenseDate = formData.get('expenseDate') as string;
  const category = formData.get('category') as string;
  const amount = parseFloat(formData.get('amount') as string || '0');
  const vendor = formData.get('vendor') as string;
  const description = formData.get('description') as string;
  const jobIdRaw = formData.get('jobId');
  const jobId = typeof jobIdRaw === 'string' && jobIdRaw.trim().length > 0 ? jobIdRaw.trim() : null;

  if (!expenseDate || !category || amount <= 0) {
    return { error: 'Missing or invalid expense parameters' };
  }

  const supabase = await createClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Unauthorized operational execution.' };

  const { data: org } = await supabase
    .from('organizations')
    .select('id')
    .eq('owner_id', user.id)
    .single();

  if (!org) return { error: 'No organizational profile found.' };

  if (jobId) {
    const { data: job, error: jobError } = await supabase
      .from('jobs')
      .select('id, property_id')
      .eq('id', jobId)
      .single();

    if (jobError || !job) {
      return { error: 'Selected job is invalid.' };
    }

    const { data: property, error: propertyError } = await supabase
      .from('properties')
      .select('customer_id')
      .eq('id', job.property_id)
      .single();

    if (propertyError || !property) {
      return { error: 'Selected job is invalid.' };
    }

    const { data: customer, error: customerError } = await supabase
      .from('customers')
      .select('organization_id')
      .eq('id', property.customer_id)
      .single();

    if (customerError || !customer || customer.organization_id !== org.id) {
      return { error: 'Selected job does not belong to your organization.' };
    }
  }

  const { data: expenseRecord, error } = await supabase
    .from('expenses')
    .insert([
      {
        expense_date: expenseDate,
        category,
        amount,
        vendor,
        description,
        job_id: jobId,
        organization_id: org.id
      }
    ])
    .select('id')
    .single();

  if (error) return { error: error.message };

  // Queue expense sync to Xero for batched processing.
  if (org?.id && expenseRecord?.id) {
    const queueResult = await enqueueXeroExpenseBill({
      organizationId: org.id,
      expenseId: expenseRecord.id,
      vendorName: vendor || 'Unknown Vendor',
      expenseDate,
      reference: `Prado Expense - ${category}`,
      description: description || category,
      amount,
    });

    if (!queueResult.success) {
      console.error('Xero queue warning (expense kept in Prado):', queueResult.error);
    }
  }

  revalidatePath('/');
  return { success: true };
}

export async function createCustomer(formData: FormData) {
  const firstName = (formData.get('firstName') as string)?.trim();
  const lastName = (formData.get('lastName') as string)?.trim();
  const companyName = (formData.get('companyName') as string)?.trim() || '';
  const email = (formData.get('email') as string)?.trim() || '';
  const phone = (formData.get('phone') as string)?.trim() || '';
  const billingAddress = (formData.get('billingAddress') as string)?.trim() || '';
  const organizationId = formData.get('organizationId') as string;

  const sameAsBilling = formData.get('sameAsBilling') === 'true';
  const jobSiteStreetAddress = (formData.get('jobSiteStreetAddress') as string)?.trim() || '';
  const jobSiteCity = (formData.get('jobSiteCity') as string)?.trim() || '';
  const jobSiteState = (formData.get('jobSiteState') as string)?.trim() || '';
  const jobSiteZipCode = (formData.get('jobSiteZipCode') as string)?.trim() || '';
  const jobSiteNotes = (formData.get('jobSiteNotes') as string)?.trim() || null;
  const rawJobSiteLat = formData.get('jobSiteLatitude') as string | null;
  const rawJobSiteLng = formData.get('jobSiteLongitude') as string | null;

  if (!firstName || !lastName || !organizationId) {
    return { error: 'Missing required customer fields' };
  }

  const supabaseAdmin = createAdminClient();
  const { data: insertedCustomers, error } = await supabaseAdmin
    .from('customers')
    .insert([
      {
        first_name: firstName,
        last_name: lastName,
        company_name: companyName || null,
        email: email || null,
        phone: phone || null,
        billing_address: billingAddress || null,
        organization_id: organizationId
      }
    ])
    .select('id');

  if (error) {
    console.error("Supabase Insertion Error details:", error.message);
    return { error: error.message };
  }

  const createdCustomerId = insertedCustomers?.[0]?.id;
  const effectiveJobSiteStreet = sameAsBilling
    ? (jobSiteStreetAddress || billingAddress)
    : jobSiteStreetAddress;

  if (createdCustomerId && effectiveJobSiteStreet) {
    try {
      let street = effectiveJobSiteStreet;
      let city = jobSiteCity;
      let state = jobSiteState;
      let zipCode = jobSiteZipCode;

      if (sameAsBilling && !city && !state && !zipCode && billingAddress.includes(',')) {
        const parts = billingAddress.split(',').map((p) => p.trim()).filter(Boolean);
        if (parts.length >= 2) {
          street = parts[0];
          city = parts[1] || '';
          if (parts[2]) {
            const stateZipMatch = parts[2].match(/^([A-Za-z\s]+?)(?:\s+(\d{5}(?:-\d{4})?))?$/);
            if (stateZipMatch) {
              state = stateZipMatch[1]?.trim() || '';
              zipCode = stateZipMatch[2]?.trim() || '';
            } else {
              state = parts[2];
            }
          }
        }
      }

      const parsedLat = rawJobSiteLat ? Number(rawJobSiteLat) : null;
      const parsedLng = rawJobSiteLng ? Number(rawJobSiteLng) : null;
      let latitude: number | null = parsedLat !== null && !Number.isNaN(parsedLat) ? parsedLat : null;
      let longitude: number | null = parsedLng !== null && !Number.isNaN(parsedLng) ? parsedLng : null;

      if (latitude === null || longitude === null) {
        const fullAddressString = [street, city, [state, zipCode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        const geocoded = await geocodeAddressServer(fullAddressString);
        latitude = geocoded.latitude;
        longitude = geocoded.longitude;
      }

      const { error: propInsertErr } = await supabaseAdmin
        .from('properties')
        .insert([
          {
            customer_id: createdCustomerId,
            street_address: street,
            city: city || '',
            state: state || '',
            zip_code: zipCode || '',
            service_notes: jobSiteNotes,
            latitude,
            longitude,
          },
        ]);

      if (propInsertErr) {
        console.error('Failed to insert initial job site property:', propInsertErr.message);
      }
    } catch (propErr) {
      console.error('Error creating initial job site property:', propErr);
    }
  }

  // Dispatch Automated Welcome Email if customer email & Resend API Key are present
  if (email && email.trim() && process.env.RESEND_API_KEY) {
    try {
      const { data: org } = await supabaseAdmin
        .from('organizations')
        .select('id, name, slogan, logo_url, document_email_header_color, owner_id')
        .eq('id', organizationId)
        .maybeSingle();

      const organizationName = org?.name?.trim() || 'Prado Systems';
      const organizationSlogan = org?.slogan?.trim() || '';
      const organizationLogoUrl = org?.logo_url?.trim() || '';
      const headerColor = org?.document_email_header_color || '#009966';

      let organizationReplyToEmail: string | null = null;
      if (org?.owner_id) {
        const { data: ownerAuthIndex } = await supabaseAdmin
          .from('user_auth_index')
          .select('email')
          .eq('user_id', org.owner_id)
          .maybeSingle();
        organizationReplyToEmail = ownerAuthIndex?.email || null;
      }

      const customerDisplayName = `${firstName} ${lastName}`.trim();
      const emailHtml = await render(
        WelcomeCustomerEmail({
          customerName: customerDisplayName,
          organizationName,
          organizationSlogan,
          organizationLogoUrl,
          headerColor,
          companyName: companyName || null,
          contactEmail: organizationReplyToEmail,
          contactPhone: phone || null,
        })
      );

      const resend = new Resend(process.env.RESEND_API_KEY);
      const fromAddress = getResendFromAddress({
        email: process.env.RESEND_FROM_EMAIL,
        displayName: organizationName,
      });

      const subject = `Welcome to ${organizationName}!`;
      const sendResult = await resend.emails.send({
        from: fromAddress,
        to: email.trim(),
        subject,
        html: emailHtml,
        replyTo: organizationReplyToEmail || process.env.RESEND_REPLY_TO_EMAIL || undefined,
      });

      const customerId = insertedCustomers?.[0]?.id;
      if (customerId && !sendResult.error) {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        const sentByUserId = user?.id || org?.owner_id;

        if (sentByUserId) {
          await supabaseAdmin.from('customer_email_logs').insert([
            {
              organization_id: organizationId,
              customer_id: customerId,
              sent_by_user_id: sentByUserId,
              to_email: email.trim(),
              subject,
              body_preview: `Automated welcome email dispatched to ${customerDisplayName}`,
              context: 'welcome_email',
            },
          ]);
        }
      }
    } catch (welcomeEmailErr) {
      console.error('⚠️ Customer created, but automated welcome email failed:', welcomeEmailErr);
    }
  }

  revalidatePath('/');
  return { success: true };
}

export async function updateCustomer(customerId: string, formData: FormData) {
  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { data: org } = await supabase
      .from('organizations')
      .select('id')
      .eq('owner_id', user.id)
      .single();
    if (!org) return { error: 'No organizational profile found.' };

    const firstName = formData.get('firstName') as string;
    const lastName = formData.get('lastName') as string;
    const companyName = formData.get('companyName') as string || null;
    const email = formData.get('email') as string || null;
    const phone = formData.get('phone') as string || null;
    const billingAddress = formData.get('billingAddress') as string || null;

    if (!firstName || !lastName) return { error: 'Missing required fields.' };

    const { error } = await supabase
      .from('customers')
      .update({
        first_name: firstName,
        last_name: lastName,
        company_name: companyName,
        email: email,
        phone: phone,
        billing_address: billingAddress
      })
      .eq('id', customerId)
      .eq('organization_id', org.id);

    if (error) return { error: error.message };

    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to update customer.' };
  }
}

export async function deleteCustomer(customerId: string) {
  if (!customerId) return { error: 'Customer ID required' };

  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org, role } = await getUserOrganization(user.id);
    if (!org) return { error: 'No organizational profile found.' };

    const canAccessCustomers = await hasDashboardModuleAccess(org.id, role, 'customers');
    if (!canAccessCustomers) return { error: 'Access denied for customers module.' };

    const supabaseAdmin = createAdminClient();

    // Verify customer exists and belongs to this organization
    const { data: customer, error: customerFetchErr } = await supabaseAdmin
      .from('customers')
      .select('id, organization_id')
      .eq('id', customerId)
      .eq('organization_id', org.id)
      .single();

    if (customerFetchErr || !customer) {
      return { error: 'Customer not found or unauthorized.' };
    }

    // 1. Identify all properties (service sites) belonging to this customer
    const { data: properties } = await supabaseAdmin
      .from('properties')
      .select('id')
      .eq('customer_id', customerId);

    const propertyIds = (properties || []).map((p) => p.id);

    // 2. Identify all jobs linked to these properties
    if (propertyIds.length > 0) {
      const { data: jobs } = await supabaseAdmin
        .from('jobs')
        .select('id')
        .in('property_id', propertyIds);

      const jobIds = (jobs || []).map((j) => j.id);

      if (jobIds.length > 0) {
        // Break any recurring job circular references before deleting
        await supabaseAdmin
          .from('jobs')
          .update({ recurring_source_job_id: null })
          .in('recurring_source_job_id', jobIds);

        // Detach job from expenses so expense records are preserved
        await supabaseAdmin
          .from('expenses')
          .update({ job_id: null })
          .in('job_id', jobIds);

        // Delete jobs
        const { error: deleteJobsErr } = await supabaseAdmin
          .from('jobs')
          .delete()
          .in('id', jobIds);

        if (deleteJobsErr) {
          return { error: `Failed to delete associated jobs: ${deleteJobsErr.message}` };
        }
      }

      // Delete properties (service sites)
      const { error: deletePropsErr } = await supabaseAdmin
        .from('properties')
        .delete()
        .in('id', propertyIds);

      if (deletePropsErr) {
        return { error: `Failed to delete customer service sites: ${deletePropsErr.message}` };
      }
    }

    // 3. Delete estimates (quotes)
    const { error: deleteEstimatesErr } = await supabaseAdmin
      .from('estimates')
      .delete()
      .eq('customer_id', customerId);

    if (deleteEstimatesErr) {
      return { error: `Failed to delete customer quotes: ${deleteEstimatesErr.message}` };
    }

    // 4. Delete invoices
    const { error: deleteInvoicesErr } = await supabaseAdmin
      .from('invoices')
      .delete()
      .eq('customer_id', customerId);

    if (deleteInvoicesErr) {
      return { error: `Failed to delete customer invoices: ${deleteInvoicesErr.message}` };
    }

    // 5. Delete customer email logs
    await supabaseAdmin
      .from('customer_email_logs')
      .delete()
      .eq('customer_id', customerId);

    // 6. Delete the customer
    const { error: deleteCustomerErr } = await supabaseAdmin
      .from('customers')
      .delete()
      .eq('id', customerId)
      .eq('organization_id', org.id);

    if (deleteCustomerErr) {
      return { error: `Failed to delete customer: ${deleteCustomerErr.message}` };
    }

    revalidatePath('/dashboard/customers');
    revalidatePath('/[lng]/dashboard/customers');
    revalidatePath('/dashboard/invoices-ledger');
    revalidatePath('/[lng]/dashboard/invoices-ledger');
    revalidatePath('/dashboard/estimates');
    revalidatePath('/[lng]/dashboard/estimates');
    revalidatePath('/dashboard/schedule');
    revalidatePath('/[lng]/dashboard/schedule');
    revalidatePath('/dashboard');
    revalidatePath('/', 'layout');

    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to delete customer.' };
  }
}

export async function createProperty(customerId: string, formData: FormData) {
  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const streetAddress = formData.get('streetAddress') as string;
    const city = formData.get('city') as string;
    const state = formData.get('state') as string;
    const zipCode = formData.get('zipCode') as string;
    const serviceNotes = formData.get('serviceNotes') as string || null;

    if (!streetAddress || !city || !state || !zipCode) {
      return { error: 'Missing required address fields.' };
    }

    const rawLat = formData.get('latitude') as string | null;
    const rawLng = formData.get('longitude') as string | null;
    const parsedLat = rawLat ? Number(rawLat) : null;
    const parsedLng = rawLng ? Number(rawLng) : null;

    let latitude: number | null = (parsedLat !== null && !isNaN(parsedLat)) ? parsedLat : null;
    let longitude: number | null = (parsedLng !== null && !isNaN(parsedLng)) ? parsedLng : null;

    if (latitude === null || longitude === null) {
      const fullAddressString = `${streetAddress}, ${city}, ${state} ${zipCode}`;
      const geocoded = await geocodeAddressServer(fullAddressString);
      latitude = geocoded.latitude;
      longitude = geocoded.longitude;
    }

    const supabaseAdmin = createAdminClient();
    const { error: insertError } = await supabaseAdmin
      .from('properties')
      .insert([
        {
          street_address: streetAddress,
          city,
          state,
          zip_code: zipCode,
          service_notes: serviceNotes,
          customer_id: customerId,
          latitude: latitude,   
          longitude: longitude  
        }
      ]);

    if (insertError) {
      console.error("PROPERTY CRITICAL REJECTION:", insertError.message);
      return { error: insertError.message };
    }

    revalidatePath(`/customers/${customerId}`);
    revalidatePath('/'); 
    return { success: true };
  } catch (err: unknown) {
    console.error("PROPERTY FATAL EXCEPTION:", err);
    return { error: (err as Error)?.message || 'Failed to register service site.' };
  }
}

export async function archiveJob(jobId: string) {
  if (!jobId) return { error: 'Missing Job ID' };

  const supabase = await createClient();
  const { data: job } = await supabase
    .from('jobs')
    .select('status')
    .eq('id', jobId)
    .maybeSingle();

  const { error } = await supabase
    .from('jobs')
    .update({
      status: 'archived',
      previous_status: job?.status || null,
    })
    .eq('id', jobId);

  if (error) return { error: error.message };

  revalidatePath('/');
  return { success: true };
}

export async function restoreJob(jobId: string) {
  if (!jobId) return { error: 'Missing Job ID' };

  const supabase = await createClient();
  const { data: job } = await supabase
    .from('jobs')
    .select('previous_status')
    .eq('id', jobId)
    .maybeSingle();

  const restoredStatus = job?.previous_status || 'scheduled';
  const { error } = await supabase
    .from('jobs')
    .update({
      status: restoredStatus,
      previous_status: null,
    })
    .eq('id', jobId);

  if (error) return { error: error.message };

  revalidatePath('/');
  return { success: true };
}

export async function deleteProperty(propertyId: string, customerId: string) {
  if (!propertyId) return { error: 'Missing Property ID' };

  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { error } = await supabase
      .from('properties')
      .delete()
      .eq('id', propertyId);

    if (error) return { error: error.message };

    revalidatePath(`/customers/${customerId}`);
    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to remove service site.' };
  }
}

export async function markInvoiceAsPaid(invoiceId: string, customerId: string) {
  if (!invoiceId) return { error: 'Missing Invoice ID' };

  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { error } = await supabase
      .from('invoices')
      .update({ status: 'paid' })
      .eq('id', invoiceId);

    if (error) return { error: error.message };

    const { data: invoice } = await supabase
      .from('invoices')
      .select('id, invoice_number, due_date, total_amount, currency_code, organization_id, customers(first_name, last_name, company_name, email)')
      .eq('id', invoiceId)
      .limit(1)
      .maybeSingle();

    const customer = invoice?.customers as {
      first_name?: string | null;
      last_name?: string | null;
      company_name?: string | null;
      email?: string | null;
    } | null;

    if (customer?.email) {
      const { data: org } = invoice?.organization_id
        ? await supabase
            .from('organizations')
            .select('name, slogan, logo_url')
            .eq('id', invoice.organization_id)
            .limit(1)
            .maybeSingle()
        : { data: null as { name?: string | null; slogan?: string | null; logo_url?: string | null } | null };

      const organizationName = org?.name?.trim() || 'Prado ERP';
      const organizationSlogan = org?.slogan?.trim() || '';
      const organizationLogoUrl = org?.logo_url?.trim() || '';
      const customerDisplayName = `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.company_name || 'Valued Customer';
      const paidDate = new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

      try {
        const resend = new Resend(process.env.RESEND_API_KEY);
        const fromAddress = getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: organizationName });
        const replyToAddress = user?.email || process.env.RESEND_REPLY_TO_EMAIL || undefined;
        const paidHtml = await render(
          InvoicePaidEmail({
            customerName: customerDisplayName,
            invoiceId: formatDocumentNumber('invoice', invoice?.invoice_number) || invoice?.id || invoiceId,
            paidDate,
            totalPaid: Number(invoice?.total_amount || 0),
            currencyCode: invoice?.currency_code || 'USD',
            organizationName,
            organizationSlogan,
            organizationLogoUrl,
          })
        );

        await resend.emails.send({
          from: fromAddress,
          to: customer.email,
          replyTo: replyToAddress,
          subject: `${organizationName} Payment Received: Invoice ${formatDocumentNumber('invoice', invoice?.invoice_number) || invoice?.id || invoiceId}`,
          html: paidHtml,
        });
      } catch (emailErr) {
        console.error('Invoice marked paid manually, but paid-receipt email failed:', emailErr);
      }
    }

    revalidatePath(`/dashboard/customers/${customerId}`);
    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to update invoice status.' };
  }
}

export async function updateInvoice(
  invoiceId: string,
  payload: {
    dueDate: string;
    totalAmount: number;
    taxAmount: number;
    notes?: string | null;
    invoiceType?: 'standard' | 'deposit' | 'final' | string;
    sendUpdatedEmail?: boolean;
  }
) {
  if (!invoiceId) return { error: 'Missing Invoice ID.' };

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: defaultOrg } = await getUserOrganization(user.id);
    const adminClient = createAdminClient();

    const { data: invoice, error: invoiceFetchError } = await adminClient
      .from('invoices')
      .select(`
        *,
        customers (
          id,
          first_name,
          last_name,
          company_name,
          email,
          organization_id
        ),
        jobs (
          id,
          job_type,
          cost_amount
        )
      `)
      .eq('id', invoiceId)
      .maybeSingle();

    if (invoiceFetchError || !invoice) {
      return { error: 'Invoice not found.' };
    }

    const customerMeta = invoice.customers as {
      id?: string;
      first_name?: string | null;
      last_name?: string | null;
      company_name?: string | null;
      email?: string | null;
      organization_id?: string | null;
    } | null;

    const targetOrgId = invoice.organization_id || customerMeta?.organization_id || defaultOrg?.id;
    let org = defaultOrg;

    if (targetOrgId && org?.id !== targetOrgId) {
      const access = await verifyUserOrganizationAccess(user.id, targetOrgId);
      if (!access.authorized) {
        return { error: 'Forbidden.' };
      }
      org = access.organization || defaultOrg;
    }

    if ((invoice.status || '').toLowerCase() === 'paid') {
      return { error: 'Paid invoices cannot be edited directly.' };
    }

    const totalAmount = Number(payload.totalAmount || 0);
    const taxAmount = Number(payload.taxAmount || 0);
    const baseAmount = Math.max(0, parseFloat((totalAmount - taxAmount).toFixed(2)));
    const dueDate = payload.dueDate || invoice.due_date;
    const notes = payload.notes !== undefined ? payload.notes : invoice.notes;
    const invoiceType = payload.invoiceType || invoice.invoice_type || 'standard';
    const invoiceCurrencyCode = normalizeCurrencyCode(invoice.currency_code || org?.invoice_currency_code);
    const taxRatePercent = normalizeInvoiceTaxRatePercent(org?.invoice_tax_rate_percent);

    const customerDisplayName =
      `${customerMeta?.first_name || ''} ${customerMeta?.last_name || ''}`.trim() ||
      customerMeta?.company_name ||
      'Prado Customer';
    const serviceName = (invoice.jobs as any)?.job_type || notes || 'Service Invoice';

    let paymentUrl = invoice.stripe_payment_url;
    let stripeCheckoutSessionId = invoice.stripe_checkout_session_id;

    if (
      org?.id &&
      canUseOnlineInvoicePayments(org?.subscription_status) &&
      org?.stripe_account_id &&
      org?.stripe_account_charges_enabled &&
      org?.stripe_account_payouts_enabled &&
      customerMeta?.email
    ) {
      try {
        if (stripeCheckoutSessionId && process.env.STRIPE_SECRET_KEY) {
          try {
            const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
            await stripe.checkout.sessions.expire(stripeCheckoutSessionId);
          } catch {
            // Ignore if already expired
          }
        }

        const paymentSession = await createInvoiceCheckoutSession({
          invoiceId: invoice.id,
          organizationId: org.id,
          customerId: invoice.customer_id,
          stripeAccountId: org.stripe_account_id,
          customerEmail: customerMeta.email,
          customerName: customerDisplayName,
          serviceName,
          baseAmount,
          taxAmount,
          taxRatePercent,
          currencyCode: invoiceCurrencyCode,
          totalAmount,
          enableAutopayIfPossible: false,
        });

        paymentUrl = paymentSession?.paymentUrl || null;
        stripeCheckoutSessionId = paymentSession?.sessionId || null;
      } catch (paymentErr) {
        console.error('Failed to regenerate Stripe link for updated invoice:', paymentErr);
      }
    }

    const updateInvoiceData: Record<string, any> = {
      due_date: dueDate,
      total_amount: totalAmount,
      tax_amount: taxAmount,
      stripe_payment_url: paymentUrl,
      stripe_checkout_session_id: stripeCheckoutSessionId,
    };
    if (notes !== undefined) updateInvoiceData.notes = notes || null;
    if (invoiceType) updateInvoiceData.invoice_type = invoiceType;

    let { error: updateError } = await adminClient
      .from('invoices')
      .update(updateInvoiceData)
      .eq('id', invoice.id);

    if (updateError && (updateError.message?.includes('schema cache') || updateError.message?.includes('column'))) {
      delete updateInvoiceData.notes;
      delete updateInvoiceData.invoice_type;
      const retry = await adminClient
        .from('invoices')
        .update(updateInvoiceData)
        .eq('id', invoice.id);
      updateError = retry.error;
    }

    if (updateError) {
      return { error: updateError.message };
    }

    // Optional: send updated email notification to customer
    if (payload.sendUpdatedEmail && customerMeta?.email) {
      try {
        const resend = new Resend(process.env.RESEND_API_KEY);
        const organizationName = org?.name?.trim() || 'Prado ERP';
        const organizationSlogan = org?.slogan?.trim() || '';
        const organizationLogoUrl = org?.logo_url?.trim() || '';
        const documentEmailHeaderColor = normalizeDocumentEmailHeaderColor(org?.document_email_header_color);
        const fromAddress = getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: organizationName });
        const replyToAddress = user?.email || process.env.RESEND_REPLY_TO_EMAIL || undefined;
        const formattedInvoiceNumber = formatDocumentNumber('invoice', invoice.invoice_number);

        const invoiceHtml = await render(
          InvoiceEmail({
            customerName: customerDisplayName,
            serviceName,
            dueDate,
            baseAmount,
            taxAmount,
            taxRatePercent,
            currencyCode: invoiceCurrencyCode,
            totalAmount,
            invoiceNumber: invoice.invoice_number,
            paymentUrl: paymentUrl || undefined,
            organizationName,
            organizationSlogan,
            organizationLogoUrl,
            headerColor: documentEmailHeaderColor,
            notes: notes !== undefined ? (notes || undefined) : (invoice.notes || undefined),
            photos: (invoice as any).photos || undefined,
          })
        );

        await resend.emails.send({
          from: fromAddress,
          to: customerMeta.email,
          replyTo: replyToAddress,
          subject: formattedInvoiceNumber
            ? `${organizationName} Invoice ${formattedInvoiceNumber} (Updated)`
            : `Updated Invoice - ${serviceName}`,
          html: invoiceHtml,
        });
      } catch (emailErr) {
        console.error('Invoice updated, but re-sending email failed:', emailErr);
      }
    }

    revalidatePath('/dashboard/invoices-ledger');
    revalidatePath(`/dashboard/customers/${invoice.customer_id}`);
    revalidatePath('/dashboard');

    return {
      success: true,
      invoice: {
        id: invoice.id,
        due_date: dueDate,
        total_amount: totalAmount,
        tax_amount: taxAmount,
        notes: notes || null,
        invoice_type: invoiceType,
        stripe_payment_url: paymentUrl,
      },
    };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to update invoice.' };
  }
}

export async function resendInvoiceEmail(invoiceId: string) {
  if (!invoiceId) return { error: 'Missing Invoice ID.' };

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: defaultOrg } = await getUserOrganization(user.id);
    const adminClient = createAdminClient();

    const { data: invoice, error: invoiceFetchError } = await adminClient
      .from('invoices')
      .select(`
        id,
        organization_id,
        customer_id,
        job_id,
        invoice_number,
        due_date,
        tax_amount,
        total_amount,
        currency_code,
        status,
        stripe_payment_url,
        notes,
        photos,
        customers (
          id,
          first_name,
          last_name,
          company_name,
          email,
          organization_id
        ),
        jobs (
          id,
          job_type
        )
      `)
      .eq('id', invoiceId)
      .maybeSingle();

    if (invoiceFetchError || !invoice) {
      return { error: 'Invoice not found.' };
    }

    const customerMeta = invoice.customers as {
      id?: string;
      first_name?: string | null;
      last_name?: string | null;
      company_name?: string | null;
      email?: string | null;
      organization_id?: string | null;
    } | null;

    if (!customerMeta?.email) {
      return { error: 'Customer does not have an email address configured.' };
    }

    const targetOrgId = invoice.organization_id || customerMeta?.organization_id || defaultOrg?.id;
    let org = defaultOrg;

    if (targetOrgId && org?.id !== targetOrgId) {
      const access = await verifyUserOrganizationAccess(user.id, targetOrgId);
      if (!access.authorized) {
        return { error: 'Forbidden.' };
      }
      org = access.organization || defaultOrg;
    }

    const resend = new Resend(process.env.RESEND_API_KEY);
    const organizationName = org?.name?.trim() || 'Prado ERP';
    const organizationSlogan = org?.slogan?.trim() || '';
    const organizationLogoUrl = org?.logo_url?.trim() || '';
    const documentEmailHeaderColor = normalizeDocumentEmailHeaderColor(org?.document_email_header_color);
    const fromAddress = getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: organizationName });
    const replyToAddress = user?.email || process.env.RESEND_REPLY_TO_EMAIL || undefined;
    const customerDisplayName =
      `${customerMeta.first_name || ''} ${customerMeta.last_name || ''}`.trim() ||
      customerMeta.company_name ||
      'Valued Customer';
    const formattedInvoiceNumber = formatDocumentNumber('invoice', invoice.invoice_number);
    const totalAmount = Number(invoice.total_amount || 0);
    const taxAmount = Number(invoice.tax_amount || 0);
    const baseAmount = Math.max(0, parseFloat((totalAmount - taxAmount).toFixed(2)));
    const taxRatePercent = normalizeInvoiceTaxRatePercent(org?.invoice_tax_rate_percent);
    const serviceName = (invoice.jobs as any)?.job_type || invoice.notes || 'Service Invoice';

    const invoiceHtml = await render(
      InvoiceEmail({
        customerName: customerDisplayName,
        serviceName,
        dueDate: invoice.due_date,
        baseAmount,
        taxAmount,
        taxRatePercent,
        currencyCode: normalizeCurrencyCode(invoice.currency_code || org?.invoice_currency_code),
        totalAmount,
        invoiceNumber: invoice.invoice_number,
        paymentUrl: invoice.stripe_payment_url || undefined,
        organizationName,
        organizationSlogan,
        organizationLogoUrl,
        headerColor: documentEmailHeaderColor,
        notes: invoice.notes || undefined,
        photos: (invoice as any).photos || undefined,
      })
    );

    await resend.emails.send({
      from: fromAddress,
      to: customerMeta.email,
      replyTo: replyToAddress,
      subject: formattedInvoiceNumber
        ? `${organizationName} Invoice ${formattedInvoiceNumber}`
        : `Invoice for Service - ${serviceName}`,
      html: invoiceHtml,
    });

    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to send invoice email.' };
  }
}

export async function sendInvoiceOverdueReminderAction(invoiceId: string) {
  if (!invoiceId) return { error: 'Missing Invoice ID.' };

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: defaultOrg } = await getUserOrganization(user.id);
    const adminClient = createAdminClient();

    const { data: invoice } = await adminClient
      .from('invoices')
      .select('organization_id')
      .eq('id', invoiceId)
      .maybeSingle();

    if (!invoice) return { error: 'Invoice not found.' };

    if (invoice.organization_id && defaultOrg?.id !== invoice.organization_id) {
      const access = await verifyUserOrganizationAccess(user.id, invoice.organization_id);
      if (!access.authorized) {
        return { error: 'Forbidden.' };
      }
    }

    const { sendInvoiceOverdueReminder } = await import('@/lib/invoiceReminders');
    const result = await sendInvoiceOverdueReminder(invoiceId, { force: true });

    if (!result.success) {
      return { error: result.error || 'Failed to send reminder.' };
    }

    revalidatePath('/dashboard/invoices-ledger');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to send invoice reminder.' };
  }
}

export async function triggerOverdueRemindersForWorkspaceAction() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org } = await getUserOrganization(user.id);
    if (!org) return { error: 'Organization not found.' };

    const { processOverdueInvoiceReminders } = await import('@/lib/invoiceReminders');
    const result = await processOverdueInvoiceReminders({
      organizationId: org.id,
      minDaysBetweenReminders: 1,
    });

    revalidatePath('/dashboard/invoices-ledger');
    return {
      success: true,
      totalOverdue: result.totalOverdue,
      remindersSent: result.remindersSent,
      skippedRecentlyReminded: result.skippedRecentlyReminded,
      skippedNoEmail: result.skippedNoEmail,
      errors: result.errors,
    };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to trigger overdue reminders.' };
  }
}

export async function createDepositInvoiceForJob(
  jobId: string,
  depositPercentage: number = 50
) {
  if (!jobId) return { error: 'Missing Job ID.' };
  if (depositPercentage <= 0 || depositPercentage >= 100) {
    return { error: 'Deposit percentage must be between 1 and 99%.' };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: defaultOrg } = await getUserOrganization(user.id);
    const adminClient = createAdminClient();

    const { data: job, error: jobError } = await supabase
      .from('jobs')
      .select('id, job_type, cost_amount, property_id, properties(customer_id, customers(id, first_name, last_name, company_name, email, organization_id))')
      .eq('id', jobId)
      .maybeSingle();

    if (jobError || !job) {
      return { error: 'Job not found.' };
    }

    const customerMeta = (job.properties as any)?.customers;
    const customerId = (job.properties as any)?.customer_id;
    if (!customerId) {
      return { error: 'Customer not found for this job.' };
    }

    // Check if deposit invoice already exists
    const { data: existingDeposits } = await adminClient
      .from('invoices')
      .select('id')
      .eq('job_id', jobId)
      .eq('invoice_type', 'deposit');

    if (existingDeposits && existingDeposits.length > 0) {
      return { error: 'A deposit invoice already exists for this job.' };
    }

    const targetOrgId = (customerMeta as any)?.organization_id || defaultOrg?.id;
    let org = defaultOrg;
    if (targetOrgId && org?.id !== targetOrgId) {
      const access = await verifyUserOrganizationAccess(user.id, targetOrgId);
      if (!access.authorized) {
        return { error: 'Forbidden.' };
      }
      org = access.organization || defaultOrg;
    }

    if (!org) return { error: 'Organization not found.' };

    const jobCost = Number(job.cost_amount || 0);
    const depositBase = parseFloat((jobCost * (depositPercentage / 100)).toFixed(2));
    const taxRatePercent = normalizeInvoiceTaxRatePercent(org.invoice_tax_rate_percent);
    const depositTax = parseFloat((depositBase * (taxRatePercent / 100)).toFixed(2));
    const depositTotal = parseFloat((depositBase + depositTax).toFixed(2));
    const currencyCode = normalizeCurrencyCode(org.invoice_currency_code);
    const todayStr = new Date().toISOString().split('T')[0];

    const invoiceNumber = await reserveDocumentNumber(supabase, org.id, 'invoice');

    const depositInsertPayload: Record<string, any> = {
      organization_id: org.id,
      customer_id: customerId,
      invoice_number: invoiceNumber,
      due_date: todayStr,
      status: 'unpaid',
      total_amount: depositTotal,
      tax_amount: depositTax,
      currency_code: currencyCode,
      job_id: job.id,
      invoice_type: 'deposit',
      notes: `Anticipo ${depositPercentage}% - ${job.job_type}`,
    };

    let { data: invoiceRecord, error: invError } = await adminClient
      .from('invoices')
      .insert([depositInsertPayload])
      .select('id, invoice_number')
      .single();

    if (invError && (invError.message?.includes('schema cache') || invError.message?.includes('column'))) {
      delete depositInsertPayload.job_id;
      delete depositInsertPayload.invoice_type;
      delete depositInsertPayload.notes;
      const retry = await adminClient
        .from('invoices')
        .insert([depositInsertPayload])
        .select('id, invoice_number')
        .single();
      invoiceRecord = retry.data;
      invError = retry.error;
    }

    if (invError || !invoiceRecord) {
      return { error: invError?.message || 'Failed to create deposit invoice.' };
    }

    // Generate Stripe payment link if enabled
    let paymentUrl: string | null = null;
    let stripeSessionId: string | null = null;
    const customerDisplayName =
      `${customerMeta?.first_name || ''} ${customerMeta?.last_name || ''}`.trim() ||
      customerMeta?.company_name ||
      'Prado Customer';

    if (
      org.id &&
      canUseOnlineInvoicePayments(org.subscription_status) &&
      org.stripe_account_id &&
      org.stripe_account_charges_enabled &&
      org.stripe_account_payouts_enabled &&
      customerMeta?.email
    ) {
      try {
        const session = await createInvoiceCheckoutSession({
          invoiceId: invoiceRecord.id,
          organizationId: org.id,
          customerId,
          stripeAccountId: org.stripe_account_id,
          customerEmail: customerMeta.email,
          customerName: customerDisplayName,
          serviceName: `Anticipo ${depositPercentage}% - ${job.job_type}`,
          baseAmount: depositBase,
          taxAmount: depositTax,
          taxRatePercent,
          currencyCode,
          totalAmount: depositTotal,
          enableAutopayIfPossible: false,
        });

        paymentUrl = session?.paymentUrl || null;
        stripeSessionId = session?.sessionId || null;

        if (paymentUrl || stripeSessionId) {
          await adminClient
            .from('invoices')
            .update({
              stripe_payment_url: paymentUrl,
              stripe_checkout_session_id: stripeSessionId,
              stripe_payment_status: 'open',
            })
            .eq('id', invoiceRecord.id);
        }
      } catch (stripeErr) {
        console.error('Failed to create Stripe link for deposit invoice:', stripeErr);
      }
    }

    // Send email to customer
    if (customerMeta?.email) {
      try {
        const resend = new Resend(process.env.RESEND_API_KEY);
        const organizationName = org.name?.trim() || 'Prado ERP';
        const fromAddress = getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: organizationName });
        const replyToAddress = user.email || process.env.RESEND_REPLY_TO_EMAIL || undefined;
        const formattedInvNum = formatDocumentNumber('invoice', invoiceRecord.invoice_number);

        const html = await render(
          InvoiceEmail({
            customerName: customerDisplayName,
            serviceName: `Anticipo (${depositPercentage}%) - ${job.job_type}`,
            dueDate: todayStr,
            baseAmount: depositBase,
            taxAmount: depositTax,
            taxRatePercent,
            currencyCode,
            totalAmount: depositTotal,
            invoiceNumber: invoiceRecord.invoice_number,
            paymentUrl: paymentUrl || undefined,
            organizationName,
            organizationSlogan: org.slogan?.trim() || '',
            organizationLogoUrl: org.logo_url?.trim() || '',
            headerColor: normalizeDocumentEmailHeaderColor(org.document_email_header_color),
          })
        );

        await resend.emails.send({
          from: fromAddress,
          to: customerMeta.email,
          replyTo: replyToAddress,
          subject: formattedInvNum
            ? `${organizationName} Factura de Anticipo ${formattedInvNum} (${depositPercentage}%)`
            : `Factura de Anticipo (${depositPercentage}%) - ${job.job_type}`,
          html,
        });
      } catch (emailErr) {
        console.error('Failed to send deposit invoice email:', emailErr);
      }
    }

    revalidatePath('/dashboard/jobs');
    revalidatePath('/dashboard/invoices-ledger');
    revalidatePath(`/dashboard/customers/${customerId}`);
    return { success: true, invoiceId: invoiceRecord.id };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to create deposit invoice.' };
  }
}

export async function createStandaloneInvoice(formData: FormData) {
  const customerId = (formData.get('customerId') as string)?.trim();
  if (!customerId) return { error: 'Customer is required' };

  const jobId = (formData.get('jobId') as string)?.trim() || null;
  const rawLineItemsJson = (formData.get('lineItems') as string)?.trim() || '';
  let parsedLineItems: Array<{ name: string; price: number; quantity: number; subtitle?: string }> = [];
  if (rawLineItemsJson) {
    try {
      const candidate = JSON.parse(rawLineItemsJson);
      if (Array.isArray(candidate)) {
        parsedLineItems = candidate
          .map((item) => {
            const name = typeof item?.name === 'string' ? item.name.trim() : '';
            const price = Number(item?.price);
            const quantity = Number(item?.quantity);
            const subtitle = typeof item?.subtitle === 'string' && item.subtitle.trim() ? item.subtitle.trim() : undefined;
            if (!name || !Number.isFinite(price) || price < 0) return null;
            return {
              name,
              price: parseFloat(price.toFixed(2)),
              quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
              ...(subtitle ? { subtitle } : {}),
            };
          })
          .filter((item): item is { name: string; price: number; quantity: number; subtitle?: string } => item !== null);
      }
    } catch {
      parsedLineItems = [];
    }
  }

  const derivedServiceName =
    parsedLineItems.length > 0
      ? parsedLineItems.map((item) => item.name).join(', ')
      : 'General Service';
  const serviceName = (formData.get('serviceName') as string)?.trim() || derivedServiceName;
  const lineItemsSubtotal =
    parsedLineItems.length > 0
      ? parseFloat(
          parsedLineItems.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)
        )
      : 0;
  const rawBaseInput = parseFloat((formData.get('baseAmount') as string) || '0');
  const rawBase = lineItemsSubtotal > 0 ? lineItemsSubtotal : rawBaseInput;
  const rawTaxRate = parseFloat((formData.get('taxRatePercent') as string) || '0');
  const dueDate = (formData.get('dueDate') as string)?.trim() || new Date().toISOString().split('T')[0];
  const invoiceType = (formData.get('invoiceType') as string)?.trim() || 'standard';
  const notes = (formData.get('notes') as string)?.trim() || '';
  const sendEmail = formData.get('sendEmail') !== 'false';
  const photoFiles = formData.getAll('photos') as File[];

  if (rawBase <= 0) {
    return { error: 'Base amount must be greater than zero.' };
  }

  try {
    // 1. Auth & Organization check
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: defaultOrg } = await getUserOrganization(user.id);
    const adminClient = createAdminClient();

    // 2. Customer check & Org authorization
    const { data: customer, error: customerErr } = await adminClient
      .from('customers')
      .select('id, first_name, last_name, company_name, email, organization_id')
      .eq('id', customerId)
      .single();

    if (customerErr || !customer) {
      return { error: 'Selected customer could not be found.' };
    }

    const targetOrgId = customer.organization_id || defaultOrg?.id;
    let org = defaultOrg;
    if (targetOrgId && org?.id !== targetOrgId) {
      const access = await verifyUserOrganizationAccess(user.id, targetOrgId);
      if (!access.authorized) return { error: 'Forbidden.' };
      org = access.organization || defaultOrg;
    }
    if (!org?.id) return { error: 'No organizational profile found.' };

    // 3. Tax & total calculation
    const taxRatePercent = Number.isFinite(rawTaxRate) && rawTaxRate >= 0
      ? rawTaxRate
      : normalizeInvoiceTaxRatePercent(org.invoice_tax_rate_percent);
    const taxAmount = parseFloat((rawBase * (taxRatePercent / 100)).toFixed(2));
    const totalAmount = parseFloat((rawBase + taxAmount).toFixed(2));
    const invoiceCurrencyCode = normalizeCurrencyCode(org.invoice_currency_code);

    // 4. Reserve document number
    const invoiceNumber = await reserveDocumentNumber(supabase, org.id, 'invoice');

    // 5. Handle Photos Upload (if any)
    const photoUrls: string[] = [];
    const uploadedPhotos: SyncPhotoInput[] = [];
    const attachments: Array<{ filename: string; content: Buffer }> = [];
    const bucket = process.env.SUPABASE_JOB_PHOTOS_BUCKET || 'job-photos';

    if (photoFiles && photoFiles.length > 0) {
      try {
        const { data: buckets } = await adminClient.storage.listBuckets();
        const bucketExists = buckets?.some((b) => b.name === bucket);
        if (!bucketExists) {
          await adminClient.storage.createBucket(bucket, {
            public: true,
            fileSizeLimit: 10485760, // 10MB
          });
        }
      } catch (bucketErr) {
        console.warn('Storage bucket check notice:', bucketErr);
      }

      for (let i = 0; i < photoFiles.length; i++) {
        const file = photoFiles[i];
        if (!(file instanceof File) || file.size === 0) continue;

        const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg';
        const cleanFileName = `invoice-${Date.now()}-${i + 1}.${extension}`;
        const objectPath = `${org.id}/invoices/inv-${invoiceNumber || Date.now()}/${cleanFileName}`;

        try {
          const arrayBuffer = await file.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);

          const { error: uploadError } = await adminClient.storage
            .from(bucket)
            .upload(objectPath, buffer, {
              contentType: file.type || 'image/jpeg',
              cacheControl: '3600',
              upsert: true,
            });

          if (!uploadError) {
            const { data: publicData } = adminClient.storage.from(bucket).getPublicUrl(objectPath);
            if (publicData?.publicUrl) {
              photoUrls.push(publicData.publicUrl);
              uploadedPhotos.push({
                storagePath: objectPath,
                publicUrl: publicData.publicUrl,
                fileName: file.name || cleanFileName,
                fileSizeBytes: file.size,
                mimeType: file.type || 'image/jpeg',
              });
            }
            attachments.push({
              filename: `Invoice-WorkPhoto-${i + 1}.${extension}`,
              content: buffer,
            });
          } else {
            console.error(`Upload error for invoice photo ${i}:`, uploadError.message);
          }
        } catch (err) {
          console.error(`Error processing photo ${i}:`, err);
        }
      }
    }

    // 6. Insert invoice record
    const invoiceInsertPayload: Record<string, any> = {
      organization_id: org.id,
      customer_id: customer.id,
      job_id: jobId,
      invoice_number: invoiceNumber,
      due_date: dueDate,
      status: 'unpaid',
      total_amount: totalAmount,
      tax_amount: taxAmount,
      currency_code: invoiceCurrencyCode,
      invoice_type: invoiceType,
      notes: notes || serviceName || null,
      photos: photoUrls,
      ...(parsedLineItems.length > 0 ? { line_items: parsedLineItems } : {}),
    };

    let { data: invoiceRecord, error: invError } = await adminClient
      .from('invoices')
      .insert([invoiceInsertPayload])
      .select('*')
      .single();

    if (invError && (invError.message?.includes('schema cache') || invError.message?.includes('column') || (invError as any).code === '42703')) {
      delete invoiceInsertPayload.line_items;
      delete invoiceInsertPayload.photos;
      delete invoiceInsertPayload.job_id;
      delete invoiceInsertPayload.invoice_type;
      delete invoiceInsertPayload.notes;
      const retry = await adminClient
        .from('invoices')
        .insert([invoiceInsertPayload])
        .select('*')
        .single();
      invoiceRecord = retry.data;
      invError = retry.error;
    }

    if (invError || !invoiceRecord) {
      return { error: invError?.message || 'Failed to create invoice.' };
    }

    // 6b. Sync uploaded invoice photos into Customer's Job Photos gallery (into linked Job folder when linked)
    if (uploadedPhotos.length > 0) {
      try {
        let linkedJobId: string | null = null;
        let linkedJobFolderName: string | null = null;

        if (jobId) {
          const { data: linkedJob } = await adminClient
            .from('jobs')
            .select('id, job_type, scheduled_date, properties(customer_id)')
            .eq('id', jobId)
            .maybeSingle();

          const linkedProperty = Array.isArray(linkedJob?.properties)
            ? linkedJob.properties[0]
            : linkedJob?.properties;

          if (linkedJob && linkedProperty?.customer_id === customer.id) {
            linkedJobId = linkedJob.id;
            const dateSuffix = linkedJob.scheduled_date ? ` (${linkedJob.scheduled_date})` : '';
            linkedJobFolderName = `${linkedJob.job_type || serviceName || 'Job'}${dateSuffix}`;
          }
        }

        const formattedInvoiceNumber = formatDocumentNumber('invoice', invoiceRecord.invoice_number);
        const photoCaption = notes || (formattedInvoiceNumber ? `Invoice ${formattedInvoiceNumber}` : serviceName) || null;

        await syncUploadedPhotosToCustomerGallery(adminClient, {
          organizationId: org.id,
          customerId: customer.id,
          userId: user.id,
          jobId: linkedJobId,
          jobFolderName: linkedJobFolderName,
          photos: uploadedPhotos.map((photo) => ({
            ...photo,
            caption: photoCaption,
          })),
        });
      } catch (gallerySyncErr) {
        console.warn('Failed to sync invoice photos to customer gallery:', gallerySyncErr);
      }
    }

    // 7. Stripe Checkout session generation (if online payments enabled)
    let paymentUrl: string | null = null;
    let stripeCheckoutSessionId: string | null = null;
    const customerDisplayName =
      `${customer.first_name || ''} ${customer.last_name || ''}`.trim() ||
      customer.company_name ||
      'Valued Customer';

    if (
      org.id &&
      canUseOnlineInvoicePayments(org.subscription_status) &&
      org.stripe_account_id &&
      org.stripe_account_charges_enabled &&
      org.stripe_account_payouts_enabled &&
      customer.email
    ) {
      try {
        const paymentSession = await createInvoiceCheckoutSession({
          invoiceId: invoiceRecord.id,
          organizationId: org.id,
          customerId: customer.id,
          stripeAccountId: org.stripe_account_id,
          customerEmail: customer.email,
          customerName: customerDisplayName,
          serviceName,
          baseAmount: rawBase,
          taxAmount,
          taxRatePercent,
          currencyCode: invoiceCurrencyCode,
          totalAmount,
          enableAutopayIfPossible: false,
        });

        paymentUrl = paymentSession?.paymentUrl || null;
        stripeCheckoutSessionId = paymentSession?.sessionId || null;

        if (paymentUrl || stripeCheckoutSessionId) {
          await adminClient
            .from('invoices')
            .update({
              stripe_payment_url: paymentUrl,
              stripe_checkout_session_id: stripeCheckoutSessionId,
              stripe_payment_status: 'open',
            })
            .eq('id', invoiceRecord.id);
        }
      } catch (paymentErr) {
        console.error('Failed to generate Stripe checkout session for invoice:', paymentErr);
      }
    }

    // 8. Accounting Sync (Xero & QBO)
    if (org.id && invoiceRecord.id && !stripeCheckoutSessionId) {
      enqueueXeroCompletedJobInvoice({
        organizationId: org.id,
        customerName: customerDisplayName,
        customerEmail: customer.email || null,
        jobType: serviceName,
        invoiceId: invoiceRecord.id,
        invoiceNumber: invoiceRecord.invoice_number,
        dueDate,
        baseAmount: rawBase,
        taxAmount,
        taxRatePercent,
        currencyCode: invoiceCurrencyCode,
      }).catch((err) => console.error('Xero sync warning:', err));

      syncInvoiceToQBO({
        organizationId: org.id,
        customerName: customerDisplayName,
        customerEmail: customer.email || null,
        jobType: serviceName,
        invoiceNumber: invoiceRecord.invoice_number,
        dueDate,
        baseAmount: rawBase,
        taxAmount,
        taxRatePercent,
        currencyCode: invoiceCurrencyCode,
      }).catch((err) => console.error('QBO sync warning:', err));
    }

    // 9. Send email notification if requested and customer has email
    if (sendEmail && customer.email) {
      try {
        const resend = new Resend(process.env.RESEND_API_KEY);
        const organizationName = org.name?.trim() || 'Prado ERP';
        const organizationSlogan = org.slogan?.trim() || '';
        const organizationLogoUrl = org.logo_url?.trim() || '';
        const documentEmailHeaderColor = normalizeDocumentEmailHeaderColor(org.document_email_header_color);
        const fromAddress = getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: organizationName });
        const replyToAddress = user.email || process.env.RESEND_REPLY_TO_EMAIL || undefined;
        const formattedInvoiceNumber = formatDocumentNumber('invoice', invoiceRecord.invoice_number);

        const invoiceHtml = await render(
          InvoiceEmail({
            customerName: customerDisplayName,
            serviceName,
            dueDate,
            baseAmount: rawBase,
            taxAmount,
            taxRatePercent,
            currencyCode: invoiceCurrencyCode,
            totalAmount,
            invoiceNumber: invoiceRecord.invoice_number,
            paymentUrl: paymentUrl || undefined,
            organizationName,
            organizationSlogan,
            organizationLogoUrl,
            headerColor: documentEmailHeaderColor,
            lineItems: parsedLineItems.length > 0 ? parsedLineItems : undefined,
            notes: notes || undefined,
            photos: photoUrls,
          })
        );

        await resend.emails.send({
          from: fromAddress,
          to: customer.email,
          replyTo: replyToAddress,
          subject: formattedInvoiceNumber
            ? `${organizationName} Invoice ${formattedInvoiceNumber}`
            : `Invoice for Service - ${serviceName}`,
          html: invoiceHtml,
          attachments: attachments.length > 0 ? attachments : undefined,
        });
      } catch (emailErr) {
        console.error('Invoice created, but failed to send email:', emailErr);
      }
    }

    // 10. Revalidate Paths
    revalidatePath('/dashboard/invoices-ledger');
    revalidatePath('/[lng]/dashboard/invoices-ledger');
    revalidatePath('/dashboard/customers');
    revalidatePath('/[lng]/dashboard/customers');
    revalidatePath(`/dashboard/customers/${customer.id}`);
    revalidatePath(`/[lng]/dashboard/customers/${customer.id}`);
    revalidatePath('/dashboard');

    return {
      success: true,
      invoice: {
        ...invoiceRecord,
        id: invoiceRecord.id,
        customer_id: customer.id,
        invoice_number: invoiceRecord.invoice_number,
        due_date: dueDate,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        currency_code: invoiceCurrencyCode,
        status: 'unpaid' as const,
        stripe_payment_url: paymentUrl,
        invoice_type: invoiceType,
        notes: notes || serviceName || null,
        photos: photoUrls,
        customers: {
          first_name: customer.first_name,
          last_name: customer.last_name,
          company_name: customer.company_name,
          email: customer.email,
        },
      },
    };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to create standalone invoice.' };
  }
}

export async function createManualInvoice(payload: {
  customerId: string;
  dueDate: string;
  totalAmount: number;
  taxAmount: number;
  notes?: string | null;
  invoiceType?: 'standard' | 'deposit' | 'final' | string;
  sendEmail?: boolean;
}) {
  const formData = new FormData();
  formData.append('customerId', payload.customerId);
  const baseAmount = Math.max(0, payload.totalAmount - (payload.taxAmount || 0));
  formData.append('baseAmount', baseAmount.toFixed(2));
  formData.append('taxAmount', (payload.taxAmount || 0).toFixed(2));
  const taxRate = baseAmount > 0 ? ((payload.taxAmount || 0) / baseAmount) * 100 : 0;
  formData.append('taxRatePercent', taxRate.toFixed(2));
  formData.append('dueDate', payload.dueDate);
  if (payload.invoiceType) formData.append('invoiceType', payload.invoiceType);
  if (payload.notes) formData.append('notes', payload.notes);
  formData.append('sendEmail', payload.sendEmail ? 'true' : 'false');
  return createStandaloneInvoice(formData);
}

export async function submitSupportTicket(formData: FormData) {
  const name = formData.get('name') as string;
  const email = formData.get('email') as string;
  const urgency = formData.get('urgency') as string;
  const message = formData.get('message') as string;

  if (!name || !email || !message) {
    return { error: 'Please fill out all required fields.' };
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const replyToAddress = user?.email || email || process.env.RESEND_REPLY_TO_EMAIL || undefined;

  const escapeHtml = (value: string) =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeUrgency = escapeHtml((urgency || 'normal').toUpperCase());
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br />');

  try {
    const { error } = await resend.emails.send({
      from: getResendFromAddress(),
      to: 'support@pradojob.com',
      subject: `[${urgency.toUpperCase()} SUPPORT TICKET] From ${name}`,
      replyTo: replyToAddress,
      html: `
        <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b;">
          <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden;">
            <div style="background: #009966; padding: 24px; text-align: center; color: #ffffff;">
              <h1 style="margin: 0; font-size: 22px; font-weight: 700;">PRADO SUPPORT</h1>
              <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.9;">New Technical Support Ticket</p>
            </div>
            <div style="padding: 28px;">
              <h2 style="margin: 0 0 12px 0;">Support Ticket Received</h2>
              <p style="margin: 0 0 16px 0;">A new support request has been dispatched to engineering teams:</p>
              <div style="background: #f1f5f9; border-radius: 8px; padding: 16px; margin: 20px 0;">
                <p style="margin: 0 0 8px 0;"><strong>Submitted By:</strong> ${safeName} (${safeEmail})</p>
                <p style="margin: 0 0 8px 0;"><strong>Urgency Tier:</strong> <span style="font-size: 14px; font-weight: bold; color: #dc2626;">${safeUrgency}</span></p>
                <p style="margin: 0;"><strong>Diagnostic Details / Message:</strong></p>
                <p style="margin: 8px 0 0 0; white-space: pre-wrap; background: #ffffff; padding: 12px; border-radius: 6px; border: 1px solid #cbd5e1;">${safeMessage}</p>
              </div>
              <p style="margin: 0;">Our engineering team will review this operational log notification parameter immediately.</p>
            </div>
            <div style="background: #f8fafc; padding: 16px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
              &copy; 2026 Prado Operations. Dispatched to support@pradojob.com
            </div>
          </div>
        </div>
      `,
    });

    if (error) return { error: error.message };
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to dispatch ticket pipeline.' };
  }
}

export async function submitDemoRequest(formData: FormData) {
  const name = (formData.get('name') as string | null)?.trim() || '';
  const email = (formData.get('email') as string | null)?.trim() || '';
  const companyName = (formData.get('companyName') as string | null)?.trim() || '';
  const phoneCountryCode = (formData.get('phoneCountryCode') as string | null)?.trim() || '+1';
  const phone = (formData.get('phone') as string | null)?.trim() || '';
  const fullPhone = `${phoneCountryCode} ${phone}`.trim();
  const preferredDate = (formData.get('preferredDate') as string | null)?.trim() || '';
  const notes = (formData.get('notes') as string | null)?.trim() || '';

  if (!name || !email || !companyName || !phone) {
    return { error: 'Please fill out all required fields.' };
  }

  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const supabaseAdmin = createAdminClient();
      const { error: insertError } = await supabaseAdmin.from('leads').insert([
        {
          full_name: name,
          email,
          company_name: companyName,
          phone: fullPhone,
          locale: 'en',
          source: 'demo-request',
        },
      ]);

      if (insertError) {
        console.warn('Demo request insert failed (leads):', insertError.message);
      }
    }

    if (!process.env.RESEND_API_KEY) {
      return { success: true };
    }

    const resend = new Resend(process.env.RESEND_API_KEY);

    const { error } = await resend.emails.send({
      from: getResendFromAddress({ displayName: 'Prado Commerce Demo' }),
      to: 'info@pradojob.com',
      replyTo: email,
      subject: `[DEMO REQUEST] ${companyName} - ${name}`,
      html: `
        <h2>New Prado Demo Request</h2>
        <p><strong>Name:</strong> ${name}</p>
        <p><strong>Email:</strong> ${email}</p>
        <p><strong>Company:</strong> ${companyName}</p>
        <p><strong>Phone:</strong> ${fullPhone}</p>
        ${preferredDate ? `<p><strong>Preferred Date:</strong> ${preferredDate}</p>` : ''}
        ${notes ? `<p><strong>Notes / Requirements:</strong> ${notes}</p>` : ''}
      `,
    });

    if (error) return { error: error.message };
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to send demo request.' };
  }
}

export async function registerLiveMeetingAttendee(formData: FormData) {
  const name = (formData.get('name') as string | null)?.trim() || '';
  const email = (formData.get('email') as string | null)?.trim() || '';
  const companyName = (formData.get('companyName') as string | null)?.trim() || '';
  const phone = (formData.get('phone') as string | null)?.trim() || '';
  const trade = (formData.get('trade') as string | null)?.trim() || '';
  const question = (formData.get('question') as string | null)?.trim() || '';
  const locale = (formData.get('locale') as string | null)?.trim() || 'es';

  if (!name || !email) {
    return { error: locale === 'es' ? 'Por favor ingresa tu nombre y correo electrónico.' : 'Please provide your name and email address.' };
  }

  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const supabaseAdmin = createAdminClient();
      await supabaseAdmin.from('leads').insert([
        {
          full_name: name,
          email,
          company_name: companyName || trade || 'Field Service Pro',
          phone: phone || null,
          locale,
          source: 'live-meeting-oct-5',
        },
      ]);
    }

    if (process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: getResendFromAddress({ displayName: 'Prado Live Meeting' }),
        to: 'info@pradojob.com',
        replyTo: email,
        subject: `[LIVE MEETING REGISTRO] ${name} - ${trade || companyName || 'Servicios en campo'}`,
        html: `
          <h2>Nuevo Registro para Live Meeting (Octubre 5, 7:00 PM CT)</h2>
          <p><strong>Nombre:</strong> ${name}</p>
          <p><strong>Email:</strong> ${email}</p>
          <p><strong>Teléfono / WhatsApp:</strong> ${phone || 'No especificado'}</p>
          <p><strong>Empresa / Negocio:</strong> ${companyName || 'No especificado'}</p>
          <p><strong>Oficio / Industria:</strong> ${trade || 'No especificado'}</p>
          ${question ? `<p><strong>Pregunta o duda para el vivo:</strong> ${question}</p>` : ''}
          <hr />
          <p><small>Enviado desde la página de Live Meeting en Prado</small></p>
        `,
      });
    }

    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'No se pudo completar el registro. Intenta de nuevo.' };
  }
}

export async function hideDemoRecord(recordId: string, returnPath: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Unauthorized' };

  const { error } = await supabase
    .from('deleted_demo_records')
    .insert({ user_id: user.id, record_id: recordId });

  if (error) return { error: error.message };

  revalidatePath(returnPath);
  return { success: true };
}

// ==========================================
// MÓDULO DE ESTIMACIONES (ESTIMATES)
// ==========================================

export async function createEstimate(formData: FormData) {
  try {
    const supabase = await createClient();

    // 1. Verificar sesión de usuario
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    // 2. Resolver organización
    const { organization: org } = await getUserOrganization(user.id);
    if (!org) return { error: 'No organizational profile found.' };

    const estimateNumber = await reserveDocumentNumber(supabase, org.id, 'estimate');

    // 3. Extraer datos
    const customerId = formData.get('customerId') as string;
    const propertyId = (formData.get('propertyId') as string) || null;
    const paymentTerms = (formData.get('paymentTerms') as string | null)?.trim() || null;
    let title = formData.get('title') as string;
    let description = formData.get('description') as string || '';
    let estimatedAmount = parseFloat(formData.get('estimatedAmount') as string || '0');

    const lineItemsRaw = formData.get('lineItemsJson') as string | null;
    if (lineItemsRaw) {
      try {
        const parsed = JSON.parse(lineItemsRaw) as Array<{ name: string; price: number }>;
        const validLineItems = parsed.filter(
          (item) => typeof item?.name === 'string' && item.name.trim().length > 0 && Number(item.price) > 0
        );

        if (validLineItems.length > 0) {
          estimatedAmount = validLineItems.reduce((sum, item) => sum + Number(item.price), 0);

          if (!title || !title.trim()) {
            title =
              validLineItems.length === 1
                ? validLineItems[0].name.trim()
                : `Estimate with ${validLineItems.length} services`;
          }

          if (!description || !description.trim()) {
            description =
              'Service breakdown:\n' +
              validLineItems
                .map((item) => `- ${item.name.trim()}: $${Number(item.price).toFixed(2)}`)
                .join('\n');
          }
        }
      } catch {
        // Ignore malformed line items payload and continue with base fields.
      }
    }

    if (!customerId || !title || estimatedAmount <= 0) {
      return { error: 'Missing required parameters or invalid amount.' };
    }

    // 4. Insertar en base de datos
    const { data: insertedData, error } = await supabase
      .from('estimates')
      .insert([
        {
          organization_id: org.id,
          estimate_number: estimateNumber,
          customer_id: customerId,
          property_id: propertyId,
          title,
          description,
          estimated_amount: estimatedAmount,
          payment_terms: paymentTerms,
          status: 'draft'
        }
      ])
      .select('id')
      .single();

    if (error) return { error: error.message };

    revalidatePath('/dashboard/estimates');
    revalidatePath('/[lng]/dashboard/estimates');
    revalidatePath('/', 'layout');
    if (lineItemsRaw && insertedData?.id) {
      try {
        const parsedItems = JSON.parse(lineItemsRaw) as StoredQuoteLineItem[];
        const validItems = parsedItems.filter(
          (item) => typeof item?.name === 'string' && item.name.trim().length > 0 && Number(item.price) > 0
        );
        if (validItems.length > 0) {
          const { error: lineItemsErr } = await supabase
            .from('estimates')
            .update({ line_items: validItems })
            .eq('id', insertedData.id)
            .eq('organization_id', org.id);

          if (lineItemsErr && isMissingLineItemsColumnError(lineItemsErr)) {
            await saveQuoteInternalCostsFallback({
              organizationId: org.id,
              estimateId: insertedData.id,
              actorUserId: user.id,
              actorEmail: user.email || null,
              lineItems: validItems,
            });
          }
        }
      } catch {
        // Ignore malformed lineItemsJson
      }
    }

    return { success: true, estimateId: insertedData?.id };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to create estimate.' };
  }
}

export async function updateEstimate(estimateId: string, formData: FormData) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org } = await getUserOrganization(user.id);
    if (!org) return { error: 'No organizational profile found.' };

    const customerId = formData.get('customerId') as string;
    const propertyId = (formData.get('propertyId') as string) || null;
    const paymentTerms = (formData.get('paymentTerms') as string | null)?.trim() || null;
    let title = formData.get('title') as string;
    let description = (formData.get('description') as string) || '';
    let estimatedAmount = parseFloat((formData.get('estimatedAmount') as string) || '0');

    const lineItemsRaw = formData.get('lineItemsJson') as string | null;
    if (lineItemsRaw) {
      try {
        const parsed = JSON.parse(lineItemsRaw) as Array<{ name: string; price: number }>;
        const validLineItems = parsed.filter(
          (item) => typeof item?.name === 'string' && item.name.trim().length > 0 && Number(item.price) > 0
        );

        if (validLineItems.length > 0) {
          estimatedAmount = validLineItems.reduce((sum, item) => sum + Number(item.price), 0);

          if (!title || !title.trim()) {
            title =
              validLineItems.length === 1
                ? validLineItems[0].name.trim()
                : `Estimate with ${validLineItems.length} services`;
          }

          if (!description || !description.trim()) {
            description =
              'Service breakdown:\n' +
              validLineItems
                .map((item) => `- ${item.name.trim()}: $${Number(item.price).toFixed(2)}`)
                .join('\n');
          }
        }
      } catch {
        // Ignore malformed line items payload and continue with base fields.
      }
    }

    if (!estimateId || !customerId || !title || estimatedAmount <= 0) {
      return { error: 'Missing required parameters or invalid amount.' };
    }

    const { data: existingEstimate, error: existingEstimateError } = await supabase
      .from('estimates')
      .select('id, status')
      .eq('id', estimateId)
      .eq('organization_id', org.id)
      .single();

    if (existingEstimateError || !existingEstimate) {
      return { error: existingEstimateError?.message || 'Estimate not found for this organization.' };
    }

    const { error } = await supabase
      .from('estimates')
      .update({
        customer_id: customerId,
        property_id: propertyId,
        title,
        description,
        estimated_amount: estimatedAmount,
        payment_terms: paymentTerms,
      })
      .eq('id', estimateId)
      .eq('organization_id', org.id);

    if (error) return { error: error.message };

    if (lineItemsRaw) {
      try {
        const parsedItems = JSON.parse(lineItemsRaw) as StoredQuoteLineItem[];
        const validItems = parsedItems.filter(
          (item) => typeof item?.name === 'string' && item.name.trim().length > 0 && Number(item.price) > 0
        );
        if (validItems.length > 0) {
          const { error: lineItemsErr } = await supabase
            .from('estimates')
            .update({ line_items: validItems })
            .eq('id', estimateId)
            .eq('organization_id', org.id);

          if (lineItemsErr && isMissingLineItemsColumnError(lineItemsErr)) {
            await saveQuoteInternalCostsFallback({
              organizationId: org.id,
              estimateId,
              actorUserId: user.id,
              actorEmail: user.email || null,
              lineItems: validItems,
            });
          }
        }
      } catch {
        // Ignore malformed lineItemsJson
      }
    }

    // If estimate was already approved, synchronize the linked scheduled job in the calendar
    if (existingEstimate.status === 'approved') {
      const conversionMarker = `[ESTIMATE_CONVERSION_ID:${estimateId}]`;
      const { data: linkedJob } = await supabase
        .from('jobs')
        .select('id, notes')
        .ilike('notes', `%${conversionMarker}%`)
        .maybeSingle();

      if (linkedJob?.id) {
        const updatedNotes = `${conversionMarker}\nConvertido automáticamente desde Cotización. Notas originales:\n${description || 'Ninguna.'}`;
        await supabase
          .from('jobs')
          .update({
            job_type: title,
            cost_amount: estimatedAmount,
            property_id: propertyId,
            notes: updatedNotes,
          })
          .eq('id', linkedJob.id);

        revalidatePath('/dashboard/schedule');
        revalidatePath('/[lng]/dashboard/schedule');
      }
    }

    revalidatePath('/dashboard/estimates');
    revalidatePath('/[lng]/dashboard/estimates');
    revalidatePath('/dashboard/schedule');
    revalidatePath('/[lng]/dashboard/schedule');
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to update estimate.' };
  }
}

export async function sendEstimateByEmail(estimateId: string) {
  try {
    if (!process.env.RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY is missing.');
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const supabaseAdmin = createAdminClient();
    const { organization: userOrg } = user ? await getUserOrganization(user.id) : { organization: null };

    // 1. Fetch Estimate and related Customer data
    const { data: estimate, error: estimateError } = await supabaseAdmin
      .from('estimates')
      .select(
        `
        *,
        customers (
          email,
          first_name,
          last_name
        )
      `
      )
      .eq('id', estimateId)
      .single();

    if (estimateError || !estimate) {
      throw new Error('Estimate not found.');
    }

    let org = userOrg;
    if (estimate?.organization_id && org?.id !== estimate.organization_id) {
      const { data: estOrg } = await supabaseAdmin
        .from('organizations')
        .select('name, slogan, logo_url, document_email_header_color, invoice_currency_code')
        .eq('id', estimate.organization_id)
        .maybeSingle();
      if (estOrg) {
        org = estOrg as any;
      }
    } else if (!org) {
      const { data: fallbackOrg } = await supabaseAdmin
        .from('organizations')
        .select('name, slogan, logo_url, document_email_header_color, invoice_currency_code')
        .maybeSingle();
      org = fallbackOrg as any;
    }

    const organizationName = org?.name?.trim() || 'Prado ERP';
    const organizationSlogan = org?.slogan?.trim() || '';
    const organizationLogoUrl = org?.logo_url?.trim() || '';
    const documentEmailHeaderColor = normalizeDocumentEmailHeaderColor(org?.document_email_header_color);
    const invoiceCurrencyCode = (org as any)?.invoice_currency_code || 'USD';

    const customer = estimate.customers as { email: string; first_name: string; last_name: string };
    const estimateForEmail = estimate as {
      title?: string;
      estimated_amount?: number;
      description?: string | null;
      created_at?: string;
      estimate_number?: number | null;
      payment_terms?: string | null;
    };
    if (!customer || !customer.email) {
      throw new Error('Customer email not found for this estimate.');
    }

    // 2. Send email using Resend
    const resend = new Resend(process.env.RESEND_API_KEY);
    const fromAddress = getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: organizationName });
    const replyToAddress = user?.email || process.env.RESEND_REPLY_TO_EMAIL || undefined;
    const approveUrl = buildQuoteResponseUrl({ estimateId, action: 'approve', locale: 'en' });
    const declineUrl = buildQuoteResponseUrl({ estimateId, action: 'decline', locale: 'en' });
    const emailHtml = await render(
      EstimateEmail({
        customerName: `${customer.first_name} ${customer.last_name}`,
        estimate: estimateForEmail,
        organizationSlogan,
        organizationName,
        organizationLogoUrl,
        headerColor: documentEmailHeaderColor,
        paymentTerms: estimateForEmail.payment_terms,
        currencyCode: invoiceCurrencyCode,
        approveUrl,
        declineUrl,
      })
    );

    const formattedEstimateNumber = formatDocumentNumber('estimate', estimateForEmail.estimate_number);

    const { error: emailError } = await resend.emails.send({
      from: fromAddress,
      to: [customer.email],
      replyTo: replyToAddress,
      subject: formattedEstimateNumber
        ? `${organizationName} Quote ${formattedEstimateNumber}: ${estimate.title}`
        : `${organizationName} Quote: ${estimate.title}`,
      html: emailHtml,
    });

    if (emailError) {
      console.error('Resend error:', emailError);
      throw new Error(`Failed to send email: ${emailError.message}`);
    }

    // 3. Update estimate status to 'sent'
    const { error: updateError } = await supabaseAdmin.from('estimates').update({ status: 'sent' }).eq('id', estimateId);

    if (updateError) {
      console.error('Supabase update error:', updateError);
      throw new Error('Email sent, but failed to update estimate status.');
    }

    revalidatePath('/dashboard/estimates');
    revalidatePath('/[lng]/dashboard/estimates');
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'An unknown error occurred.';
    console.error(`[sendEstimateByEmail]: ${message}`);
    return { error: message };
  }
}

export async function getEstimatesDashboardData() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Unauthorized', estimates: [], customers: [], services: [], trucks: [] };
    }

    const { organization: org, role } = await getUserOrganization(user.id);
    if (!org) {
      return { error: 'Organization not found.', estimates: [], customers: [], services: [], trucks: [] };
    }

    const canAccessEstimates = await hasDashboardModuleAccess(org.id, role, 'estimates');
    if (!canAccessEstimates) {
      return { error: 'Access denied for estimates module.', estimates: [], customers: [], services: [], trucks: [] };
    }

    const normalizedRole = (role || '').toLowerCase();
    const canViewImportExport = normalizedRole === 'owner' || normalizedRole === 'admin';

    const { data: estimatesData, error: estimatesError } = await supabase
      .from('estimates')
      .select('*, customers(id, first_name, last_name, company_name), properties(id, street_address, city)')
      .eq('organization_id', org.id)
      .order('created_at', { ascending: false });

    if (estimatesError) {
      return { error: estimatesError.message, estimates: [], customers: [], services: [], trucks: [] };
    }

    const { data: customersData, error: customersError } = await supabase
      .from('customers')
      .select('id, first_name, last_name, company_name')
      .eq('organization_id', org.id)
      .order('last_name', { ascending: true });

    if (customersError) {
      return { error: customersError.message, estimates: [], customers: [], services: [], trucks: [] };
    }

    const { data: servicesData, error: servicesError } = await supabase
      .from('services')
      .select('id, name, base_price')
      .eq('organization_id', org.id)
      .not('name', 'like', `${ARCHIVED_SERVICE_PREFIX}%`)
      .order('name', { ascending: true });

    if (servicesError) {
      return { error: servicesError.message, estimates: [], customers: [], services: [], trucks: [] };
    }

    const { data: trucksData, error: trucksError } = await supabase
      .from('trucks')
      .select('id, name, plate_number, is_active, status')
      .eq('organization_id', org.id)
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (trucksError) {
      return { error: trucksError.message, estimates: [], customers: [], services: [], trucks: [] };
    }

    const adminClient = createAdminClient();
    const customerResponseByEstimateId = new Map<
      string,
      { decision: 'approved' | 'declined'; note?: string | null; respondedAt: string }
    >();
    try {
      const { data: responseRows } = await adminClient
        .from('audit_logs')
        .select('metadata, created_at')
        .eq('organization_id', org.id)
        .eq('event_type', 'quote_customer_response')
        .order('created_at', { ascending: false })
        .limit(200);

      for (const row of responseRows || []) {
        const meta = row?.metadata as Record<string, unknown> | null;
        const estId = typeof meta?.estimate_id === 'string' ? meta.estimate_id : '';
        const dec = meta?.decision === 'approved' || meta?.decision === 'declined' ? meta.decision : null;
        if (estId && dec && !customerResponseByEstimateId.has(estId)) {
          customerResponseByEstimateId.set(estId, {
            decision: dec,
            note: typeof meta?.customer_note === 'string' ? meta.customer_note : null,
            respondedAt: typeof meta?.responded_at === 'string' ? meta.responded_at : row.created_at,
          });
        }
      }
    } catch {
      // Ignore if audit_logs query fails
    }

    const enrichedEstimates = (estimatesData || []).map((est: any) => ({
      ...est,
      customer_response: customerResponseByEstimateId.get(est.id) || null,
    }));

    return {
      success: true,
      organizationName: org.name || '',
      organizationLogoUrl: org.logo_url || '',
      defaultPaymentTerms: org.default_payment_terms || 'Due on Receipt',
      subscriptionStatus: org.subscription_status || 'trial',
      canViewImportExport,
      defaultLaborRate: org.default_labor_rate != null ? Number(org.default_labor_rate) : 95,
      defaultLaborCost: org.default_labor_cost != null ? Number(org.default_labor_cost) : 45,
      defaultMaterialsMarkup: org.default_materials_markup != null ? Number(org.default_materials_markup) : 30,
      defaultNightLaborRate: org.default_night_labor_rate != null ? Number(org.default_night_labor_rate) : 135,
      defaultNightLaborCost: org.default_night_labor_cost != null ? Number(org.default_night_labor_cost) : 65,
      defaultHolidayEmergencyLaborRate: org.default_holiday_emergency_labor_rate != null ? Number(org.default_holiday_emergency_labor_rate) : 165,
      defaultHolidayEmergencyLaborCost: org.default_holiday_emergency_labor_cost != null ? Number(org.default_holiday_emergency_labor_cost) : 75,
      customLaborRates: await loadCustomLaborRates(adminClient, org.id),
      customMaterialsCatalog: await loadCustomMaterialsCatalog(adminClient, org.id),
      currentUserRole: normalizedRole,
      estimates: enrichedEstimates,
      customers: customersData || [],
      services: servicesData || [],
      trucks: trucksData || [],
    };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to fetch estimates dashboard data.', estimates: [], customers: [], services: [], trucks: [] };
  }
}

export async function getEstimateCustomerProperties(customerId: string) {
  try {
    if (!customerId) return { success: true, properties: [] };

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return { error: 'Unauthorized', properties: [] };

    const { organization: org } = await getUserOrganization(user.id);

    if (!org) {
      return { error: 'Organization not found.', properties: [] };
    }

    // Validate the selected customer belongs to this organization before loading properties.
    const { data: customer, error: customerError } = await supabase
      .from('customers')
      .select('id')
      .eq('id', customerId)
      .eq('organization_id', org.id)
      .single();

    if (customerError || !customer) {
      return { error: customerError?.message || 'Customer not found for this organization.', properties: [] };
    }

    const { data, error } = await supabase
      .from('properties')
      .select('id, street_address, city')
      .eq('customer_id', customerId);

    if (error) return { error: error.message, properties: [] };

    return { success: true, properties: data || [] };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to fetch customer properties.', properties: [] };
  }
}

export async function getEstimateForEdit(estimateId: string) {
  try {
    if (!estimateId) return { error: 'Estimate ID required' };

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return { error: 'Unauthorized' };

    const { organization: org, role } = await getUserOrganization(user.id);
    if (!org) return { error: 'Organization not found.' };

    const canAccessEstimates = await hasDashboardModuleAccess(org.id, role, 'estimates');
    if (!canAccessEstimates) return { error: 'Access denied for estimates module.' };

    const { data: estimate, error: estimateError } = await supabase
      .from('estimates')
      .select('*, customers(id, first_name, last_name, company_name), properties(id, street_address, city)')
      .eq('id', estimateId)
      .eq('organization_id', org.id)
      .single();

    if (estimateError || !estimate) {
      return { error: estimateError?.message || 'Estimate not found.' };
    }

    if (!Array.isArray((estimate as any).line_items) || (estimate as any).line_items.length === 0) {
      const fallbackItems = await loadQuoteInternalCostsFallback({
        organizationId: org.id,
        estimateId: estimate.id,
      });
      if (fallbackItems && fallbackItems.length > 0) {
        (estimate as any).line_items = fallbackItems;
      }
    }

    let customerProperties: Array<{ id: string; street_address: string; city: string }> = [];
    if (estimate.customer_id) {
      const { data: props } = await supabase
        .from('properties')
        .select('id, street_address, city')
        .eq('customer_id', estimate.customer_id);
      customerProperties = props || [];
    }

    return {
      success: true,
      estimate,
      customerProperties,
    };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to fetch estimate for edit.' };
  }
}

export async function deleteEstimate(estimateId: string) {
  try {
    if (!estimateId) return { error: 'Estimate ID required' };

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return { error: 'Unauthorized operational execution.' };

    const { organization: org, role } = await getUserOrganization(user.id);
    if (!org) return { error: 'Organization not found.' };

    const canAccessEstimates = await hasDashboardModuleAccess(org.id, role, 'estimates');
    if (!canAccessEstimates) return { error: 'Access denied for estimates module.' };

    // Verify the quote exists and is in draft status
    const { data: existing, error: findError } = await supabase
      .from('estimates')
      .select('id, status')
      .eq('id', estimateId)
      .eq('organization_id', org.id)
      .single();

    if (findError || !existing) {
      return { error: 'Quote not found.' };
    }

    if (existing.status !== 'draft') {
      return { error: 'Only draft quotes can be deleted.' };
    }

    const { error: deleteError } = await supabase
      .from('estimates')
      .delete()
      .eq('id', estimateId)
      .eq('organization_id', org.id)
      .eq('status', 'draft');

    if (deleteError) return { error: deleteError.message };

    revalidatePath('/dashboard/estimates');
    revalidatePath('/[lng]/dashboard/estimates');
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to delete estimate.' };
  }
}



// Cambiar estado de la estimación (draft -> sent -> approved/declined)
export async function updateEstimateStatus(estimateId: string, newStatus: 'draft' | 'sent' | 'approved' | 'declined') {
  if (!estimateId) return { error: 'Missing Estimate ID' };

  try {
    const supabaseAdmin = createAdminClient();

    const { error } = await supabaseAdmin
      .from('estimates')
      .update({ status: newStatus })
      .eq('id', estimateId);

    if (error) return { error: error.message };

    revalidatePath('/dashboard/estimates');
    revalidatePath('/[lng]/dashboard/estimates');
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Failed to update status.' };
  }
}

// AUTOMATIZACIÓN: Convertir estimación aprobada en un Job agendado automáticamente
export async function convertEstimateToJob(estimateId: string, scheduledDate: string, truckId?: string | null) {
  if (!estimateId || !scheduledDate) return { error: 'Missing parameters.' };

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // 1. Obtener la estimación
    const { data: estimate, error: fetchError } = await supabase
      .from('estimates')
      .select('*')
      .eq('id', estimateId)
      .single();

    if (fetchError || !estimate) {
      return { error: fetchError?.message || 'Estimate not found.' };
    }

    if (estimate.status !== 'approved') {
      return { error: 'Only approved estimates can be converted to jobs.' };
    }

    const normalizedPropertyId =
      typeof estimate.property_id === 'string' && estimate.property_id.trim() !== '' && estimate.property_id !== 'null'
        ? estimate.property_id
        : null;

    if (!normalizedPropertyId) {
      return { error: 'This estimate has no valid property selected. Please edit the estimate and choose a property before converting.' };
    }

    const conversionMarker = `[ESTIMATE_CONVERSION_ID:${estimate.id}]`;

    // Guard against duplicate jobs from repeated submits for the same estimate.
    const { data: existingConvertedJob, error: existingJobError } = await supabase
      .from('jobs')
      .select('id')
      .eq('property_id', normalizedPropertyId)
      .ilike('notes', `%${conversionMarker}%`)
      .limit(1)
      .maybeSingle();

    if (existingJobError) {
      return { error: existingJobError.message };
    }

    if (existingConvertedJob?.id) {
      return { success: true, duplicate: true };
    }

    // 2. Insertar el nuevo Job basado en los datos de la estimación
    const { data: insertedJob, error: jobError } = await supabase
      .from('jobs')
      .insert([
        {
          property_id: normalizedPropertyId,
          scheduled_date: scheduledDate,
          job_type: estimate.title, // El título de la cotización pasa a ser el servicio
          cost_amount: estimate.estimated_amount,
          notes: `${conversionMarker}\nConvertido automáticamente desde Cotización. Notas originales:\n${estimate.description || 'Ninguna.'}`,
          status: 'scheduled',
          truck_id: truckId || null
        }
      ])
      .select('id')
      .single();

    if (jobError) return { error: jobError.message };

    // Automatización: Si el Quote tiene condición de anticipo (ej. 50% Deposit), generar factura de anticipo
    const parseDepositPct = (terms: string | null | undefined): number | null => {
      if (!terms) return null;
      const m = terms.match(/(\d+)%\s*Deposit/i) || terms.match(/(\d+)%\s*Anticipo/i);
      if (m && m[1]) {
        const val = parseInt(m[1], 10);
        if (val > 0 && val < 100) return val;
      }
      return null;
    };

    const depositPct = parseDepositPct(estimate.payment_terms);
    if (depositPct && insertedJob?.id) {
      try {
        await createDepositInvoiceForJob(insertedJob.id, depositPct);
      } catch (depErr) {
        console.error('Failed to auto-generate deposit invoice on quote conversion:', depErr);
      }
    }

    // 3. Notificar al cliente por email sobre la fecha agendada y los servicios incluidos
    const { data: customer } = await supabase
      .from('customers')
      .select('id, first_name, last_name, email')
      .eq('id', estimate.customer_id)
      .limit(1)
      .maybeSingle();

    if (customer?.email) {
      const { data: org } = await supabase
        .from('organizations')
        .select('name, slogan, logo_url, document_email_header_color, invoice_currency_code')
        .eq('id', estimate.organization_id)
        .limit(1)
        .maybeSingle();

      const organizationName = org?.name?.trim() || 'Prado ERP';
      const organizationSlogan = org?.slogan?.trim() || '';
      const organizationLogoUrl = org?.logo_url?.trim() || '';
      const documentEmailHeaderColor = normalizeDocumentEmailHeaderColor(org?.document_email_header_color);
      const invoiceCurrencyCode = (org as any)?.invoice_currency_code || 'USD';

      const customerDisplayName =
        `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Valued Customer';
      const jobType = estimate.title || 'General Service';

      const { data: property } = await supabase
        .from('properties')
        .select('street_address, city, state, zip_code')
        .eq('id', normalizedPropertyId)
        .limit(1)
        .maybeSingle();

      const serviceLocation =
        [property?.street_address, property?.city, property?.state, property?.zip_code]
          .filter((part) => typeof part === 'string' && part.trim().length > 0)
          .join(', ') || null;

      let truckName: string | null = null;
      if (truckId) {
        const { data: truck } = await supabase.from('trucks').select('name').eq('id', truckId).maybeSingle();
        truckName = truck?.name ?? null;
      }

      const calendarUrl = insertedJob?.id
        ? buildJobCalendarUrl({
            id: insertedJob.id,
            scheduledDate,
            jobType,
            address: property?.street_address ?? null,
            truckName,
            costAmount: Number(estimate.estimated_amount || 0),
          })
        : null;

      const formattedEstimateNumber = formatDocumentNumber('estimate', estimate.estimate_number);

      const emailHtml = await render(
        QuoteApprovedEmail({
          customerName: customerDisplayName,
          estimate,
          scheduledDate,
          serviceLocation,
          truckName,
          calendarUrl,
          organizationName,
          organizationSlogan,
          organizationLogoUrl,
          headerColor: documentEmailHeaderColor,
          currencyCode: invoiceCurrencyCode,
          paymentTerms: estimate.payment_terms,
        })
      );

      const resend = new Resend(process.env.RESEND_API_KEY);
      const fromAddress = getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: organizationName });
      const replyToAddress = user?.email || process.env.RESEND_REPLY_TO_EMAIL || undefined;

      const subject = formattedEstimateNumber
        ? `${organizationName} Quote ${formattedEstimateNumber} Approved & Scheduled: ${jobType}`
        : `${organizationName} Quote Approved & Scheduled: ${jobType}`;

      try {
        const sendResult = await resend.emails.send({
          from: fromAddress,
          to: [customer.email],
          replyTo: replyToAddress,
          subject,
          html: emailHtml,
        });

        if (customer.id && !sendResult.error && user?.id) {
          const supabaseAdmin = createAdminClient();
          await supabaseAdmin.from('customer_email_logs').insert([
            {
              organization_id: estimate.organization_id,
              customer_id: customer.id,
              sent_by_user_id: user.id,
              to_email: customer.email.trim(),
              subject,
              body_preview: `Quote approved notification dispatched for ${jobType}`,
              context: 'quote_approved',
            },
          ]);
        }
      } catch (emailErr) {
        console.error('Quote approved and scheduled, but email delivery failed:', emailErr);
      }
    }


    revalidatePath('/dashboard/jobs');
    revalidatePath('/dashboard/estimates');
    revalidatePath('/dashboard/schedule');
    revalidatePath('/dashboard/routing');
    return { success: true };
  } catch (err: unknown) {
    return { error: (err as Error)?.message || 'Conversion pipeline failed.' };
  }
}

// ==========================================
// TEAM MEMBER MANAGEMENT
// ==========================================

interface CanAddMemberResponse {
  allowed: boolean;
  currentCount: number;
  message?: string;
}

export async function verifyPlanLimitBeforeAddingMember(organizationId: string): Promise<CanAddMemberResponse> {
  try {
    const supabase = await createClient();
    const supabaseAdmin = createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      return { allowed: false, currentCount: 0, message: 'Unauthorized.' };
    }

    // 1. Query the organization's subscription plan
    const { data: orgData, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('subscription_status, owner_id')
      .eq('id', organizationId)
      .maybeSingle();

    if (orgError || !orgData) {
      return { allowed: false, currentCount: 0, message: 'Unable to verify organization plan.' };
    }

    // Verify user is the owner or an admin
    if (orgData.owner_id !== user.id) {
      return { allowed: false, currentCount: 0, message: 'Only organization owner can manage team members.' };
    }

    const currentPlan = normalizeSubscriptionStatus(orgData.subscription_status);
    const seatLimit = getSeatLimitForPlan(currentPlan);

    if (seatLimit === null) {
      return { allowed: true, currentCount: 0 };
    }

    // 2. Collect accepted members and pending invites to enforce true seat limits.
    const { data: members, error: membersError } = await supabaseAdmin
      .from('organization_users')
      .select('user_id')
      .eq('organization_id', organizationId);

    if (membersError) {
      console.error('Detailed error counting organization members:', {
        message: membersError.message,
        code: membersError.code,
        details: membersError.details,
      });
      return { allowed: false, currentCount: 0, message: `Error verifying current members: ${membersError.message}` };
    }

    const { data: pendingInvites, error: invitesError } = await supabaseAdmin
      .from('organization_invitations')
      .select('email')
      .eq('organization_id', organizationId)
      .is('accepted_at', null);

    if (invitesError) {
      console.error('Detailed error counting pending invites:', {
        message: invitesError.message,
        code: invitesError.code,
        details: invitesError.details,
      });
      return { allowed: false, currentCount: 0, message: `Error verifying pending invitations: ${invitesError.message}` };
    }

    const acceptedUserIds = new Set((members || []).map((member) => member.user_id).filter(Boolean));
    const ownerAlreadyCounted = acceptedUserIds.has(orgData.owner_id);
    const ownerSeat = ownerAlreadyCounted ? 0 : 1;
    const acceptedSeats = acceptedUserIds.size;
    const pendingSeats = pendingInvites?.length || 0;
    const seatsUsed = ownerSeat + acceptedSeats + pendingSeats;

    // 3. Validate based on Prado business rules
    if (seatsUsed >= seatLimit && currentPlan === 'individual') {
      return { 
        allowed: false, 
        currentCount: seatsUsed,
        message: 'Individual plan ($29) allows only 1 user. Upgrade to Growth plan ($59) to add team members.' 
      };
    }

    if (seatsUsed >= seatLimit && currentPlan === 'growth') {
      return { 
        allowed: false, 
        currentCount: seatsUsed,
        message: 'Growth plan ($59) maximum limit of 5 total users (owner plus team) reached. Upgrade to Enterprise ($99) for unlimited access.' 
      };
    }

    if (seatsUsed >= seatLimit) {
      return {
        allowed: false,
        currentCount: seatsUsed,
        message: 'This workspace cannot add more members on the current subscription tier.',
      };
    }

    return { allowed: true, currentCount: seatsUsed };
  } catch (error: unknown) {
    console.error('Failed to verify plan limits:', error);
    return { allowed: false, currentCount: 0, message: 'Failed to verify plan limits.' };
  }
}

interface AddTeamMemberPayload {
  organizationId: string;
  email: string;
  role: 'owner' | 'manager' | 'supervisor' | 'dispatcher' | 'billing' | 'subcontractor' | 'driver';
}

export async function inviteTeamMember(payload: AddTeamMemberPayload) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    let inviteToken: string | null = null;
    const normalizedInviteEmail = normalizeAuthEmail(payload.email);

    if (!user) {
      return { success: false, error: 'Unauthorized.' };
    }

    // 1. Validate plan limits before adding
    const limitCheck = await verifyPlanLimitBeforeAddingMember(payload.organizationId);
    if (!limitCheck.allowed) {
      return { success: false, error: limitCheck.message || 'Plan limit reached.' };
    }

    // 2. Look up user by email via app-owned auth index, with one-time bootstrap fallback.
    const supabaseAdmin = createAdminClient();
    const { data: indexedAuthUser, error: authUserLookupError } = await findAuthUserIndexByEmail(supabaseAdmin, normalizedInviteEmail);

    if (authUserLookupError) {
      return { success: false, error: authUserLookupError.message };
    }

    let authUserRecord: { id: string; email: string; invitedPending: boolean } | null = indexedAuthUser
      ? {
          id: indexedAuthUser.user_id,
          email: indexedAuthUser.email,
          invitedPending: Boolean((indexedAuthUser as any)?.user_metadata?.invited_pending),
        }
      : null;

    if (!authUserRecord) {
      const { data: authUsersPage, error: bootstrapLookupError } = await supabaseAdmin.auth.admin.listUsers();
      if (bootstrapLookupError) {
        return { success: false, error: bootstrapLookupError.message };
      }

      const bootstrapUser = authUsersPage?.users?.find(
        (candidate) => candidate.email?.toLowerCase().trim() === normalizedInviteEmail
      ) || null;

      if (bootstrapUser?.id && bootstrapUser.email) {
        await upsertAuthUserIndex(supabaseAdmin, bootstrapUser);
        authUserRecord = {
          id: bootstrapUser.id,
          email: bootstrapUser.email,
          invitedPending: Boolean(bootstrapUser.user_metadata?.invited_pending),
        };
      }
    }

    const hasExistingAuthUser = Boolean(authUserRecord?.id);
    const authUser = authUserRecord;
    const requiresPasswordSetupFlow = !authUser || Boolean(authUser.invitedPending);

    if (hasExistingAuthUser && authUser && !requiresPasswordSetupFlow) {
      // User already has an account - add them directly to organization_users
      // Check if they're already a member
      const { data: existingOrgUser } = await supabaseAdmin
        .from('organization_users')
        .select('id')
        .eq('organization_id', payload.organizationId)
        .eq('user_id', authUser.id)
        .maybeSingle();

      if (existingOrgUser) {
        return { success: false, error: 'This user is already a member of this organization.' };
      }

      // Insert the team member record
      const { error: insertError } = await supabaseAdmin
        .from('organization_users')
        .upsert([
          {
            organization_id: payload.organizationId,
            user_id: authUser.id,
            role: payload.role,
          }
        ], { onConflict: 'organization_id,user_id' });

      if (insertError) {
        console.error('Error adding team member:', insertError);
        return { success: false, error: insertError.message };
      }
    } else {
      // User needs password setup flow. If no auth user exists yet, create pending auth user first.
      if (!authUser) {
        const tempPassword = `Prado!${randomUUID()}`;
        const { data: createdUserResult, error: createUserError } = await supabaseAdmin.auth.admin.createUser({
          email: normalizedInviteEmail,
          password: tempPassword,
          email_confirm: true,
          user_metadata: {
            invited_pending: true,
            needs_profile_completion: true,
            profile_completed: false,
          },
        });

        if (createUserError) {
          return { success: false, error: createUserError.message };
        }

        if (createdUserResult.user) {
          await upsertAuthUserIndex(supabaseAdmin, createdUserResult.user);
        }
      }

      inviteToken = randomUUID();
      const { data: existingPendingInvite } = await supabaseAdmin
        .from('organization_invitations')
        .select('id')
        .eq('organization_id', payload.organizationId)
        .eq('email', normalizedInviteEmail)
        .is('accepted_at', null)
        .maybeSingle();

      const inviteMutation = existingPendingInvite
        ? await supabaseAdmin
            .from('organization_invitations')
            .update({
              role: payload.role,
              invited_by_user_id: user.id,
              invite_token: inviteToken,
            })
            .eq('id', existingPendingInvite.id)
        : await supabaseAdmin
            .from('organization_invitations')
            .insert([
              {
                organization_id: payload.organizationId,
                email: normalizedInviteEmail,
                role: payload.role,
                invited_by_user_id: user.id,
                invite_token: inviteToken,
              }
            ]);

      const inviteError = inviteMutation.error;

      if (inviteError) {
        console.error('Error creating invitation:', inviteError);
        return { success: false, error: inviteError.message };
      }
    }

    // 4. Send notification email
    try {
      const { data: org } = await supabase
        .from('organizations')
        .select('name, slogan, logo_url')
        .eq('id', payload.organizationId)
        .single();

      const { data: profile } = await supabase
        .from('user_profiles')
        .select('first_name, last_name')
        .eq('user_id', user.id)
        .single();

      const inviterName = profile ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() : 'Your Team';

      const inviteLink = requiresPasswordSetupFlow
        ? `${process.env.NEXT_PUBLIC_APP_URL || 'https://pradojob.com'}/en/auth/accept-invite?token=${encodeURIComponent(inviteToken || '')}`
        : `${process.env.NEXT_PUBLIC_APP_URL || 'https://pradojob.com'}/en/dashboard`;

      const emailHtml = await render(
        <InviteMemberEmail
          inviteeEmail={normalizedInviteEmail}
          inviterName={inviterName}
          organizationName={org?.name || 'Prado ERP'}
          organizationSlogan={org?.slogan || 'Field Service Software'}
          organizationLogoUrl={org?.logo_url || ''}
          role={payload.role}
          inviteLink={inviteLink}
        />
      );

      const htmlString = typeof emailHtml === 'string' ? emailHtml : String(emailHtml);

      if (!htmlString || htmlString === '[object Object]' || htmlString === '[object Promise]') {
        throw new Error('Failed to render email HTML');
      }

      const subject = requiresPasswordSetupFlow
        ? `You're invited to join ${org?.name || 'Prado ERP'}`
        : `${inviterName} added you to ${org?.name || 'Prado ERP'}`;

      if (!process.env.RESEND_API_KEY) {
        console.warn('RESEND_API_KEY not set - email not sent');
        console.log('Email would be sent to:', normalizedInviteEmail, 'Subject:', subject);
      } else {
        const resend = new Resend(process.env.RESEND_API_KEY);
        const response = await resend.emails.send({
          from: getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: org?.name || 'Prado ERP' }),
          to: normalizedInviteEmail,
          subject,
          html: htmlString,
        });
        
        if (response.error) {
          console.error('Resend API error:', {
            message: response.error.message,
            name: response.error.name,
          });
        } else {
          console.log('Email sent successfully to', normalizedInviteEmail, 'ID:', response.data?.id);
        }
      }
    } catch (emailError: unknown) {
      const errorMessage = emailError instanceof Error ? emailError.message : String(emailError);
      console.error('Failed to send notification email:', errorMessage);
      // Don't fail the invitation if email fails - the member is still added
    }

    revalidatePath('/dashboard/settings');
    return { success: true, message: `Invitation sent to ${payload.email}` };
  } catch (error: unknown) {
    console.error('Failed to invite team member:', error);
    return { success: false, error: (error as Error)?.message || 'Failed to invite team member.' };
  }
}

export async function updateTeamMember(payload: {
  organizationId: string;
  userId?: string | null;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  role: 'owner' | 'manager' | 'supervisor' | 'dispatcher' | 'billing' | 'subcontractor' | 'driver';
  locale?: string;
}) {
  try {
    const locale = payload.locale || 'en';
    const supabase = await createClient();
    const supabaseAdmin = createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: 'Unauthorized.' };
    }

    const { organization, role: actorRole } = await getUserOrganization(user.id);
    if (!organization || organization.id !== payload.organizationId) {
      return { success: false, error: 'Workspace not found.' };
    }

    const normalizedActorRole = String(actorRole || '').toLowerCase();
    if (!['owner', 'admin', 'manager'].includes(normalizedActorRole)) {
      return { success: false, error: 'Only workspace owners or managers can edit team members.' };
    }

    const validRoles = ['owner', 'manager', 'supervisor', 'dispatcher', 'billing', 'subcontractor', 'driver'];
    if (!validRoles.includes(payload.role)) {
      return { success: false, error: 'Invalid permission role.' };
    }

    const normalizedEmail = normalizeAuthEmail(payload.email);
    const firstName = (payload.firstName || '').trim();
    const lastName = (payload.lastName || '').trim();
    const phone = (payload.phone || '').trim() || null;

    let targetUserId = (payload.userId || '').trim() || null;
    if (!targetUserId && normalizedEmail) {
      const { data: authEntry } = await findAuthUserIndexByEmail(supabaseAdmin, normalizedEmail);
      targetUserId = authEntry?.user_id || null;
    }

    if (!targetUserId) {
      const { data: usersPage } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      const matched = (usersPage?.users || []).find(
        (u) => normalizeAuthEmail(u.email || '') === normalizedEmail
      );
      targetUserId = matched?.id || null;
    }

    if (!targetUserId) {
      return { success: false, error: 'Team member account not found.' };
    }

    const { data: orgRow } = await supabaseAdmin
      .from('organizations')
      .select('owner_id')
      .eq('id', payload.organizationId)
      .maybeSingle();

    const isOrgOwner = orgRow?.owner_id === targetUserId;

    // Verify member belongs to this organization
    if (!isOrgOwner) {
      const { data: membership } = await supabaseAdmin
        .from('organization_users')
        .select('user_id, role')
        .eq('organization_id', payload.organizationId)
        .eq('user_id', targetUserId)
        .maybeSingle();

      if (!membership) {
        return { success: false, error: 'Member not found in this organization.' };
      }

      // Update role in organization_users
      const { error: roleErr } = await supabaseAdmin
        .from('organization_users')
        .update({ role: payload.role })
        .eq('organization_id', payload.organizationId)
        .eq('user_id', targetUserId);

      if (roleErr) {
        return { success: false, error: roleErr.message };
      }

      // Keep invitation role synced if a matching row exists
      await supabaseAdmin
        .from('organization_invitations')
        .update({ role: payload.role })
        .eq('organization_id', payload.organizationId)
        .eq('email', normalizedEmail);
    }

    // Upsert user_profiles so first_name, last_name, phone show everywhere (Teams, Dispatch, Driver Shift)
    const { error: profileErr } = await supabaseAdmin
      .from('user_profiles')
      .upsert(
        {
          user_id: targetUserId,
          first_name: firstName,
          last_name: lastName,
          phone,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

    if (profileErr) {
      return { success: false, error: profileErr.message };
    }

    // Best-effort sync of full_name into auth user metadata
    const fullName = `${firstName} ${lastName}`.trim();
    if (fullName) {
      try {
        await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
          user_metadata: {
            first_name: firstName,
            last_name: lastName,
            full_name: fullName,
          },
        });
      } catch {
        // Non-blocking
      }
    }

    revalidatePath('/dashboard/settings');
    revalidatePath(`/${locale}/dashboard/settings`);
    revalidatePath('/dashboard/settings/team-settings');
    revalidatePath(`/${locale}/dashboard/settings/team-settings`);
    revalidatePath('/dashboard/routing');
    revalidatePath(`/${locale}/dashboard/routing`);
    revalidatePath('/dashboard/driver-shift');
    revalidatePath(`/${locale}/dashboard/driver-shift`);
    revalidatePath('/dashboard/schedule');
    revalidatePath(`/${locale}/dashboard/schedule`);

    return {
      success: true,
      member: {
        user_id: targetUserId,
        email: normalizedEmail,
        first_name: firstName,
        last_name: lastName,
        phone,
        role: isOrgOwner ? 'owner' : payload.role,
      },
    };
  } catch (error: unknown) {
    console.error('Failed to update team member:', error);
    return { success: false, error: (error as Error)?.message || 'Failed to update team member.' };
  }
}

export async function removeTeamMember(organizationId: string, email: string) {
  try {
    const supabase = await createClient();
    const supabaseAdmin = createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    const normalizedEmail = normalizeAuthEmail(email);

    if (!user) {
      return { success: false, error: 'Unauthorized.' };
    }

    // Verify user is the owner of the organization
    const { data: orgData } = await supabaseAdmin
      .from('organizations')
      .select('owner_id')
      .eq('id', organizationId)
      .maybeSingle();

    if (orgData?.owner_id !== user.id) {
      return { success: false, error: 'Only organization owner can remove members.' };
    }

    const { data: ownerAccount } = await supabaseAdmin.auth.admin.getUserById(orgData.owner_id);
    if (ownerAccount?.user?.email && normalizeAuthEmail(ownerAccount.user.email) === normalizedEmail) {
      return { success: false, error: 'Owners cannot remove themselves. Use Delete Account instead.' };
    }

    // First, remove org invitations matching this email.
    const { data: deletedInvites, error: inviteDeleteError } = await supabaseAdmin
      .from('organization_invitations')
      .delete()
      .eq('organization_id', organizationId)
      .eq('email', normalizedEmail)
      .select('id');

    if (inviteDeleteError) {
      return { success: false, error: inviteDeleteError.message };
    }

    // Second, remove accepted org membership by resolving the auth user id.
    const { data: indexedAuthUser, error: indexedAuthUserError } = await findAuthUserIndexByEmail(
      supabaseAdmin,
      normalizedEmail
    );

    if (indexedAuthUserError) {
      return { success: false, error: indexedAuthUserError.message };
    }

    let targetUserId = indexedAuthUser?.user_id || null;

    // Fallback: paginate auth users to recover user id when index is stale/missing.
    if (!targetUserId) {
      const perPage = 200;

      for (let page = 1; page <= 20; page += 1) {
        const { data: authUsersPage, error: listUsersError } = await supabaseAdmin.auth.admin.listUsers({
          page,
          perPage,
        });

        if (listUsersError) {
          return { success: false, error: listUsersError.message };
        }

        const candidate = authUsersPage?.users?.find(
          (authUser) => authUser.email && normalizeAuthEmail(authUser.email) === normalizedEmail
        );

        if (candidate?.id) {
          targetUserId = candidate.id;
          await upsertAuthUserIndex(supabaseAdmin, candidate);
          break;
        }

        if (!authUsersPage?.users?.length || authUsersPage.users.length < perPage) {
          break;
        }
      }
    }

    if (targetUserId && targetUserId === orgData.owner_id) {
      return { success: false, error: 'Owners cannot remove themselves. Use Delete Account instead.' };
    }

    let deletedMembers: Array<{ user_id: string }> = [];

    if (targetUserId) {
      const { data: deletedMemberRows, error: memberDeleteError } = await supabaseAdmin
        .from('organization_users')
        .delete()
        .eq('organization_id', organizationId)
        .eq('user_id', targetUserId)
        .select('user_id');

      if (memberDeleteError) {
        return { success: false, error: memberDeleteError.message };
      }

      deletedMembers = deletedMemberRows || [];
    }

    // If this email belongs to an auth user, only hard-delete account data when the user is not tied to other orgs.
    if (targetUserId) {
      const { data: ownedOrganizations, error: ownedOrganizationsError } = await supabaseAdmin
        .from('organizations')
        .select('id')
        .eq('owner_id', targetUserId)
        .neq('id', organizationId)
        .limit(1);

      if (ownedOrganizationsError) {
        return { success: false, error: ownedOrganizationsError.message };
      }

      if ((ownedOrganizations || []).length > 0) {
        return {
          success: false,
          error: 'Cannot delete this user account because they own another organization.',
        };
      }

      const { data: otherMemberships, error: otherMembershipsError } = await supabaseAdmin
        .from('organization_users')
        .select('organization_id')
        .eq('user_id', targetUserId)
        .neq('organization_id', organizationId)
        .limit(1);

      if (otherMembershipsError) {
        return { success: false, error: otherMembershipsError.message };
      }

      if ((otherMemberships || []).length > 0) {
        return {
          success: false,
          error: 'Cannot delete this user account because they are still a member of another organization.',
        };
      }

      const { error: profileDeleteError } = await supabaseAdmin
        .from('user_profiles')
        .delete()
        .eq('user_id', targetUserId);

      if (profileDeleteError) {
        return { success: false, error: profileDeleteError.message };
      }

      const { error: authIndexDeleteError } = await supabaseAdmin
        .from('user_auth_index')
        .delete()
        .eq('user_id', targetUserId);

      if (authIndexDeleteError) {
        return { success: false, error: authIndexDeleteError.message };
      }

      // Clean up any remaining invitations across organizations for this email before removing auth user.
      const { error: globalInviteDeleteError } = await supabaseAdmin
        .from('organization_invitations')
        .delete()
        .eq('email', normalizedEmail);

      if (globalInviteDeleteError) {
        return { success: false, error: globalInviteDeleteError.message };
      }

      const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);

      if (authDeleteError) {
        return { success: false, error: authDeleteError.message };
      }
    }

    if (!deletedMembers.length && !deletedInvites?.length) {
      return { success: false, error: 'No matching member or invitation found for this email in your organization.' };
    }

    revalidatePath('/dashboard/settings');
    return { success: true, message: `${email} removed from the team.` };
  } catch (error: unknown) {
    console.error('Failed to remove team member:', error);
    return { success: false, error: (error as Error)?.message || 'Failed to remove team member.' };
  }
}

export async function getTeamMembers(organizationId: string) {
  try {
    const supabase = await createClient();
    const supabaseAdmin = createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, members: [], error: 'Unauthorized.' };
    }

    // Verify user is owner or manager (admin)
    const { data: orgData } = await supabaseAdmin
      .from('organizations')
      .select('owner_id')
      .eq('id', organizationId)
      .maybeSingle();

    const isOwner = orgData?.owner_id === user.id;
    if (!isOwner) {
      const { data: membership } = await supabaseAdmin
        .from('organization_users')
        .select('role')
        .eq('organization_id', organizationId)
        .eq('user_id', user.id)
        .maybeSingle();

      const memberRole = String((membership as any)?.role || '').toLowerCase();
      if (memberRole !== 'admin' && memberRole !== 'manager' && memberRole !== 'dispatcher' && memberRole !== 'supervisor') {
        return { success: false, members: [], error: 'Only organization owner, manager, or dispatcher can view members.' };
      }
    }

    // Get accepted team members from organization_users
    const { data: orgUsers, error: usersError } = await supabaseAdmin
      .from('organization_users')
      .select('user_id, role, created_at')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (usersError) {
      return { success: false, members: [], error: usersError.message };
    }

    // Get pending invitations
    const { data: pendingInvites, error: invitesError } = await supabaseAdmin
      .from('organization_invitations')
      .select('email, role, created_at')
      .eq('organization_id', organizationId)
      .is('accepted_at', null)
      .order('created_at', { ascending: false });

    if (invitesError) {
      return { success: false, members: [], error: invitesError.message };
    }

    // Resolve auth.users and profile metadata for accepted members.
    const memberUserIds = (orgUsers || []).map((ou) => ou.user_id);

    const { data: authUsers, error: authUsersError } = await findAuthUserIndexByUserIds(supabaseAdmin, memberUserIds);

    if (authUsersError) {
      return { success: false, members: [], error: authUsersError.message };
    }

    const { data: userProfiles, error: userProfilesError } = memberUserIds.length > 0
      ? await supabaseAdmin
          .from('user_profiles')
          .select('user_id, first_name, last_name, phone')
          .in('user_id', memberUserIds)
      : { data: [] as any[], error: null as any };

    if (userProfilesError) {
      return { success: false, members: [], error: userProfilesError.message };
    }

    const authUserMap = new Map((authUsers || []).map((u: any) => [u.user_id, u]));
    const profileMap = new Map((userProfiles || []).map((p: any) => [p.user_id, p]));

    const acceptedMembers = orgUsers?.map((ou) => {
      const authUser = authUserMap.get(ou.user_id);
      const profile = profileMap.get(ou.user_id);

      return {
        user_id: ou.user_id,
        email: authUser?.email || 'unknown@example.com',
        first_name: profile?.first_name || '',
        last_name: profile?.last_name || '',
        phone: profile?.phone || null,
        last_login_at: authUser?.last_sign_in_at || null,
        role: ou.role,
        invited_at: ou.created_at,
        status: 'accepted' as const,
      };
    }) || [];

    // Map pending invitations
    const pendingMembers = pendingInvites?.map(pi => ({
      email: pi.email,
      first_name: '',
      last_name: '',
      phone: null,
      last_login_at: null,
      role: pi.role,
      invited_at: pi.created_at,
      status: 'pending' as const,
    })) || [];

    // Combine both lists (accepted first, then pending)
    const members = [...acceptedMembers, ...pendingMembers];

    return { success: true, members };
  } catch (error: unknown) {
    console.error('Failed to fetch team members:', error);
    return { success: false, members: [], error: (error as Error)?.message || 'Failed to fetch team members.' };
  }
}

export async function assignDriverToVehicle(vehicleId: string, driverName: string, driverEmail: string) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Unauthorized.' };

    const { organization: org } = await getUserOrganization(user.id);
    if (!org) return { error: 'Workspace not found.' };

    // Update in-memory telematics location if baseUrl is available
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');
    try {
      await fetch(`${baseUrl}/api/telematics/location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId,
          driver: driverName || 'Unassigned',
          action: 'assign_driver',
        }),
      });
    } catch {
      // Background telematics update warning safely handled
    }

    // Persist driver reservation in trucks table and ensure driver isn't double-booked onto another vehicle
    try {
      const supabaseAdmin = createAdminClient();
      const normalizedEmail = normalizeDriverEmail(driverEmail);
      let matchedUserId: string | null = null;
      let resolvedName = driverName || null;

      if (normalizedEmail) {
        const assignable = await getAssignableDrivers(org.id);
        const matched = assignable.find((d) => d.email === normalizedEmail);
        if (matched) {
          matchedUserId = matched.userId;
          resolvedName = matched.name;
          await releaseDriverVehicles(org.id, matched, vehicleId);
        }
      }

      await supabaseAdmin
        .from('trucks')
        .update({
          assigned_driver_id: normalizedEmail ? matchedUserId : null,
          driver_name: normalizedEmail ? resolvedName : null,
          driver_email: normalizedEmail || null,
        } as any)
        .eq('id', vehicleId)
        .eq('organization_id', org.id);
    } catch {
      // Column might not exist in db yet, gracefully handled
    }

    revalidatePath('/dashboard/routing');
    revalidatePath('/[lng]/dashboard/routing', 'page');
    revalidatePath('/dashboard/tracking');
    revalidatePath('/[lng]/dashboard/tracking', 'page');
    revalidatePath('/dashboard/driver-shift');
    revalidatePath('/[lng]/dashboard/driver-shift', 'page');
    return { success: true };
  } catch (error: unknown) {
    return { error: (error as Error)?.message || 'Failed to assign driver.' };
  }
}

export async function saveOrganizationRolePermissions(payload: {
  organizationId: string;
  role: string;
  modules: string[];
  locale?: string;
}) {
  try {
    const locale = payload.locale || 'en';
    const supabase = await createClient();
    const supabaseAdmin = createAdminClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: 'Unauthorized.' };
    }

    const { organization, role: currentRole } = await getUserOrganization(user.id);
    if (!organization || organization.id !== payload.organizationId) {
      return { success: false, error: 'Workspace not found.' };
    }

    const normalizedActorRole = String(currentRole || '').toLowerCase();
    const canManageRolePermissions =
      normalizedActorRole === 'owner' || normalizedActorRole === 'admin' || normalizedActorRole === 'manager';

    if (!canManageRolePermissions) {
      return { success: false, error: 'Only workspace owners or managers can update role permissions.' };
    }

    if (!isEditableDashboardRole(payload.role)) {
      return { success: false, error: 'Invalid role.' };
    }

    const normalizedModules = Array.from(new Set((payload.modules || []).filter((moduleId) => isDashboardModule(moduleId))));

    const saveResult = await persistOrganizationRolePermissions({
      organizationId: payload.organizationId,
      role: payload.role,
      modules: normalizedModules,
      actorUserId: user.id,
      actorEmail: user.email,
    });

    if (!saveResult.success) {
      return { success: false, error: saveResult.error || 'Failed to save role permissions.' };
    }

    const revalidateTargets = [
      '/dashboard',
      `/${locale}/dashboard`,
      '/dashboard/customers',
      `/${locale}/dashboard/customers`,
      '/dashboard/estimates',
      `/${locale}/dashboard/estimates`,
      '/dashboard/schedule',
      `/${locale}/dashboard/schedule`,
      '/dashboard/routing',
      `/${locale}/dashboard/routing`,
      '/dashboard/tracking',
      `/${locale}/dashboard/tracking`,
      '/dashboard/driver-shift',
      `/${locale}/dashboard/driver-shift`,
      '/dashboard/invoices-ledger',
      `/${locale}/dashboard/invoices-ledger`,
      '/dashboard/payouts',
      `/${locale}/dashboard/payouts`,
      '/dashboard/expense-ledger',
      `/${locale}/dashboard/expense-ledger`,
      '/dashboard/settings',
      `/${locale}/dashboard/settings`,
      '/dashboard/settings/team-settings',
      `/${locale}/dashboard/settings/team-settings`,
    ];

    revalidateTargets.forEach((path) => revalidatePath(path));

    return {
      success: true,
      role: payload.role,
      modules: normalizedModules,
      availableModules: [...DASHBOARD_MODULES],
    };
  } catch (error: unknown) {
    console.error('Failed to save organization role permissions:', error);
    return {
      success: false,
      error: (error as Error)?.message || 'Failed to save role permissions.',
    };
  }
}

export async function sendCustomerDirectEmail(payload: {
  customerId: string;
  subject: string;
  message: string;
  locale?: string;
  context?: 'customers_table' | 'customer_profile';
}) {
  try {
    const customerId = String(payload.customerId || '').trim();
    const subject = String(payload.subject || '').trim();
    const message = String(payload.message || '').trim();
    const locale = String(payload.locale || 'en').trim() || 'en';
    const context = payload.context || 'customers_table';

    if (!customerId || !subject || !message) {
      return { error: 'Customer, subject, and message are required.' };
    }

    const supabase = await createClient();
    const supabaseAdmin = createAdminClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Unauthorized operational execution.' };
    }

    const { organization: org } = await getUserOrganization(user.id);
    if (!org) {
      return { error: 'No organizational profile found.' };
    }

    const { data: orgOwnerData } = await supabaseAdmin
      .from('organizations')
      .select('owner_id')
      .eq('id', org.id)
      .maybeSingle();

    let organizationReplyToEmail: string | null = null;

    if (orgOwnerData?.owner_id) {
      const { data: ownerAuthIndex } = await supabaseAdmin
        .from('user_auth_index')
        .select('email')
        .eq('user_id', orgOwnerData.owner_id)
        .maybeSingle();

      organizationReplyToEmail = ownerAuthIndex?.email || null;
    }

    const { data: customer, error: customerError } = await supabaseAdmin
      .from('customers')
      .select('id, first_name, last_name, email, organization_id')
      .eq('id', customerId)
      .eq('organization_id', org.id)
      .maybeSingle();

    if (customerError || !customer) {
      return { error: customerError?.message || 'Customer not found.' };
    }

    if (!customer.email) {
      return { error: 'Customer email not found.' };
    }

    if (!process.env.RESEND_API_KEY) {
      return { error: 'Email delivery is not configured (missing RESEND_API_KEY).' };
    }

    const resend = new Resend(process.env.RESEND_API_KEY);
    const organizationName = org.name || 'Prado';
    const fromAddress = getResendFromAddress({ email: process.env.RESEND_FROM_EMAIL, displayName: organizationName });
    const replyToAddress =
      organizationReplyToEmail || process.env.RESEND_REPLY_TO_EMAIL || user.email || undefined;
    const customerName = `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Customer';

    const escapedMessage = message
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;')
      .replaceAll('\n', '<br />');

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; background: #ffffff;">
        <h2 style="margin-top: 0;">${subject}</h2>
        <p>Hi ${customerName},</p>
        <p style="white-space: normal; line-height: 1.5;">${escapedMessage}</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 18px 0;" />
        <p style="font-size: 12px; color: #64748b; margin: 0;">Sent from ${organizationName} via Prado.</p>
      </div>
    `;

    const sendResult = await resend.emails.send({
      from: fromAddress,
      to: customer.email,
      subject,
      html,
      replyTo: replyToAddress,
    });

    if (sendResult.error) {
      return { error: sendResult.error.message || 'Failed to send email.' };
    }

    await supabaseAdmin.from('customer_email_logs').insert([
      {
        organization_id: org.id,
        customer_id: customer.id,
        sent_by_user_id: user.id,
        to_email: customer.email,
        subject,
        body_preview: message.slice(0, 280),
        context,
      },
    ]);

    revalidatePath('/dashboard/customers');
    revalidatePath(`/${locale}/dashboard/customers`);
    revalidatePath(`/dashboard/customers/${customer.id}`);
    revalidatePath(`/${locale}/dashboard/customers/${customer.id}`);

    return { success: true };
  } catch (error: unknown) {
    return { error: (error as Error)?.message || 'Failed to send customer email.' };
  }
}