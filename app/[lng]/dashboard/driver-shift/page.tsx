import { createClient } from '@/lib/supabaseServer';
import { createAdminClient } from '@/lib/supabaseAdmin';
import { redirect } from 'next/navigation';
import DriverShiftPortal from '@/components/dashboard/DriverShiftPortal';
import { hasDashboardModuleAccess } from '@/lib/dashboardRolePermissions';
import { canUseDispatchEngine } from '@/lib/subscriptionAccess';
import { checkTrialExpiry } from '@/lib/trialCheck';
import { getUserOrganization } from '@/lib/organization';
import {
  computeVehicleLocks,
  driverMatchesJob,
  enrichJobsWithDriverAssignments,
  getAssignableDrivers,
  getDriverKey,
  loadDriverShiftHistory,
  loadDriverShiftStates,
  normalizeDriverEmail,
} from '@/lib/driverAssignments';

export default async function DriverShiftPage({
  params,
}: {
  params: Promise<{ lng?: string }>;
}) {
  const resolvedParams = await params;
  const locale = resolvedParams.lng ?? 'en';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { organization: org, role } = await getUserOrganization(user.id);
  if (!org) redirect(`/${locale}/auth/access-pending`);

  const canAccessDriverShift = await hasDashboardModuleAccess(org.id, role, 'driver_shift');
  if (!canAccessDriverShift) {
    redirect(`/${locale}/dashboard`);
  }

  if (!canUseDispatchEngine(org.subscription_status)) {
    redirect(`/${locale}/dashboard?restricted=true`);
  }

  const trial = checkTrialExpiry(org.trial_starts_at, org.subscription_status);
  if (trial.isExpired) {
    redirect(`/${locale}/dashboard?expired=true`);
  }

  const normalizedRole = String(role || '').toLowerCase();
  const canManageDrivers = ['owner', 'admin', 'manager', 'dispatcher', 'supervisor'].includes(normalizedRole);

  // Use admin client strictly scoped to org.id so drivers and managers both read their jobs reliably
  const admin = createAdminClient();

  const [drivers, initialShifts, initialShiftHistoryRaw, customersRes, vehiclesRes] = await Promise.all([
    getAssignableDrivers(org.id),
    loadDriverShiftStates(org.id),
    loadDriverShiftHistory(org.id),
    admin.from('customers').select('id').eq('organization_id', org.id),
    admin
      .from('trucks')
      .select('id, name, plate_number, status, assigned_driver_id, driver_name, driver_email')
      .eq('organization_id', org.id)
      .eq('is_active', true)
      .order('name', { ascending: true }),
  ]);

  const vehicles = vehiclesRes.data || [];
  const initialVehicleLocks = computeVehicleLocks(vehicles as any, initialShifts);

  const customerIds = (customersRes.data || []).map((c) => c.id);

  const { data: properties } = customerIds.length > 0
    ? await admin.from('properties').select('id').in('customer_id', customerIds)
    : { data: [] };

  const propertyIds = (properties || []).map((p) => p.id);

  const { data: rawJobs, error: jobsError } = propertyIds.length > 0
    ? await admin
        .from('jobs')
        .select(
          '*, properties(street_address, city, state, zip_code, latitude, longitude, customer_id, customers(first_name, last_name, company_name, phone, email))'
        )
        .in('property_id', propertyIds)
        .neq('status', 'archived')
        .order('scheduled_date', { ascending: true })
    : { data: [], error: null };

  if (jobsError) {
    console.error('[DriverShiftPage] Failed to load jobs:', jobsError.message);
  }

  const enrichedJobs = await enrichJobsWithDriverAssignments(org.id, rawJobs || []);

  // Ensure current logged-in user is always represented in drivers list
  const currentUserEmail = normalizeDriverEmail(user.email);
  const currentDriverRecord =
    drivers.find((d) => d.userId === user.id || d.email === currentUserEmail) || {
      key: getDriverKey(user.id, currentUserEmail),
      userId: user.id,
      name: (user.user_metadata as any)?.full_name || user.email || 'Driver',
      email: currentUserEmail,
      role: normalizedRole || 'driver',
      phone: null,
      status: 'accepted' as const,
    };

  const normalizedDrivers = drivers.some((d) => d.key === currentDriverRecord.key)
    ? drivers
    : [currentDriverRecord, ...drivers];

  // Non-manager drivers receive jobs assigned directly to them PLUS jobs pre-assigned to their reserved
  // vehicle or any currently available vehicle (without another driver assigned)
  const visibleJobs = canManageDrivers
    ? enrichedJobs
    : enrichedJobs.filter((job) => {
        if (driverMatchesJob(currentDriverRecord, job)) return true;
        if (job.status === 'completed') return false;
        const hasOtherDriver = Boolean(job.assigned_driver_id || job.assigned_driver_email);
        if (hasOtherDriver || !job.truck_id) return false;
        const lock = initialVehicleLocks[job.truck_id];
        if (!lock) return true;
        return (
          (currentDriverRecord.userId && lock.driverUserId === currentDriverRecord.userId) ||
          (currentDriverRecord.email && lock.driverEmail === currentDriverRecord.email) ||
          lock.driverKey === currentDriverRecord.key
        );
      });

  const visibleShiftHistory = canManageDrivers
    ? initialShiftHistoryRaw
    : initialShiftHistoryRaw.filter(
        (entry) =>
          entry.driverKey === currentDriverRecord.key ||
          (currentDriverRecord.userId && entry.driverUserId === currentDriverRecord.userId) ||
          (currentDriverRecord.email && entry.driverEmail === currentDriverRecord.email)
      );

  return (
    <main className="flex-1 overflow-y-auto">
      <div className="w-full px-6 md:px-10 pt-10 pb-8 text-left">
        <DriverShiftPortal
          drivers={normalizedDrivers}
          vehicles={vehicles}
          initialVehicleLocks={initialVehicleLocks}
          jobs={visibleJobs as any}
          initialShifts={initialShifts}
          initialShiftHistory={visibleShiftHistory}
          currentDriverKey={currentDriverRecord.key}
          canManageDrivers={canManageDrivers}
          isOwner={normalizedRole === 'owner'}
          locale={locale}
        />
      </div>
    </main>
  );
}
