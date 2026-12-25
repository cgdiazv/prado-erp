import { createClient } from '@/lib/supabaseServer';
import { redirect } from 'next/navigation';
import JobSchedule from '@/components/dashboard/JobSchedule';
import ScheduleJobModal from '@/components/dashboard/ScheduleJobModal';
import { hasDashboardModuleAccess } from '@/lib/dashboardRolePermissions';
import { canUseTeamFeatures } from '@/lib/subscriptionAccess';
import { checkTrialExpiry } from '@/lib/trialCheck';
import { getTranslations } from '@/lib/translations';
import { getTeamMembers } from '@/app/actions';
import { getUserOrganization } from '@/lib/organization';
import { enrichJobsWithDriverAssignments, getAssignableDrivers } from '@/lib/driverAssignments';

const ARCHIVED_SERVICE_PREFIX = '[[ARCHIVED]] ';

export default async function SchedulePage({
  params,
}: {
  params: Promise<{ lng?: string }>;
}) {
  const resolvedParams = await params;
  const locale = resolvedParams.lng ?? 'en';
  const translations = getTranslations(locale);

  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { organization: org, role } = await getUserOrganization(user.id);
  if (!org) redirect(`/${locale}/auth/access-pending`);
  const canAssignTrucks = canUseTeamFeatures(org.subscription_status);

  const canAccessJobs = await hasDashboardModuleAccess(org.id, role, 'jobs');
  if (!canAccessJobs) {
    redirect(`/${locale}/dashboard`);
  }

  // Verify trial lifecycle
  const trial = checkTrialExpiry(org.trial_starts_at, org.subscription_status);
  if (trial.isExpired) {
    redirect(`/${locale}/dashboard?expired=true`);
  }

  // Fetch customer, service, active truck records, team members, and assignable drivers
  const [customersResponse, servicesResponse, trucksResponse, teamMembersResponse, assignableDrivers] = await Promise.all([
    supabase.from('customers').select('id, first_name, last_name, company_name').eq('organization_id', org.id),
    supabase
      .from('services')
      .select('id, name, base_price, is_recurring_default, recurrence_interval_days, auto_charge_default')
      .eq('organization_id', org.id)
      .not('name', 'like', `${ARCHIVED_SERVICE_PREFIX}%`)
      .order('name', { ascending: true }),
    supabase.from('trucks').select('id, name, plate_number, is_active, status').eq('organization_id', org.id).eq('is_active', true).order('name', { ascending: true }),
    getTeamMembers(org.id),
    getAssignableDrivers(org.id),
  ]);

  const customers = customersResponse.data || [];
  const services = servicesResponse.data || [];
  const trucks = trucksResponse.data || [];
  const teamMembers = teamMembersResponse?.members || [];
  const customerIds = customers.map(c => c.id);

  const properties = customerIds.length > 0
    ? (await supabase.from('properties').select('*').in('customer_id', customerIds)).data
    : [];
  const propertyIds = properties?.map(p => p.id) || [];

  const rawJobs = propertyIds.length > 0
    ? (await supabase.from('jobs').select('*, properties(street_address, latitude, longitude, customer_id)').in('property_id', propertyIds).order('scheduled_date', { ascending: true })).data
    : [];
  const jobs = await enrichJobsWithDriverAssignments(org.id, rawJobs || []);

  return (
        <main className="flex-1 overflow-y-auto">
          <div className="w-full px-6 md:px-10 pt-10 pb-8 grid grid-cols-1 gap-4 sm:gap-6 md:gap-6 text-left">
            
            {/* Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">{translations.dashboard.jobScheduling}</h1>
                <p className="text-xs text-slate-400 mt-1">{translations.dashboard.jobSchedulingDescription}</p>
              </div>
              <ScheduleJobModal
                properties={properties || []}
                customers={customers}
                services={services}
                trucks={trucks}
                teamMembers={teamMembers}
                assignableDrivers={assignableDrivers}
                isIndividualAccount={!canAssignTrucks}
                locale={locale}
              />
            </div>
            
            {/* Job Schedule — full width with modal trigger in header */}
            <JobSchedule
              jobs={jobs}
              trucks={trucks}
              teamMembers={teamMembers}
              assignableDrivers={assignableDrivers}
              locale={locale}
            />

          </div>
    </main>
  );
}