import { createAdminClient } from '@/lib/supabaseAdmin';

export interface AssignableDriver {
  key: string; // user_id when available, otherwise lowercased email
  userId: string | null;
  name: string;
  email: string;
  role: string;
  phone: string | null;
  status: 'accepted' | 'pending';
}

export interface JobDriverAssignment {
  driverId: string | null;
  driverEmail: string;
  driverName: string;
  assignedAt?: string;
}

export interface DriverShiftRecord {
  driverKey: string;
  driverUserId: string | null;
  driverEmail: string;
  driverName: string;
  vehicleId?: string | null;
  isActive: boolean;
  startedAt: string | null;
  endedAt: string | null;
}

export interface DriverShiftLogEntry {
  id: string;
  driverKey: string;
  driverUserId: string | null;
  driverEmail: string;
  driverName: string;
  vehicleId: string | null;
  status: 'active' | 'ended';
  startedAt: string;
  endedAt: string | null;
}

export interface VehicleLockInfo {
  vehicleId: string;
  driverKey: string;
  driverUserId: string | null;
  driverEmail: string;
  driverName: string;
  reason: 'on_shift' | 'assigned';
}

export interface TruckDriverMeta {
  id: string;
  name?: string | null;
  plate_number?: string | null;
  assigned_driver_id?: string | null;
  driver_email?: string | null;
  driver_name?: string | null;
}

const JOB_ASSIGNMENTS_EVENT_TYPE = 'job_driver_assignments';
const DRIVER_SHIFTS_EVENT_TYPE = 'driver_shift_state';

function isMissingColumnError(error: { code?: string | null; message?: string | null } | null | undefined, col: string) {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (msg.includes(col.toLowerCase()) && (msg.includes('does not exist') || msg.includes('schema cache')))
  );
}

function isMissingTableError(error: { code?: string | null; message?: string | null } | null | undefined, table: string) {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    (msg.includes(table.toLowerCase()) && (msg.includes('does not exist') || msg.includes('schema cache')))
  );
}

export function normalizeDriverEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function getDriverKey(userId?: string | null, email?: string | null): string {
  if (userId && userId.trim()) return userId.trim();
  return normalizeDriverEmail(email);
}

export function driverMatchesJob(
  driver: Pick<AssignableDriver, 'key' | 'userId' | 'email'>,
  job: {
    assigned_driver_id?: string | null;
    assigned_driver_email?: string | null;
  }
): boolean {
  if (driver.userId && job.assigned_driver_id && driver.userId === job.assigned_driver_id) {
    return true;
  }
  const driverEmail = normalizeDriverEmail(driver.email);
  const jobEmail = normalizeDriverEmail(job.assigned_driver_email);
  if (driverEmail && jobEmail && driverEmail === jobEmail) {
    return true;
  }
  return false;
}

/**
 * Returns every assignable team member in the organization, including the workspace Owner
 * as well as accepted organization_users and pending invitations.
 */
