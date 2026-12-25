import { createClient } from '@/lib/supabaseServer';
import { redirect } from 'next/navigation';
import RouteEngine from '@/components/dashboard/RouteEngine';
import { hasDashboardModuleAccess } from '@/lib/dashboardRolePermissions';
import { canUseDispatchEngine, canUseLiveTracking } from '@/lib/subscriptionAccess';
import { checkTrialExpiry } from '@/lib/trialCheck';
import { getTranslations } from '@/lib/translations';
import { geocodeAddressServer } from '@/lib/googleMapsServer';
import { getUserOrganization } from '@/lib/organization';
import { enrichJobsWithDriverAssignments, getAssignableDrivers } from '@/lib/driverAssignments';

export default async function RoutingPage({
  params,
  searchParams,
}: {
  params: Promise<{ lng?: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  const resolvedParams = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const initialTab = resolvedSearchParams.tab;
  const locale = resolvedParams.lng ?? 'en';
  const translations = getTranslations(locale);

  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { organization: org, role } = await getUserOrganization(user.id);
  if (!org) redirect(`/${locale}/auth/access-pending`);

  const canAccessDispatch = await hasDashboardModuleAccess(org.id, role, 'dispatch');
  if (!canAccessDispatch) {
    redirect(`/${locale}/dashboard`);
  }

  if (!canUseDispatchEngine(org.subscription_status)) {
    redirect(`/${locale}/dashboard?restricted=true`);
  }

  const canAccessLiveTracking = canUseLiveTracking(org.subscription_status);

  // Verify trial lifecycle
  const trial = checkTrialExpiry(org.trial_starts_at, org.subscription_status);
  if (trial.isExpired) {
    redirect(`/${locale}/dashboard?expired=true`);
  }

  // Fetch customer assets, active fleet vehicles, and assignable drivers (including owner) in parallel
  const [customersResponse, trucksResponse, assignableDrivers] = await Promise.all([
    supabase.from('customers').select('id').eq('organization_id', org.id),
    supabase
      .from('trucks')
      .select('id, name, plate_number, assigned_driver_id, driver_name, driver_email')
      .eq('organization_id', org.id)
      .eq('is_active', true),
    getAssignableDrivers(org.id),
  ]);

  const customers = customersResponse.data || [];
  const trucks = trucksResponse.data || [];
  const drivers = assignableDrivers.map((d) => ({
    id: d.key,
    name: d.name,
    email: d.email,
    role: d.role || 'driver',
    phone: d.phone || null,
  }));
  const customerIds = customers.map(c => c.id);

  const propertiesResponse = customerIds.length > 0
    ? await supabase.from('properties').select('id').in('customer_id', customerIds)
    : { data: [] };
  const propertyIds = propertiesResponse.data?.map(p => p.id) || [];

  // UPDATED: Added truck_id to the field selection parameters
  const { data: rawJobs } = propertyIds.length > 0
    ? await supabase
        .from('jobs')
        .select('*, truck_id, properties(street_address, city, state, zip_code, latitude, longitude, customer_id, customers(first_name, last_name, company_name))')
        .in('property_id', propertyIds)
        .order('scheduled_date', { ascending: true })
    : { data: [] };

  const geocodedByPropertyId = new Map<string, { latitude: number; longitude: number }>();

  if (rawJobs && rawJobs.length > 0) {
    const missingCoordinateProperties = Array.from(
      new Map(
        rawJobs
          .filter((job) => {
            const hasCoordinates = job.properties?.latitude !== null && job.properties?.longitude !== null;
            return !hasCoordinates && !!job.property_id && !!job.properties?.street_address;
          })
          .map((job) => {
            const fullAddress = [
              job.properties?.street_address,
              job.properties?.city,
              job.properties?.state,
              job.properties?.zip_code,
            ]
              .filter(Boolean)
              .join(', ');
            return [job.property_id as string, fullAddress];
          })
      ).entries()
    );

    await Promise.all(
      missingCoordinateProperties.map(async ([propertyId, streetAddress]) => {
        const geocoded = await geocodeAddressServer(streetAddress);
        if (geocoded.latitude === null || geocoded.longitude === null) return;

        geocodedByPropertyId.set(propertyId, {
          latitude: geocoded.latitude,
          longitude: geocoded.longitude,
        });

        await supabase
          .from('properties')
          .update({
            latitude: geocoded.latitude,
            longitude: geocoded.longitude,
          })
          .eq('id', propertyId);
      })
    );
  }

  const enrichedRawJobs = await enrichJobsWithDriverAssignments(org.id, rawJobs || []);

  const jobs = enrichedRawJobs
    ? enrichedRawJobs
      .filter((job) => job.status !== 'archived')
      .map((job) => {
        const hasCoordinates = job.properties?.latitude !== null && job.properties?.longitude !== null;
        if (hasCoordinates || !job.property_id) return job;

        const cachedCoordinates = geocodedByPropertyId.get(job.property_id as string);
        if (!cachedCoordinates) return job;

        return {
          ...job,
          properties: {
            ...job.properties,
            latitude: cachedCoordinates.latitude,
            longitude: cachedCoordinates.longitude,
          },
        };
      })
      .sort((a, b) => {
        const aOrder = (a as any).route_order;
        const bOrder = (b as any).route_order;
        if (aOrder !== null && aOrder !== undefined && bOrder !== null && bOrder !== undefined) {
          return aOrder - bOrder;
        }
        if (aOrder !== null && aOrder !== undefined) return -1;
        if (bOrder !== null && bOrder !== undefined) return 1;
        const aTime = a.scheduled_date ? new Date(a.scheduled_date).getTime() : 0;
        const bTime = b.scheduled_date ? new Date(b.scheduled_date).getTime() : 0;
        return aTime - bTime;
      })
    : [];

  return (
    <main className="flex-1 overflow-y-auto">
      <div className="w-full px-6 md:px-10 pt-10 pb-8 grid grid-cols-1 gap-4 sm:gap-6 md:gap-6 text-left">
        <RouteEngine
          orgId={org.id}
          jobs={jobs || []}
          trucks={trucks}
          drivers={drivers}
          locale={locale}
          initialTab={initialTab}
          maxStopsPerTruck={org.max_jobs_per_truck ?? 4}
          autoOptimizeDriveRoutes={org.auto_optimize_drive_routes ?? true}
          canAccessLiveTracking={canAccessLiveTracking}
        />
      </div>
    </main>
  );
}