export async function getAssignableDrivers(organizationId: string): Promise<AssignableDriver[]> {
  const admin = createAdminClient();

  const [orgRes, orgUsersRes, invitesRes] = await Promise.all([
    admin.from('organizations').select('owner_id').eq('id', organizationId).maybeSingle(),
    admin
      .from('organization_users')
      .select('user_id, role, created_at')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: true }),
    admin
      .from('organization_invitations')
      .select('email, role, created_at')
      .eq('organization_id', organizationId)
      .is('accepted_at', null)
      .order('created_at', { ascending: false }),
  ]);

  const ownerId = orgRes.data?.owner_id || null;
  const orgUsers = orgUsersRes.data || [];
  const pendingInvites = invitesRes.data || [];

  const userIdsSet = new Set<string>();
  if (ownerId) userIdsSet.add(ownerId);
  orgUsers.forEach((ou) => {
    if (ou.user_id) userIdsSet.add(ou.user_id);
  });
  const allUserIds = Array.from(userIdsSet);

  const [profilesRes, authUsersList] = await Promise.all([
    allUserIds.length > 0
      ? admin
          .from('user_profiles')
          .select('user_id, first_name, last_name, phone')
          .in('user_id', allUserIds)
      : Promise.resolve({ data: [] as any[] }),
    Promise.all(
      allUserIds.map(async (uid) => {
        try {
          const { data } = await admin.auth.admin.getUserById(uid);
          return data?.user || null;
        } catch {
          return null;
        }
      })
    ),
  ]);

  const profileMap = new Map<string, { first_name?: string | null; last_name?: string | null; phone?: string | null }>();
  (profilesRes.data || []).forEach((p: any) => {
    if (p?.user_id) profileMap.set(p.user_id, p);
  });

  const authMap = new Map<string, { id: string; email?: string | null; fullName?: string | null }>();
  authUsersList.forEach((u) => {
    if (u?.id) {
      authMap.set(u.id, {
        id: u.id,
        email: u.email || null,
        fullName: (u.user_metadata as any)?.full_name || (u.user_metadata as any)?.name || null,
      });
    }
  });

  const roleByUserId = new Map<string, string>();
  orgUsers.forEach((ou) => {
    if (ou.user_id) roleByUserId.set(ou.user_id, ou.role || 'driver');
  });
  if (ownerId) {
    roleByUserId.set(ownerId, 'owner');
  }

  const seenEmails = new Set<string>();
  const drivers: AssignableDriver[] = [];

  // Put drivers first, then other staff, then owner (or keep a predictable order: drivers -> staff -> owner)
  const buildFromUserId = (uid: string): AssignableDriver | null => {
    const auth = authMap.get(uid);
    const email = normalizeDriverEmail(auth?.email);
    if (!email) return null;
    if (seenEmails.has(email)) return null;
    seenEmails.add(email);

    const profile = profileMap.get(uid);
    const profileName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim();
    const displayName = profileName || auth?.fullName || email;

    return {
      key: uid,
      userId: uid,
      name: displayName,
      email,
      role: roleByUserId.get(uid) || 'driver',
      phone: profile?.phone || null,
      status: 'accepted',
    };
  };

  allUserIds.forEach((uid) => {
    const entry = buildFromUserId(uid);
    if (entry) drivers.push(entry);
  });

  pendingInvites.forEach((inv) => {
    const email = normalizeDriverEmail(inv.email);
    if (!email || seenEmails.has(email)) return;
    seenEmails.add(email);
    drivers.push({
      key: email,
      userId: null,
      name: email,
      email,
      role: inv.role || 'driver',
      phone: null,
      status: 'pending',
    });
  });

  // Sort: drivers first, then alphabetically by name
  drivers.sort((a, b) => {
    const aIsDriver = a.role.toLowerCase() === 'driver' ? 0 : 1;
    const bIsDriver = b.role.toLowerCase() === 'driver' ? 0 : 1;
    if (aIsDriver !== bIsDriver) return aIsDriver - bIsDriver;
    return a.name.localeCompare(b.name);
  });

  return drivers;
}

async function loadFallbackAssignmentsMap(organizationId: string): Promise<Record<string, JobDriverAssignment>> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('audit_logs')
    .select('metadata')
    .eq('organization_id', organizationId)
    .eq('event_type', JOB_ASSIGNMENTS_EVENT_TYPE)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const raw = (data?.metadata as any)?.assignments;
  if (!raw || typeof raw !== 'object') return {};
  return raw as Record<string, JobDriverAssignment>;
}

async function saveFallbackAssignmentsMap(
  organizationId: string,
  assignments: Record<string, JobDriverAssignment>,
  actorUserId?: string | null,
  actorEmail?: string | null
): Promise<void> {
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from('audit_logs')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('event_type', JOB_ASSIGNMENTS_EVENT_TYPE)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const payload = { assignments, updated_at: new Date().toISOString() };

  if (existing?.id) {
    await admin
      .from('audit_logs')
      .update({
        metadata: payload,
        actor_user_id: actorUserId || null,
        actor_email: actorEmail || null,
      })
      .eq('id', existing.id);
  } else {
    await admin.from('audit_logs').insert({
      event_type: JOB_ASSIGNMENTS_EVENT_TYPE,
      organization_id: organizationId,
      actor_user_id: actorUserId || null,
      actor_email: actorEmail || null,
      metadata: payload,
    });
  }
}

/**
 * Merges DB-level assigned_driver_* columns (if present) with fallback assignments stored in audit_logs.
 */
export async function enrichJobsWithDriverAssignments<T extends Record<string, any>>(
  organizationId: string,
  jobs: T[]
): Promise<Array<T & { assigned_driver_id: string | null; assigned_driver_email: string | null; assigned_driver_name: string | null }>> {
  if (!jobs || jobs.length === 0) return [];
  const fallbackMap = await loadFallbackAssignmentsMap(organizationId);

  return jobs.map((job) => {
    const dbDriverId = job.assigned_driver_id || null;
    const dbDriverEmail = job.assigned_driver_email || null;
    const dbDriverName = job.assigned_driver_name || null;

    if (dbDriverId || dbDriverEmail) {
      return {
        ...job,
        assigned_driver_id: dbDriverId,
        assigned_driver_email: dbDriverEmail,
        assigned_driver_name: dbDriverName,
      };
    }

    const fb = fallbackMap[job.id];
    if (fb && (fb.driverId || fb.driverEmail)) {
      return {
        ...job,
        assigned_driver_id: fb.driverId || null,
        assigned_driver_email: fb.driverEmail || null,
        assigned_driver_name: fb.driverName || null,
      };
    }

    return {
      ...job,
      assigned_driver_id: null,
      assigned_driver_email: null,
      assigned_driver_name: null,
    };
  });
}

/**
 * Persists a job -> driver assignment (or unassignment when driver is null).
 * Writes to jobs.assigned_driver_* if those columns exist, and transparently
 * falls back to audit_logs when the migration hasn't been applied yet.
 */
export async function saveJobDriverAssignment(
  organizationId: string,
  jobId: string,
  driver: AssignableDriver | null,
  actorUserId?: string | null,
  actorEmail?: string | null
): Promise<{ success: boolean; error?: string }> {
  const admin = createAdminClient();

  const { error: updateErr } = await admin
    .from('jobs')
    .update({
      assigned_driver_id: driver?.userId || null,
      assigned_driver_email: driver?.email || null,
      assigned_driver_name: driver?.name || null,
    } as any)
    .eq('id', jobId);

  if (!updateErr) {
    // Also keep fallback map clean if an older fallback entry existed for this job
    const fallbackMap = await loadFallbackAssignmentsMap(organizationId);
    if (fallbackMap[jobId]) {
      delete fallbackMap[jobId];
      await saveFallbackAssignmentsMap(organizationId, fallbackMap, actorUserId, actorEmail);
    }
    return { success: true };
  }

  if (!isMissingColumnError(updateErr, 'assigned_driver')) {
    return { success: false, error: updateErr.message };
  }

  // Fallback persistence in audit_logs
  const fallbackMap = await loadFallbackAssignmentsMap(organizationId);
  if (driver) {
    fallbackMap[jobId] = {
      driverId: driver.userId,
      driverEmail: driver.email,
      driverName: driver.name,
      assignedAt: new Date().toISOString(),
    };
  } else {
    delete fallbackMap[jobId];
  }

  await saveFallbackAssignmentsMap(organizationId, fallbackMap, actorUserId, actorEmail);
  return { success: true };
}

/**
 * Computes which driver currently holds each vehicle (either via active shift or dispatcher/driver reservation).
 */
export function computeVehicleLocks(
  trucks: TruckDriverMeta[],
  shifts: Record<string, DriverShiftRecord>
): Record<string, VehicleLockInfo> {
  const locks: Record<string, VehicleLockInfo> = {};

  // 1. Active shifts take highest priority
  Object.values(shifts || {}).forEach((shift) => {
    if (shift?.isActive && shift.vehicleId) {
      locks[shift.vehicleId] = {
        vehicleId: shift.vehicleId,
        driverKey: shift.driverKey || getDriverKey(shift.driverUserId, shift.driverEmail),
        driverUserId: shift.driverUserId || null,
        driverEmail: normalizeDriverEmail(shift.driverEmail),
        driverName: shift.driverName || shift.driverEmail,
        reason: 'on_shift',
      };
    }
  });

  // 2. Vehicle-level reservation (trucks.assigned_driver_id / driver_email)
  (trucks || []).forEach((truck) => {
    if (locks[truck.id]) return;
    const email = normalizeDriverEmail(truck.driver_email);
    const uid = truck.assigned_driver_id || null;
    if (!uid && !email) return;

    const driverKey = getDriverKey(uid, email);
    const shiftForDriver = shifts?.[driverKey];
    locks[truck.id] = {
      vehicleId: truck.id,
      driverKey,
      driverUserId: uid,
      driverEmail: email,
      driverName: truck.driver_name || email || 'Driver',
      reason: shiftForDriver?.isActive ? 'on_shift' : 'assigned',
    };
  });

  return locks;
}

/**
 * Checks whether a lock belongs to the same driver.
 */
export function isLockOwnedByDriver(
  lock: VehicleLockInfo | undefined,
  driver: Pick<AssignableDriver, 'key' | 'userId' | 'email'>
): boolean {
  if (!lock) return false;
  if (driver.userId && lock.driverUserId && driver.userId === lock.driverUserId) return true;
  const driverEmail = normalizeDriverEmail(driver.email);
  if (driverEmail && lock.driverEmail && driverEmail === lock.driverEmail) return true;
  if (driver.key && lock.driverKey && driver.key === lock.driverKey) return true;
  return false;
}

/**
 * Releases any vehicles in `trucks` currently assigned to the given driver
 * (optionally keeping `exceptVehicleId` assigned).
 */
export async function releaseDriverVehicles(
  organizationId: string,
  driver: Pick<AssignableDriver, 'userId' | 'email'>,
  exceptVehicleId?: string | null
): Promise<void> {
  const admin = createAdminClient();
  const email = normalizeDriverEmail(driver.email);

  const { data: orgTrucks } = await admin
    .from('trucks')
    .select('id, assigned_driver_id, driver_email')
    .eq('organization_id', organizationId);

  const toRelease = (orgTrucks || [])
    .filter((t: any) => {
      if (exceptVehicleId && t.id === exceptVehicleId) return false;
      const matchesUid = Boolean(driver.userId && t.assigned_driver_id === driver.userId);
      const matchesEmail = Boolean(email && normalizeDriverEmail(t.driver_email) === email);
      return matchesUid || matchesEmail;
    })
    .map((t: any) => t.id);

  if (toRelease.length === 0) return;

  await admin
    .from('trucks')
    .update({
      assigned_driver_id: null,
      driver_name: null,
      driver_email: null,
    } as any)
    .in('id', toRelease)
    .eq('organization_id', organizationId);
}

/**
 * Loads active/latest shift state per driver key for the organization.
 */
export async function loadDriverShiftStates(organizationId: string): Promise<Record<string, DriverShiftRecord>> {
  const admin = createAdminClient();

  const { data, error } = await admin
    .from('driver_shifts')
    .select('driver_user_id, driver_email, driver_name, vehicle_id, status, started_at, ended_at')
    .eq('organization_id', organizationId)
    .order('started_at', { ascending: false })
    .limit(100);

  if (!error && Array.isArray(data)) {
    const map: Record<string, DriverShiftRecord> = {};
    for (const row of data) {
      const key = getDriverKey(row.driver_user_id, row.driver_email);
      if (!key || map[key]) continue;
      map[key] = {
        driverKey: key,
        driverUserId: row.driver_user_id || null,
        driverEmail: normalizeDriverEmail(row.driver_email),
        driverName: row.driver_name || row.driver_email,
        vehicleId: (row as any).vehicle_id || null,
        isActive: row.status === 'active' && !row.ended_at,
        startedAt: row.started_at || null,
        endedAt: row.ended_at || null,
      };
    }
    return map;
  }

  if (error && !isMissingTableError(error, 'driver_shifts')) {
    console.warn('[loadDriverShiftStates] Error:', error.message);
    return {};
  }

  // Fallback from audit_logs
  const { data: auditRow } = await admin
    .from('audit_logs')
    .select('metadata')
    .eq('organization_id', organizationId)
    .eq('event_type', DRIVER_SHIFTS_EVENT_TYPE)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const raw = (auditRow?.metadata as any)?.shifts;
  if (!raw || typeof raw !== 'object') return {};
  return raw as Record<string, DriverShiftRecord>;
}

function buildSeededShiftHistoryFromMap(
  shiftsMap: Record<string, DriverShiftRecord>
): DriverShiftLogEntry[] {
  const entries: DriverShiftLogEntry[] = [];
  Object.values(shiftsMap || {}).forEach((shift) => {
    if (!shift?.startedAt) return;
    const key = shift.driverKey || getDriverKey(shift.driverUserId, shift.driverEmail);
    entries.push({
      id: `seed_${key}_${shift.startedAt}`,
      driverKey: key,
      driverUserId: shift.driverUserId || null,
      driverEmail: normalizeDriverEmail(shift.driverEmail),
      driverName: shift.driverName || shift.driverEmail || 'Driver',
      vehicleId: shift.vehicleId || null,
      status: shift.isActive && !shift.endedAt ? 'active' : 'ended',
      startedAt: shift.startedAt,
      endedAt: shift.endedAt || null,
    });
  });
  entries.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  return entries;
}

/**
 * Loads full shift history (timesheet log) for the organization, newest first.
 * Reads from `driver_shifts` when available, falling back to `audit_logs` metadata.history.
 */
export async function loadDriverShiftHistory(
  organizationId: string
): Promise<DriverShiftLogEntry[]> {
  const admin = createAdminClient();

  const { data, error } = await admin
    .from('driver_shifts')
    .select('id, driver_user_id, driver_email, driver_name, vehicle_id, status, started_at, ended_at')
    .eq('organization_id', organizationId)
    .order('started_at', { ascending: false })
    .limit(500);

  if (!error && Array.isArray(data)) {
    return data
      .filter((row) => Boolean(row.started_at))
      .map((row) => {
        const key = getDriverKey(row.driver_user_id, row.driver_email);
        return {
          id: String(row.id),
          driverKey: key,
          driverUserId: row.driver_user_id || null,
          driverEmail: normalizeDriverEmail(row.driver_email),
          driverName: row.driver_name || row.driver_email || 'Driver',
          vehicleId: (row as any).vehicle_id || null,
          status: row.status === 'active' && !row.ended_at ? 'active' : 'ended',
          startedAt: row.started_at,
          endedAt: row.ended_at || null,
        };
      });
  }

  if (error && !isMissingTableError(error, 'driver_shifts')) {
    console.warn('[loadDriverShiftHistory] Error:', error.message);
    return [];
  }

  // Fallback from audit_logs
  const { data: auditRow } = await admin
    .from('audit_logs')
    .select('metadata')
    .eq('organization_id', organizationId)
    .eq('event_type', DRIVER_SHIFTS_EVENT_TYPE)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const meta = (auditRow?.metadata as any) || {};
  if (Array.isArray(meta.history) && meta.history.length > 0) {
    return (meta.history as DriverShiftLogEntry[])
      .filter((entry) => Boolean(entry?.startedAt))
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }

  if (meta.shifts && typeof meta.shifts === 'object') {
    return buildSeededShiftHistoryFromMap(meta.shifts as Record<string, DriverShiftRecord>);
  }

  return [];
}

/**
 * Persists Start Shift or End Shift for a driver.
 */
export async function saveDriverShiftAction(
  organizationId: string,
  driver: Pick<AssignableDriver, 'key' | 'userId' | 'email' | 'name'>,
  action: 'start' | 'end',
  actorUserId?: string | null,
  actorEmail?: string | null,
  vehicleId?: string | null
): Promise<{ success: boolean; shift?: DriverShiftRecord; error?: string }> {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const driverKey = driver.key || getDriverKey(driver.userId, driver.email);
  const email = normalizeDriverEmail(driver.email);

  if (action === 'start') {
    // End any previously active shift for this driver in driver_shifts first
    const { error: closeErr } = await admin
      .from('driver_shifts')
      .update({ status: 'ended', ended_at: nowIso, updated_at: nowIso })
      .eq('organization_id', organizationId)
      .eq('driver_email', email)
      .eq('status', 'active');

    if (!closeErr) {
      const { error: insertErr } = await admin.from('driver_shifts').insert({
        organization_id: organizationId,
        driver_user_id: driver.userId,
        driver_email: email,
        driver_name: driver.name,
        vehicle_id: vehicleId || null,
        status: 'active',
        started_at: nowIso,
      });

      if (!insertErr) {
        return {
          success: true,
          shift: {
            driverKey,
            driverUserId: driver.userId,
            driverEmail: email,
            driverName: driver.name,
            vehicleId: vehicleId || null,
            isActive: true,
            startedAt: nowIso,
            endedAt: null,
          },
        };
      }
      if (!isMissingTableError(insertErr, 'driver_shifts') && !isMissingColumnError(insertErr, 'vehicle_id')) {
        return { success: false, error: insertErr.message };
      }
    } else if (!isMissingTableError(closeErr, 'driver_shifts')) {
      return { success: false, error: closeErr.message };
    }
  } else {
    const { error: endErr } = await admin
      .from('driver_shifts')
      .update({ status: 'ended', ended_at: nowIso, updated_at: nowIso })
      .eq('organization_id', organizationId)
      .eq('driver_email', email)
      .eq('status', 'active');

    if (!endErr) {
      return {
        success: true,
        shift: {
          driverKey,
          driverUserId: driver.userId,
          driverEmail: email,
          driverName: driver.name,
          vehicleId: null,
          isActive: false,
          startedAt: null,
          endedAt: nowIso,
        },
      };
    }
    if (!isMissingTableError(endErr, 'driver_shifts')) {
      return { success: false, error: endErr.message };
    }
  }

  // Fallback persistence in audit_logs
  const { data: existing } = await admin
    .from('audit_logs')
    .select('id, metadata')
    .eq('organization_id', organizationId)
    .eq('event_type', DRIVER_SHIFTS_EVENT_TYPE)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const currentShifts: Record<string, DriverShiftRecord> =
    existing?.metadata && typeof (existing.metadata as any).shifts === 'object'
      ? { ...((existing.metadata as any).shifts as Record<string, DriverShiftRecord>) }
      : {};

  const existingHistoryRaw = (existing?.metadata as any)?.history;
  const currentHistory: DriverShiftLogEntry[] = Array.isArray(existingHistoryRaw)
    ? [...(existingHistoryRaw as DriverShiftLogEntry[])]
    : buildSeededShiftHistoryFromMap(currentShifts);

  const prevShift = currentShifts[driverKey];
  const nextShift: DriverShiftRecord =
    action === 'start'
      ? {
          driverKey,
          driverUserId: driver.userId,
          driverEmail: email,
          driverName: driver.name,
          vehicleId: vehicleId || null,
          isActive: true,
          startedAt: nowIso,
          endedAt: null,
        }
      : {
          driverKey,
          driverUserId: driver.userId,
          driverEmail: email,
          driverName: driver.name,
          vehicleId: null,
          isActive: false,
          startedAt: prevShift?.startedAt || null,
          endedAt: nowIso,
        };

  currentShifts[driverKey] = nextShift;

  const matchesHistoryDriver = (entry: DriverShiftLogEntry) =>
    entry.driverKey === driverKey ||
    (Boolean(driver.userId) && entry.driverUserId === driver.userId) ||
    (Boolean(email) && normalizeDriverEmail(entry.driverEmail) === email);

  if (action === 'start') {
    // Close any open entries for this driver first
    for (let i = 0; i < currentHistory.length; i++) {
      if (matchesHistoryDriver(currentHistory[i]) && currentHistory[i].status === 'active') {
        currentHistory[i] = {
          ...currentHistory[i],
          status: 'ended',
          endedAt: currentHistory[i].endedAt || nowIso,
        };
      }
    }
    currentHistory.unshift({
      id: `shift_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      driverKey,
      driverUserId: driver.userId,
      driverEmail: email,
      driverName: driver.name,
      vehicleId: vehicleId || null,
      status: 'active',
      startedAt: nowIso,
      endedAt: null,
    });
  } else {
    let closedExisting = false;
    for (let i = 0; i < currentHistory.length; i++) {
      if (matchesHistoryDriver(currentHistory[i]) && currentHistory[i].status === 'active') {
        currentHistory[i] = {
          ...currentHistory[i],
          status: 'ended',
          endedAt: nowIso,
        };
        closedExisting = true;
        break;
      }
    }
    if (!closedExisting && prevShift?.startedAt) {
      currentHistory.unshift({
        id: `shift_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        driverKey,
        driverUserId: driver.userId,
        driverEmail: email,
        driverName: driver.name,
        vehicleId: prevShift.vehicleId || null,
        status: 'ended',
        startedAt: prevShift.startedAt,
        endedAt: nowIso,
      });
    }
  }

  const trimmedHistory = currentHistory.slice(0, 500);

  const payload = { shifts: currentShifts, history: trimmedHistory, updated_at: nowIso };
  if (existing?.id) {
    await admin
      .from('audit_logs')
      .update({
        metadata: payload,
        actor_user_id: actorUserId || null,
        actor_email: actorEmail || null,
      })
      .eq('id', existing.id);
  } else {
    await admin.from('audit_logs').insert({
      event_type: DRIVER_SHIFTS_EVENT_TYPE,
      organization_id: organizationId,
      actor_user_id: actorUserId || null,
      actor_email: actorEmail || null,
      metadata: payload,
    });
  }

  return { success: true, shift: nextShift };
}
