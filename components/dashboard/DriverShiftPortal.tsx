'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import CompleteJobModal from '@/components/dashboard/CompleteJobModal';
import {
  assignDriverToJob,
  assignVehicleToDriverJobs,
  setDriverShiftState,
  updateJobStatusByDriver,
} from '@/app/actions';
import type {
  AssignableDriver,
  DriverShiftLogEntry,
  DriverShiftRecord,
  VehicleLockInfo,
} from '@/lib/driverAssignments';
import {
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  LogOut,
  MapPin,
  MoreHorizontal,
  Navigation,
  Phone,
  Play,
  RotateCcw,
  User,
  UserMinus,
} from 'lucide-react';

interface CustomerSummary {
  first_name?: string | null;
  last_name?: string | null;
  company_name?: string | null;
  phone?: string | null;
  email?: string | null;
}

interface JobProperty {
  street_address: string;
  city?: string | null;
  state?: string | null;
  zip_code?: string | null;
  latitude: number | null;
  longitude: number | null;
  customer_id?: string | null;
  customers?: CustomerSummary | null;
}

export interface ShiftVehicle {
  id: string;
  name: string;
  plate_number: string | null;
  status?: string | null;
}

export interface ShiftJob {
  id: string;
  truck_id?: string | null;
  job_type: string;
  status: string;
  scheduled_date?: string | null;
  notes?: string | null;
  cost_amount?: number | null;
  assigned_driver_id?: string | null;
  assigned_driver_email?: string | null;
  assigned_driver_name?: string | null;
  properties?: JobProperty | null;
}

interface DriverShiftPortalProps {
  drivers: AssignableDriver[];
  vehicles: ShiftVehicle[];
  initialVehicleLocks: Record<string, VehicleLockInfo>;
  jobs: ShiftJob[];
  initialShifts: Record<string, DriverShiftRecord>;
  initialShiftHistory?: DriverShiftLogEntry[];
  currentDriverKey: string;
  canManageDrivers: boolean;
  isOwner?: boolean;
  locale?: string;
}

function matchesLockOwner(
  lock: VehicleLockInfo | undefined,
  driver: AssignableDriver | undefined
): boolean {
  if (!lock || !driver) return false;
  if (driver.userId && lock.driverUserId && driver.userId === lock.driverUserId) return true;
  const driverEmail = (driver.email || '').trim().toLowerCase();
  if (driverEmail && lock.driverEmail && driverEmail === lock.driverEmail.toLowerCase()) return true;
  return Boolean(driver.key && lock.driverKey && driver.key === lock.driverKey);
}

function matchesDriver(driver: AssignableDriver | undefined, job: ShiftJob): boolean {
  if (!driver) return false;
  if (driver.userId && job.assigned_driver_id && driver.userId === job.assigned_driver_id) {
    return true;
  }
  const driverEmail = (driver.email || '').trim().toLowerCase();
  const jobEmail = (job.assigned_driver_email || '').trim().toLowerCase();
  return Boolean(driverEmail && jobEmail && driverEmail === jobEmail);
}

function formatScheduledDate(dateStr?: string | null, isEs = false): string {
  if (!dateStr) return '—';
  const parts = dateStr.slice(0, 10).split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.toLocaleDateString(isEs ? 'es-ES' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return dateStr;
}

function formatClockTime(isoStr?: string | null, isEs = false): string {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString(isEs ? 'es-ES' : 'en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatTimer(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds
    .toString()
    .padStart(2, '0')}`;
}

function formatDurationHuman(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
  }
  if (minutes > 0) {
    return `${minutes}m`;
  }
  return safeSeconds > 0 ? '< 1m' : '0m';
}

function getLocalDateKey(isoStr: string): string {
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr.slice(0, 10);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatTimesheetDateHeader(
  dateKey: string,
  isEs: boolean
): { label: string; isToday: boolean; isYesterday: boolean } {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return { label: dateKey, isToday: false, isYesterday: false };
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const todayKey = getLocalDateKey(now.toISOString());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday.toISOString());

  const label = dt.toLocaleDateString(isEs ? 'es-ES' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return {
    label,
    isToday: dateKey === todayKey,
    isYesterday: dateKey === yesterdayKey,
  };
}

function matchesShiftEntryDriver(
  entry: DriverShiftLogEntry,
  driver: AssignableDriver | undefined
): boolean {
  if (!driver) return false;
  if (driver.userId && entry.driverUserId && driver.userId === entry.driverUserId) return true;
  const driverEmail = (driver.email || '').trim().toLowerCase();
  const entryEmail = (entry.driverEmail || '').trim().toLowerCase();
  if (driverEmail && entryEmail && driverEmail === entryEmail) return true;
  return Boolean(driver.key && entry.driverKey && driver.key === entry.driverKey);
}

function getShiftDurationSeconds(entry: DriverShiftLogEntry, nowMs: number): number {
  const startMs = new Date(entry.startedAt).getTime();
  if (Number.isNaN(startMs)) return 0;
  if (entry.status === 'active' && !entry.endedAt) {
    return Math.max(0, Math.floor((nowMs - startMs) / 1000));
  }
  const endMs = entry.endedAt ? new Date(entry.endedAt).getTime() : startMs;
  if (Number.isNaN(endMs)) return 0;
  return Math.max(0, Math.floor((endMs - startMs) / 1000));
}

function formatJobDisplayNotes(notes?: string | null): string | null {
  if (!notes) return null;
  const cleaned = notes
    .replace(/\[ESTIMATE_CONVERSION_ID:[^\]]+\]/gi, '')
    .replace(/Convertido autom[aá]ticamente desde Cotizaci[oó]n\.?\s*/gi, '')
    .replace(/Automatically converted from (?:Estimate|Quote)\.?\s*/gi, '')
    .replace(/Notas originales:\s*/gi, '')
    .replace(/Original notes:\s*/gi, '')
    .trim();

  if (!cleaned || /^(ninguna\.?|none\.?|n\/a)$/i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

interface DriverJobRowActionsProps {
  job: ShiftJob;
  mapsUrl: string;
  customerPhone?: string | null;
  isCompleted: boolean;
  isInProgress: boolean;
  isUpdating: boolean;
  canManageDrivers: boolean;
  isEs: boolean;
  onStatusChange: (jobId: string, newStatus: 'scheduled' | 'dispatched' | 'completed') => void;
  onRequestComplete: (job: ShiftJob) => void;
  onUnassign: (jobId: string) => void;
}

function DriverJobRowActions({
  job,
  mapsUrl,
  customerPhone,
  isCompleted,
  isInProgress,
  isUpdating,
  canManageDrivers,
  isEs,
  onStatusChange,
  onRequestComplete,
  onUnassign,
}: DriverJobRowActionsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; right: number; openUpward: boolean } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const handleToggle = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 180;
    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      right: Math.max(12, window.innerWidth - rect.right),
      openUpward,
    });
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const handleScrollOrResize = () => setIsOpen(false);

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen]);

  return (
    <div className="inline-flex items-center justify-end gap-1.5">
      {/* Single primary icon action */}
      {!isCompleted ? (
        !isInProgress ? (
          <button
            type="button"
            onClick={() => onStatusChange(job.id, 'dispatched')}
            disabled={isUpdating}
            title={isEs ? 'Iniciar trabajo' : 'Start Job'}
            aria-label={isEs ? 'Iniciar trabajo' : 'Start Job'}
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-amber-500 hover:bg-amber-600 text-white shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            <Play className="w-4 h-4 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onRequestComplete(job)}
            disabled={isUpdating}
            title={isEs ? 'Completar trabajo' : 'Complete Job'}
            aria-label={isEs ? 'Completar trabajo' : 'Complete Job'}
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
          </button>
        )
      ) : (
        <button
          type="button"
          onClick={() => onStatusChange(job.id, 'scheduled')}
          disabled={isUpdating}
          title={isEs ? 'Reabrir trabajo' : 'Reopen Job'}
          aria-label={isEs ? 'Reabrir trabajo' : 'Reopen Job'}
          className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 border border-slate-200 shadow-2xs transition cursor-pointer disabled:opacity-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Three-dot secondary actions menu */}
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        disabled={isUpdating}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={isEs ? 'Más acciones' : 'More actions'}
        title={isEs ? 'Más acciones' : 'More actions'}
        className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border transition cursor-pointer disabled:opacity-50 ${
          isOpen
            ? 'bg-slate-100 text-slate-900 border-slate-300 shadow-xs'
            : 'bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50 border-slate-200 shadow-2xs'
        }`}
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {isOpen && coords && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-orientation="vertical"
            style={{
              position: 'fixed',
              top: coords.openUpward ? undefined : `${coords.top}px`,
              bottom: coords.openUpward ? `${window.innerHeight - coords.top}px` : undefined,
              right: `${coords.right}px`,
              zIndex: 9999,
            }}
            className="w-48 bg-white rounded-xl shadow-xl border border-slate-200/80 p-1.5"
          >
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors"
            >
              <Navigation className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{isEs ? 'Navegar (Maps)' : 'Navigate'}</span>
            </a>

            {customerPhone && (
              <a
                href={`tel:${customerPhone}`}
                role="menuitem"
                onClick={() => setIsOpen(false)}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors"
              >
                <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{isEs ? 'Llamar cliente' : 'Call Customer'}</span>
              </a>
            )}

            {!isInProgress && !isCompleted && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onRequestComplete(job);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{isEs ? 'Completar trabajo' : 'Complete Job'}</span>
              </button>
            )}

            {isInProgress && !isCompleted && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onStatusChange(job.id, 'scheduled');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-slate-500 shrink-0" />
                <span>{isEs ? 'Volver a programado' : 'Reset to Scheduled'}</span>
              </button>
            )}

            {canManageDrivers && !isCompleted && (
              <>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsOpen(false);
                    onUnassign(job.id);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                >
                  <UserMinus className="w-4 h-4 shrink-0" />
                  <span>{isEs ? 'Desasignar conductor' : 'Unassign Driver'}</span>
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

export default function DriverShiftPortal({
  drivers,
  vehicles,
  initialVehicleLocks,
  jobs: initialJobs,
  initialShifts,
  initialShiftHistory = [],
  currentDriverKey,
  canManageDrivers,
  isOwner = false,
  locale = 'en',
}: DriverShiftPortalProps) {
  const router = useRouter();
  const isEs = locale.toLowerCase().startsWith('es');

  const [jobs, setJobs] = useState<ShiftJob[]>(initialJobs);
  const [shifts, setShifts] = useState<Record<string, DriverShiftRecord>>(initialShifts);
  const [shiftHistory, setShiftHistory] = useState<DriverShiftLogEntry[]>(initialShiftHistory);
  const [vehicleLocks, setVehicleLocks] = useState<Record<string, VehicleLockInfo>>(initialVehicleLocks);

  useEffect(() => {
    setJobs(initialJobs);
  }, [initialJobs]);

  useEffect(() => {
    setShifts(initialShifts);
  }, [initialShifts]);

  useEffect(() => {
    setShiftHistory(initialShiftHistory);
  }, [initialShiftHistory]);

  useEffect(() => {
    setVehicleLocks(initialVehicleLocks);
  }, [initialVehicleLocks]);

  const [selectedDriverKey, setSelectedDriverKey] = useState<string>(() => {
    if (!isOwner) return currentDriverKey;
    if (drivers.some((d) => d.key === currentDriverKey)) return currentDriverKey;
    return drivers[0]?.key || currentDriverKey;
  });

  const activeDriver = useMemo(
    () => drivers.find((d) => d.key === selectedDriverKey) || drivers[0],
    [drivers, selectedDriverKey]
  );

  const activeShift = activeDriver ? shifts[activeDriver.key] : undefined;
  const isShiftActive = Boolean(activeShift?.isActive && activeShift?.startedAt);
  const shiftStartTime = activeShift?.startedAt || null;

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [shiftSubmitting, setShiftSubmitting] = useState<boolean>(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [savingVehicle, setSavingVehicle] = useState<boolean>(false);
  const [isGpsStreaming, setIsGpsStreaming] = useState<boolean>(isShiftActive);
  const [lastPingTime, setLastPingTime] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [updatingJobId, setUpdatingJobId] = useState<string | null>(null);
  const [completingJob, setCompletingJob] = useState<ShiftJob | null>(null);
  const [portalTab, setPortalTab] = useState<'jobs' | 'shifts'>('jobs');
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'completed'>('all');
  const [timesheetRange, setTimesheetRange] = useState<'week' | 'month' | 'all'>('all');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const watchIdRef = useRef<number | null>(null);

  // Sync selected vehicle with active shift, dispatcher reservation, or open jobs (never selecting a vehicle locked by another driver)
  useEffect(() => {
    if (!activeDriver) return;

    // 1. Active shift vehicle
    const shiftVehicleId = shifts[activeDriver.key]?.isActive
      ? shifts[activeDriver.key]?.vehicleId || ''
      : '';
    if (shiftVehicleId && vehicles.some((v) => v.id === shiftVehicleId)) {
      setSelectedVehicleId(shiftVehicleId);
      return;
    }

    // 2. Vehicle reserved/assigned to this driver in DB (dispatcher or previous claim)
    const lockedToDriver = Object.values(vehicleLocks).find((lock) =>
      matchesLockOwner(lock, activeDriver)
    );
    if (lockedToDriver && vehicles.some((v) => v.id === lockedToDriver.vehicleId)) {
      setSelectedVehicleId(lockedToDriver.vehicleId);
      return;
    }

    // 3. Pending job's vehicle, only if not currently locked by another driver
    const assignedToDriver = jobs.filter(
      (j) => j.status !== 'completed' && matchesDriver(activeDriver, j)
    );
    const dbVehicleId = assignedToDriver.find((j) => j.truck_id)?.truck_id || '';
    if (dbVehicleId && vehicles.some((v) => v.id === dbVehicleId)) {
      const lock = vehicleLocks[dbVehicleId];
      if (!lock || matchesLockOwner(lock, activeDriver)) {
        setSelectedVehicleId(dbVehicleId);
        return;
      }
    }

    setSelectedVehicleId('');
  }, [activeDriver?.key, vehicles, vehicleLocks, shifts]);

  // Sync GPS streaming flag with active shift state when switching drivers
  useEffect(() => {
    setIsGpsStreaming(isShiftActive && activeDriver?.key === currentDriverKey);
  }, [isShiftActive, activeDriver?.key, currentDriverKey]);

  // Live elapsed shift timer
  useEffect(() => {
    if (!isShiftActive || !shiftStartTime) {
      setElapsedSeconds(0);
      return;
    }

    const startMs = new Date(shiftStartTime).getTime();
    const updateElapsed = () => {
      const diff = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
      setElapsedSeconds(diff);
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [isShiftActive, shiftStartTime]);

  // Jobs assigned directly to the selected driver, plus open (non-completed) jobs pre-assigned to their reserved vehicle (when not assigned to another driver)
  const driverJobs = useMemo(
    () =>
      jobs.filter((job) => {
        if (matchesDriver(activeDriver, job)) return true;
        if (job.status === 'completed') return false;
        if (!selectedVehicleId || job.truck_id !== selectedVehicleId) return false;
        const hasAssignedDriver = Boolean(job.assigned_driver_id || job.assigned_driver_email);
        return !hasAssignedDriver;
      }),
    [jobs, activeDriver, selectedVehicleId]
  );

  const pendingJobs = useMemo(
    () => driverJobs.filter((j) => j.status !== 'completed'),
    [driverJobs]
  );

  const completedJobs = useMemo(
    () => driverJobs.filter((j) => j.status === 'completed'),
    [driverJobs]
  );

  const displayedJobs = useMemo(() => {
    if (activeTab === 'pending') return pendingJobs;
    if (activeTab === 'completed') return completedJobs;
    return driverJobs;
  }, [activeTab, driverJobs, pendingJobs, completedJobs]);

  const vehicleLabelById = useMemo(() => {
    const map = new Map<string, string>();
    vehicles.forEach((v) => {
      map.set(v.id, `${v.name}${v.plate_number ? ` (${v.plate_number})` : ''}`);
    });
    return map;
  }, [vehicles]);

  const driverShiftEntries = useMemo(() => {
    return shiftHistory
      .filter((entry) => matchesShiftEntryDriver(entry, activeDriver))
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }, [shiftHistory, activeDriver]);

  const hasActiveLogEntry = useMemo(
    () => driverShiftEntries.some((entry) => entry.status === 'active' && !entry.endedAt),
    [driverShiftEntries]
  );

  // Keep live clock ticking when viewing an active shift in the Shift Log tab
  useEffect(() => {
    if (!hasActiveLogEntry) return;
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [hasActiveLogEntry]);

  const filteredShiftEntries = useMemo(() => {
    if (timesheetRange === 'all') return driverShiftEntries;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let cutoffMs = 0;

    if (timesheetRange === 'week') {
      const dayOfWeek = startOfToday.getDay(); // 0 = Sun
      const weekStart = new Date(startOfToday);
      weekStart.setDate(startOfToday.getDate() - dayOfWeek);
      cutoffMs = weekStart.getTime();
    } else if (timesheetRange === 'month') {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      cutoffMs = monthStart.getTime();
    }

    return driverShiftEntries.filter((entry) => {
      const startedMs = new Date(entry.startedAt).getTime();
      return !Number.isNaN(startedMs) && startedMs >= cutoffMs;
    });
  }, [driverShiftEntries, timesheetRange]);

  const groupedTimesheetDays = useMemo(() => {
    const groups = new Map<string, DriverShiftLogEntry[]>();
    filteredShiftEntries.forEach((entry) => {
      const dateKey = getLocalDateKey(entry.startedAt);
      const list = groups.get(dateKey) || [];
      list.push(entry);
      groups.set(dateKey, list);
    });

    return Array.from(groups.entries())
      .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
      .map(([dateKey, entries]) => {
        const totalSeconds = entries.reduce(
          (sum, entry) => sum + getShiftDurationSeconds(entry, nowMs),
          0
        );
        return {
          dateKey,
          entries,
          totalSeconds,
          hasActive: entries.some((entry) => entry.status === 'active' && !entry.endedAt),
        };
      });
  }, [filteredShiftEntries, nowMs]);

  const totalPeriodSeconds = useMemo(
    () => groupedTimesheetDays.reduce((sum, day) => sum + day.totalSeconds, 0),
    [groupedTimesheetDays]
  );

  // Telematics GPS ping keyed by driver
  const sendTelematicsPing = async (lat: number, lng: number, speed = 0) => {
    if (!activeDriver) return;
    try {
      const nextPending = pendingJobs[0];
      const destination = nextPending?.properties?.street_address
        ? `${nextPending.job_type} - ${nextPending.properties.street_address}`
        : isShiftActive
        ? 'On Duty'
        : 'Off Duty';

      const res = await fetch('/api/telematics/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: selectedVehicleId || `driver:${activeDriver.key}`,
          driver: activeDriver.name,
          lat,
          lng,
          speed: Math.round(speed * 2.23694),
          status: speed > 1 ? 'moving' : 'idle',
          destination,
        }),
      });

      if (res.ok) {
        setLastPingTime(new Date().toLocaleTimeString());
        setGpsError(null);
      }
    } catch (err) {
      console.error('Telematics ping error:', err);
    }
  };

  // Start Shift
  const handleStartShift = async () => {
    if (!activeDriver || shiftSubmitting) return;
    if (!selectedVehicleId) {
      alert(
        isEs
          ? 'Por favor selecciona un vehículo antes de iniciar tu turno.'
          : 'Please select a vehicle before starting your shift.'
      );
      return;
    }
    setShiftSubmitting(true);
    try {
      const res = await setDriverShiftState('start', activeDriver.key, selectedVehicleId || null);
      if (res?.error) {
        alert(res.error);
        return;
      }
      if (res?.shift) {
        setShifts((prev) => ({ ...prev, [activeDriver.key]: res.shift! }));
      }
      if (res?.vehicleLocks) {
        setVehicleLocks(res.vehicleLocks);
      }
      if (res?.shiftHistory) {
        setShiftHistory(res.shiftHistory);
      }
      setIsGpsStreaming(true);

      if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            sendTelematicsPing(pos.coords.latitude, pos.coords.longitude, pos.coords.speed || 0);
          },
          () => {
            setGpsError(isEs ? 'Permiso de ubicación denegado' : 'Location permission denied');
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      }
      router.refresh();
    } finally {
      setShiftSubmitting(false);
    }
  };

  // End Shift (also auto-releases the driver's reserved vehicle for other drivers)
  const handleEndShift = async () => {
    if (!activeDriver || shiftSubmitting) return;
    setShiftSubmitting(true);
    try {
      const res = await setDriverShiftState('end', activeDriver.key);
      if (res?.error) {
        alert(res.error);
        return;
      }
      if (res?.shift) {
        setShifts((prev) => ({ ...prev, [activeDriver.key]: res.shift! }));
      }
      if (res?.vehicleLocks) {
        setVehicleLocks(res.vehicleLocks);
      }
      if (res?.shiftHistory) {
        setShiftHistory(res.shiftHistory);
      }
      setSelectedVehicleId('');
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(`prado_driver_vehicle_${activeDriver.key}`);
      }
      setIsGpsStreaming(false);

      if (watchIdRef.current !== null && typeof navigator !== 'undefined') {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }

      try {
        await fetch('/api/telematics/location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vehicleId: selectedVehicleId || `driver:${activeDriver.key}`,
            driver: activeDriver.name,
            action: 'stop_streaming',
          }),
        });
      } catch {
        // Ignore telematics stop errors
      }
      router.refresh();
    } finally {
      setShiftSubmitting(false);
    }
  };

  // Live GPS watcher while on shift
  useEffect(() => {
    if (!isShiftActive || !isGpsStreaming) {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined') {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          sendTelematicsPing(pos.coords.latitude, pos.coords.longitude, pos.coords.speed || 0);
        },
        (err) => {
          setGpsError(err.message);
        },
        { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 }
      );
    }

    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined') {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isShiftActive, isGpsStreaming, activeDriver?.key]);

  // Select a vehicle for this driver and assign it to all of their open assigned jobs
  const handleSelectDriverVehicle = async (nextVehicleId: string) => {
    if (!activeDriver || savingVehicle) return;
    const prevVehicleId = selectedVehicleId;
    setSelectedVehicleId(nextVehicleId);
    if (typeof window !== 'undefined') {
      if (nextVehicleId) {
        window.localStorage.setItem(`prado_driver_vehicle_${activeDriver.key}`, nextVehicleId);
      } else {
        window.localStorage.removeItem(`prado_driver_vehicle_${activeDriver.key}`);
      }
    }

    setSavingVehicle(true);
    try {
      const res = await assignVehicleToDriverJobs(nextVehicleId || null, activeDriver.key);
      if (res?.error) {
        setSelectedVehicleId(prevVehicleId);
        alert(res.error);
        return;
      }

      if (res?.vehicleLocks) {
        setVehicleLocks(res.vehicleLocks);
      }

      const updatedSet = new Set(res?.updatedJobIds || []);
      setJobs((prev) =>
        prev.map((j) =>
          updatedSet.has(j.id) || (j.status !== 'completed' && matchesDriver(activeDriver, j))
            ? { ...j, truck_id: nextVehicleId || null }
            : j
        )
      );
      router.refresh();
    } finally {
      setSavingVehicle(false);
    }
  };

  // Update Job Status
  const handleJobStatusChange = async (
    jobId: string,
    newStatus: 'scheduled' | 'dispatched' | 'completed'
  ) => {
    if (newStatus === 'dispatched' && !isShiftActive && !selectedVehicleId) {
      alert(
        isEs
          ? 'Por favor selecciona un vehículo antes de iniciar un trabajo.'
          : 'Please select a vehicle before starting a job.'
      );
      return;
    }
    setUpdatingJobId(jobId);
    try {
      const res = await updateJobStatusByDriver(
        jobId,
        newStatus,
        activeDriver?.key,
        selectedVehicleId || null
      );
      if (!res || ('error' in res && res.error)) {
        if (res && 'error' in res && res.error) alert(res.error);
        return;
      }
      const persistedStatus = ('status' in res && res.status) ? res.status : newStatus;

      // If starting a job automatically started the driver's shift, reflect it immediately and start GPS broadcast
      if ('shift' in res && res.shift && activeDriver) {
        const startedShift = res.shift;
        setShifts((prev) => ({ ...prev, [activeDriver.key]: startedShift }));
        if (startedShift.vehicleId) {
          setSelectedVehicleId(startedShift.vehicleId);
        }
        setIsGpsStreaming(true);
        if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              sendTelematicsPing(pos.coords.latitude, pos.coords.longitude, pos.coords.speed || 0);
            },
            () => {
              setGpsError(isEs ? 'Permiso de ubicación denegado' : 'Location permission denied');
            },
            { enableHighAccuracy: true, timeout: 10000 }
          );
        }
      }
      if ('vehicleLocks' in res && res.vehicleLocks) {
        setVehicleLocks(res.vehicleLocks);
      }
      if ('shiftHistory' in res && res.shiftHistory) {
        setShiftHistory(res.shiftHistory);
      }

      setJobs((prev) =>
        prev.map((j) => {
          if (j.id !== jobId) return j;
          const hadDriver = Boolean(j.assigned_driver_id || j.assigned_driver_email);
          const shouldStampDriver =
            !hadDriver && activeDriver && (persistedStatus === 'dispatched' || persistedStatus === 'completed');
          return {
            ...j,
            status: persistedStatus,
            ...(shouldStampDriver
              ? {
                  assigned_driver_id: activeDriver.userId,
                  assigned_driver_email: activeDriver.email,
                  assigned_driver_name: activeDriver.name,
                }
              : {}),
          };
        })
      );
      router.refresh();
    } finally {
      setUpdatingJobId(null);
    }
  };

  // Unassign a job from the selected driver
  const handleUnassignJob = async (jobId: string) => {
    setUpdatingJobId(jobId);
    try {
      const res = await assignDriverToJob(jobId, null);
      if (res?.error) {
        alert(res.error);
        return;
      }
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                assigned_driver_id: null,
                assigned_driver_email: null,
                assigned_driver_name: null,
              }
            : j
        )
      );
      router.refresh();
    } finally {
      setUpdatingJobId(null);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {isEs ? 'Portal de Turnos de Conductor' : 'Driver Shift Portal'}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {isEs
              ? 'Inicia y finaliza tu turno y consulta los trabajos asignados a ti.'
              : 'Clock in, end your shift, and manage jobs assigned to you.'}
          </p>
        </div>

        {/* Shift Action Controls: Owner Driver Selector + Vehicle Selector + Start/End Shift */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
          {isOwner && drivers.length > 1 && (
            <div className="relative inline-flex items-center w-full sm:w-auto">
              <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <select
                value={selectedDriverKey}
                onChange={(e) => setSelectedDriverKey(e.target.value)}
                aria-label={isEs ? 'Seleccionar conductor' : 'Select driver'}
                title={isEs ? 'Seleccionar conductor' : 'Select driver'}
                className="w-full sm:w-auto pl-8 pr-7 py-2 sm:py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700 shadow-2xs cursor-pointer sm:max-w-[230px]"
              >
                {drivers.map((driver) => (
                  <option key={driver.key} value={driver.key}>
                    {driver.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="relative inline-flex items-center w-full sm:w-auto">
            <Car className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
            <select
              value={selectedVehicleId}
              disabled={savingVehicle || vehicles.length === 0 || isShiftActive}
              onChange={(e) => void handleSelectDriverVehicle(e.target.value)}
              aria-label={isEs ? 'Seleccionar vehículo' : 'Select vehicle'}
              title={
                isShiftActive
                  ? isEs
                    ? 'Finaliza tu turno para cambiar o liberar el vehículo'
                    : 'End shift to switch or release this vehicle'
                  : isEs
                  ? 'Seleccionar vehículo'
                  : 'Select vehicle'
              }
              className="w-full sm:w-auto pl-8 pr-7 py-2 sm:py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700 shadow-2xs cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed sm:max-w-[230px]"
            >
              <option value="">
                {vehicles.length === 0
                  ? isEs
                    ? 'Sin vehículos'
                    : 'No vehicles'
                  : savingVehicle
                  ? isEs
                    ? 'Guardando...'
                    : 'Syncing...'
                  : isEs
                  ? 'Seleccionar vehículo...'
                  : 'Select vehicle...'}
              </option>
              {vehicles.map((vehicle) => {
                const lock = vehicleLocks[vehicle.id];
                const lockedByOther = Boolean(lock && !matchesLockOwner(lock, activeDriver));
                const baseLabel = `${vehicle.name}${vehicle.plate_number ? ` (${vehicle.plate_number})` : ''}`;
                const label = lockedByOther
                  ? `${baseLabel} — ${isEs ? 'En uso por' : 'In use by'} ${lock.driverName}`
                  : baseLabel;

                return (
                  <option
                    key={vehicle.id}
                    value={vehicle.id}
                    disabled={lockedByOther && !canManageDrivers}
                  >
                    {label}
                  </option>
                );
              })}
            </select>
          </div>

          {isShiftActive ? (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 sm:py-1.5 flex items-center gap-2 shadow-2xs shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-bold text-emerald-800 font-mono">
                  {formatTimer(elapsedSeconds)}
                </span>
              </div>
              <button
                type="button"
                onClick={handleEndShift}
                disabled={shiftSubmitting}
                className="flex-1 sm:flex-none justify-center px-3.5 py-2 sm:py-1.5 rounded-lg font-semibold text-xs bg-rose-600 hover:bg-rose-700 text-white shadow-2xs transition duration-150 cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5" />
                {isEs ? 'Finalizar Turno' : 'End Shift'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleStartShift}
              disabled={shiftSubmitting || !activeDriver || !selectedVehicleId}
              title={
                !selectedVehicleId
                  ? isEs
                    ? 'Selecciona un vehículo para iniciar tu turno'
                    : 'Select a vehicle to start your shift'
                  : undefined
              }
              className="w-full sm:w-auto justify-center px-3.5 py-2 sm:py-1.5 rounded-lg font-semibold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition duration-150 cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Clock className="w-3.5 h-3.5" />
              {isEs ? 'Iniciar Turno' : 'Start Shift'}
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Tabs Navigation */}
      <div className="border-b border-slate-200">
        <nav
          className="flex items-center space-x-8 -mb-px overflow-x-auto no-scrollbar"
          role="tablist"
          aria-label={isEs ? 'Pestañas del portal de conductor' : 'Driver portal tabs'}
        >
          <button
            id="tab-jobs"
            role="tab"
            type="button"
            aria-selected={portalTab === 'jobs'}
            aria-controls="tabpanel-jobs"
            onClick={() => setPortalTab('jobs')}
            className={`whitespace-nowrap pb-3 pt-1 px-1 text-sm transition-all border-b-[3px] cursor-pointer inline-flex items-center gap-2 ${
              portalTab === 'jobs'
                ? 'border-emerald-600 text-slate-900 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300 font-medium'
            }`}
          >
            <span>{isEs ? 'Trabajos Asignados' : 'Assigned Jobs'}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                portalTab === 'jobs'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {driverJobs.length}
            </span>
          </button>

          <button
            id="tab-shifts"
            role="tab"
            type="button"
            aria-selected={portalTab === 'shifts'}
            aria-controls="tabpanel-shifts"
            onClick={() => setPortalTab('shifts')}
            className={`whitespace-nowrap pb-3 pt-1 px-1 text-sm transition-all border-b-[3px] cursor-pointer inline-flex items-center gap-2 ${
              portalTab === 'shifts'
                ? 'border-emerald-600 text-slate-900 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300 font-medium'
            }`}
          >
            <span>{isEs ? 'Registro de Turnos' : 'Shift Log'}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                portalTab === 'shifts'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {driverShiftEntries.length}
            </span>
            {hasActiveLogEntry && (
              <span
                className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"
                title={isEs ? 'Turno activo' : 'Active shift'}
              />
            )}
          </button>
        </nav>
      </div>

      {/* TAB 1: Assigned Jobs */}
      {portalTab === 'jobs' && (
      <div
        id="tabpanel-jobs"
        role="tabpanel"
        aria-labelledby="tab-jobs"
        className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden"
      >
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 flex-wrap">
              <span>{isEs ? 'Trabajos Asignados' : 'Assigned Jobs'}</span>
              {activeDriver && (
                <span className="text-xs font-medium text-slate-500 font-mono">
                  [{activeDriver.name}]
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEs
                ? `${driverJobs.length} trabajo(s) asignado(s) a este conductor.`
                : `${driverJobs.length} total job${driverJobs.length === 1 ? '' : 's'} assigned to this driver.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Filter Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  activeTab === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isEs ? 'Todos' : 'All'} ({driverJobs.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pending')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  activeTab === 'pending'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isEs ? 'Pendientes' : 'Pending'} ({pendingJobs.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('completed')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  activeTab === 'completed'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isEs ? 'Completados' : 'Done'} ({completedJobs.length})
              </button>
            </div>
          </div>
        </div>

        {/* Jobs List: Mobile Cards + Desktop Table */}
        {displayedJobs.length === 0 ? (
          <div className="p-6">
            <div className="text-center py-12 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <User className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
              <h3 className="text-sm font-semibold text-slate-700">
                {isEs ? 'Aún no hay trabajos asignados' : 'No jobs assigned yet'}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {isEs
                  ? 'Espera a que se te asignen trabajos o selecciona un vehículo para ver sus trabajos programados.'
                  : 'Wait for jobs to be assigned to you, or select a vehicle to load its pre-assigned jobs.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Cards View (< md) */}
            <div className="md:hidden p-4 space-y-3.5 bg-slate-50/50">
              {displayedJobs.map((job) => {
                const customer = job.properties?.customers;
                const customerName = customer?.company_name
                  ? customer.company_name
                  : customer?.first_name || customer?.last_name
                  ? `${customer.first_name || ''} ${customer.last_name || ''}`.trim()
                  : isEs
                  ? 'Sin cliente'
                  : 'Unassigned';

                const address = job.properties?.street_address
                  ? `${job.properties.street_address}${job.properties.city ? `, ${job.properties.city}` : ''}${job.properties.state ? `, ${job.properties.state}` : ''}`
                  : isEs
                  ? 'Sin dirección'
                  : 'No address';

                const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
                const isCompleted = job.status === 'completed';
                const isInProgress = job.status === 'dispatched' || job.status === 'in_progress';
                const isUpdating = updatingJobId === job.id;
                const displayNotes = formatJobDisplayNotes(job.notes);

                return (
                  <div
                    key={job.id}
                    className={`rounded-xl border p-4 shadow-2xs space-y-3.5 transition ${
                      isCompleted
                        ? 'bg-slate-50 border-slate-200'
                        : isInProgress
                        ? 'bg-white border-emerald-300 ring-1 ring-emerald-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    {/* Top Row: Job Title + Status Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {job.job_type}
                        </h3>
                        {!matchesDriver(activeDriver, job) && selectedVehicleId && job.truck_id === selectedVehicleId && (
                          <span className="inline-block text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                            {isEs ? 'Preasignado al vehículo' : 'Vehicle route'}
                          </span>
                        )}
                      </div>

                      <div className="shrink-0">
                        {isCompleted ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            {isEs ? 'Completado' : 'Completed'}
                          </span>
                        ) : isInProgress ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                            {isEs ? 'En Progreso' : 'In Progress'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                            {isEs ? 'Programado' : 'Scheduled'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Details Stack */}
                    <div className="space-y-2 text-xs text-slate-600">
                      <div className="flex items-center gap-2 text-slate-800 font-medium">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{customerName}</span>
                      </div>

                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>{address}</span>
                      </div>

                      <div className="flex items-center gap-2 text-slate-700">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{formatScheduledDate(job.scheduled_date, isEs)}</span>
                      </div>

                      {displayNotes && (
                        <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-2">
                          {displayNotes}
                        </p>
                      )}
                    </div>

                    {/* Primary Full-Width Button + Inline Icon Row */}
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      {!isCompleted ? (
                        !isInProgress ? (
                          <button
                            type="button"
                            onClick={() => handleJobStatusChange(job.id, 'dispatched')}
                            disabled={isUpdating}
                            className="w-full py-2.5 px-4 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white shadow-2xs transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            <Play className="w-4 h-4 fill-current" />
                            <span>{isEs ? 'Iniciar Trabajo' : 'Start Job'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCompletingJob(job)}
                            disabled={isUpdating}
                            className="w-full py-2.5 px-4 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{isEs ? 'Completar Trabajo' : 'Complete Job'}</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleJobStatusChange(job.id, 'scheduled')}
                          disabled={isUpdating}
                          className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{isEs ? 'Reabrir Trabajo' : 'Reopen Job'}</span>
                        </button>
                      )}

                      {/* Inline Secondary Action Icons */}
                      <div className="flex items-center gap-2">
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={isEs ? 'Navegar (Google Maps)' : 'Navigate in Google Maps'}
                          aria-label={isEs ? 'Navegar (Google Maps)' : 'Navigate in Google Maps'}
                          className="flex-1 h-10 inline-flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-blue-600 border border-slate-200 transition"
                        >
                          <Navigation className="w-4 h-4" />
                        </a>

                        {customer?.phone ? (
                          <a
                            href={`tel:${customer.phone}`}
                            title={`${isEs ? 'Llamar Cliente' : 'Call Customer'} (${customer.phone})`}
                            aria-label={`${isEs ? 'Llamar Cliente' : 'Call Customer'} (${customer.phone})`}
                            className="flex-1 h-10 inline-flex items-center justify-center rounded-lg bg-white hover:bg-emerald-50 text-emerald-600 border border-emerald-200 transition"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                        ) : (
                          <span
                            title={isEs ? 'Sin teléfono registrado' : 'No phone on file'}
                            aria-label={isEs ? 'Sin teléfono registrado' : 'No phone on file'}
                            className="flex-1 h-10 inline-flex items-center justify-center rounded-lg bg-slate-50 text-slate-300 border border-slate-200 cursor-not-allowed"
                          >
                            <Phone className="w-4 h-4" />
                          </span>
                        )}

                        {!isInProgress && !isCompleted && (
                          <button
                            type="button"
                            onClick={() => setCompletingJob(job)}
                            disabled={isUpdating}
                            title={isEs ? 'Marcar como Completado' : 'Mark Completed'}
                            aria-label={isEs ? 'Marcar como Completado' : 'Mark Completed'}
                            className="flex-1 h-10 inline-flex items-center justify-center rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}

                        {isInProgress && !isCompleted && (
                          <button
                            type="button"
                            onClick={() => handleJobStatusChange(job.id, 'scheduled')}
                            disabled={isUpdating}
                            title={isEs ? 'Volver a Programado' : 'Reset to Scheduled'}
                            aria-label={isEs ? 'Volver a Programado' : 'Reset to Scheduled'}
                            className="flex-1 h-10 inline-flex items-center justify-center rounded-lg bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 transition cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}

                        {canManageDrivers && !isCompleted && (
                          <button
                            type="button"
                            onClick={() => handleUnassignJob(job.id)}
                            disabled={isUpdating}
                            title={isEs ? 'Desasignar Conductor' : 'Unassign Driver'}
                            aria-label={isEs ? 'Desasignar Conductor' : 'Unassign Driver'}
                            className="flex-1 h-10 inline-flex items-center justify-center rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 transition cursor-pointer disabled:opacity-50"
                          >
                            <UserMinus className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 min-w-[260px] w-[30%]">{isEs ? 'Trabajo' : 'Job'}</th>
                  <th className="py-3 px-4">{isEs ? 'Cliente' : 'Customer'}</th>
                  <th className="py-3 px-4">{isEs ? 'Dirección' : 'Address'}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{isEs ? 'Fecha' : 'Scheduled'}</th>
                  <th className="py-3 px-4">{isEs ? 'Estado' : 'Status'}</th>
                  <th className="py-3 px-4 text-right">{isEs ? 'Acciones' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {displayedJobs.map((job) => {
                  const customer = job.properties?.customers;
                  const customerName = customer?.company_name
                    ? customer.company_name
                    : customer?.first_name || customer?.last_name
                    ? `${customer.first_name || ''} ${customer.last_name || ''}`.trim()
                    : isEs
                    ? 'Sin cliente'
                    : 'Unassigned';

                  const address = job.properties?.street_address
                    ? `${job.properties.street_address}${job.properties.city ? `, ${job.properties.city}` : ''}${job.properties.state ? `, ${job.properties.state}` : ''}`
                    : isEs
                    ? 'Sin dirección'
                    : 'No address';

                  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
                  const isCompleted = job.status === 'completed';
                  const isInProgress = job.status === 'dispatched' || job.status === 'in_progress';
                  const isUpdating = updatingJobId === job.id;
                  const displayNotes = formatJobDisplayNotes(job.notes);

                  return (
                    <tr
                      key={job.id}
                      className={`transition-colors ${
                        isCompleted
                          ? 'bg-slate-50/50 text-slate-500'
                          : isInProgress
                          ? 'bg-emerald-50/30 hover:bg-emerald-50/50'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3.5 px-4 align-top min-w-[260px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-900">{job.job_type}</span>
                          {!matchesDriver(activeDriver, job) && selectedVehicleId && job.truck_id === selectedVehicleId && (
                            <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                              {isEs ? 'Preasignado al vehículo' : 'Vehicle route'}
                            </span>
                          )}
                        </div>
                        {displayNotes && (
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 max-w-[360px]">
                            {displayNotes}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-medium text-slate-800">{customerName}</div>
                      </td>

                      <td className="py-3.5 px-4 align-top text-slate-600">
                        <div className="flex items-start gap-1.5 max-w-[260px]">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{address}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top whitespace-nowrap text-slate-700 font-medium">
                        {formatScheduledDate(job.scheduled_date, isEs)}
                      </td>

                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        {isCompleted ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            {isEs ? 'Completado' : 'Completed'}
                          </span>
                        ) : isInProgress ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                            {isEs ? 'En Progreso' : 'In Progress'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                            {isEs ? 'Programado' : 'Scheduled'}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <DriverJobRowActions
                          job={job}
                          mapsUrl={mapsUrl}
                          customerPhone={customer?.phone}
                          isCompleted={isCompleted}
                          isInProgress={isInProgress}
                          isUpdating={isUpdating}
                          canManageDrivers={canManageDrivers}
                          isEs={isEs}
                          onStatusChange={handleJobStatusChange}
                          onRequestComplete={setCompletingJob}
                          onUnassign={handleUnassignJob}
                        />
                      </td>
                    </tr>
                  );
                })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      )}

      {/* TAB 2: Shift Log (Timesheet by Date) */}
      {portalTab === 'shifts' && (
        <div
          id="tabpanel-shifts"
          role="tabpanel"
          aria-labelledby="tab-shifts"
          className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden"
        >
          <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                <span>{isEs ? 'Registro de Turnos' : 'Shift Log'}</span>
                {activeDriver && (
                  <span className="text-xs font-medium text-slate-500 font-mono">
                    [{activeDriver.name}]
                  </span>
                )}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                <span>
                  {isEs ? 'Horas totales:' : 'Total hours:'}{' '}
                  <strong className="text-slate-900 font-mono">
                    {formatDurationHuman(totalPeriodSeconds)}
                  </strong>
                </span>
                <span className="text-slate-300">•</span>
                <span>
                  <strong className="text-slate-800">{filteredShiftEntries.length}</strong>{' '}
                  {isEs
                    ? filteredShiftEntries.length === 1
                      ? 'turno'
                      : 'turnos'
                    : filteredShiftEntries.length === 1
                    ? 'shift'
                    : 'shifts'}
                </span>
                <span className="text-slate-300">•</span>
                <span>
                  <strong className="text-slate-800">{groupedTimesheetDays.length}</strong>{' '}
                  {isEs
                    ? groupedTimesheetDays.length === 1
                      ? 'día'
                      : 'días'
                    : groupedTimesheetDays.length === 1
                    ? 'day'
                    : 'days'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start lg:self-auto">
              <button
                type="button"
                onClick={() => setTimesheetRange('week')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  timesheetRange === 'week'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isEs ? 'Esta Semana' : 'This Week'}
              </button>
              <button
                type="button"
                onClick={() => setTimesheetRange('month')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  timesheetRange === 'month'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isEs ? 'Este Mes' : 'This Month'}
              </button>
              <button
                type="button"
                onClick={() => setTimesheetRange('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  timesheetRange === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isEs ? 'Todos' : 'All'}
              </button>
            </div>
          </div>

          {groupedTimesheetDays.length === 0 ? (
            <div className="p-6">
              <div className="text-center py-12 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <Clock className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
                <h3 className="text-sm font-semibold text-slate-700">
                  {isEs ? 'Sin turnos registrados' : 'No shifts logged yet'}
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  {timesheetRange === 'all'
                    ? isEs
                      ? 'Usa "Iniciar Turno" para comenzar a registrar tus horas trabajadas por fecha.'
                      : 'Click "Start Shift" to begin tracking your hours by date.'
                    : isEs
                    ? 'No hay turnos registrados en el período seleccionado.'
                    : 'No shifts were recorded during the selected period.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {groupedTimesheetDays.map((day) => {
                const { label: dateLabel, isToday, isYesterday } = formatTimesheetDateHeader(
                  day.dateKey,
                  isEs
                );

                return (
                  <div key={day.dateKey} className="bg-white">
                    {/* Date Group Header */}
                    <div className="px-5 py-3 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="text-xs font-bold text-slate-800">{dateLabel}</span>
                        {isToday && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                            {isEs ? 'Hoy' : 'Today'}
                          </span>
                        )}
                        {isYesterday && (
                          <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-600">
                            {isEs ? 'Ayer' : 'Yesterday'}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400 font-medium">
                          ({day.entries.length}{' '}
                          {isEs
                            ? day.entries.length === 1
                              ? 'turno'
                              : 'turnos'
                            : day.entries.length === 1
                            ? 'shift'
                            : 'shifts'}
                          )
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-slate-500 hidden sm:inline">
                          {isEs ? 'Total del día:' : 'Daily total:'}
                        </span>
                        <span
                          className={`text-xs font-bold font-mono px-2 py-0.5 rounded-md border ${
                            day.hasActive
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-white text-slate-800 border-slate-200'
                          }`}
                        >
                          {formatDurationHuman(day.totalSeconds)}
                        </span>
                      </div>
                    </div>

                    {/* Mobile Cards for Date (< md) */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {day.entries.map((entry) => {
                        const isActiveEntry = entry.status === 'active' && !entry.endedAt;
                        const durationSec = getShiftDurationSeconds(entry, nowMs);
                        const vehicleLabel = entry.vehicleId
                          ? vehicleLabelById.get(entry.vehicleId) || (isEs ? 'Vehículo asignado' : 'Assigned vehicle')
                          : '—';

                        return (
                          <div key={entry.id} className="p-4 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-xs font-bold text-slate-900 font-mono">
                                {formatClockTime(entry.startedAt, isEs)}
                                <span className="text-slate-400 mx-1.5">→</span>
                                {isActiveEntry ? (
                                  <span className="text-emerald-700 font-sans font-semibold">
                                    {isEs ? 'Ahora' : 'Now'}
                                  </span>
                                ) : (
                                  formatClockTime(entry.endedAt, isEs) || '—'
                                )}
                              </div>

                              {isActiveEntry ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  {isEs ? 'En Turno' : 'Active'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                                  {isEs ? 'Completado' : 'Completed'}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Car className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">{vehicleLabel}</span>
                              </div>
                              <div className="font-mono font-bold text-slate-800 shrink-0">
                                {isActiveEntry ? formatTimer(durationSec) : formatDurationHuman(durationSec)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table for Date (>= md) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            <th className="py-2 px-5 w-[18%]">{isEs ? 'Entrada' : 'Clock In'}</th>
                            <th className="py-2 px-4 w-[18%]">{isEs ? 'Salida' : 'Clock Out'}</th>
                            <th className="py-2 px-4 w-[32%]">{isEs ? 'Vehículo' : 'Vehicle'}</th>
                            <th className="py-2 px-4 w-[16%]">{isEs ? 'Duración' : 'Duration'}</th>
                            <th className="py-2 px-5 w-[16%] text-right">{isEs ? 'Estado' : 'Status'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {day.entries.map((entry) => {
                            const isActiveEntry = entry.status === 'active' && !entry.endedAt;
                            const durationSec = getShiftDurationSeconds(entry, nowMs);
                            const vehicleLabel = entry.vehicleId
                              ? vehicleLabelById.get(entry.vehicleId) || (isEs ? 'Vehículo asignado' : 'Assigned vehicle')
                              : '—';

                            return (
                              <tr
                                key={entry.id}
                                className={
                                  isActiveEntry
                                    ? 'bg-emerald-50/30 hover:bg-emerald-50/50 transition-colors'
                                    : 'hover:bg-slate-50/70 transition-colors'
                                }
                              >
                                <td className="py-3 px-5 font-mono font-semibold text-slate-800 whitespace-nowrap">
                                  {formatClockTime(entry.startedAt, isEs) || '—'}
                                </td>
                                <td className="py-3 px-4 font-mono font-medium text-slate-600 whitespace-nowrap">
                                  {isActiveEntry ? (
                                    <span className="text-emerald-700 font-sans font-semibold">
                                      {isEs ? 'En curso' : 'In progress'}
                                    </span>
                                  ) : (
                                    formatClockTime(entry.endedAt, isEs) || '—'
                                  )}
                                </td>
                                <td className="py-3 px-4 text-slate-700">
                                  <div className="flex items-center gap-1.5">
                                    <Car className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span className="truncate">{vehicleLabel}</span>
                                  </div>
                                </td>
                                <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                                  {isActiveEntry
                                    ? formatTimer(durationSec)
                                    : formatDurationHuman(durationSec)}
                                </td>
                                <td className="py-3 px-5 text-right whitespace-nowrap">
                                  {isActiveEntry ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-200">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                      {isEs ? 'En Turno' : 'Active'}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                                      {isEs ? 'Completado' : 'Completed'}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Complete Job Modal (photos, technician notes, completion email & invoice) */}
      <CompleteJobModal
        job={completingJob}
        isOpen={Boolean(completingJob)}
        onClose={() => setCompletingJob(null)}
        onSuccess={() => {
          if (completingJob) {
            const completedId = completingJob.id;
            setJobs((prev) =>
              prev.map((j) => {
                if (j.id !== completedId) return j;
                const hadDriver = Boolean(j.assigned_driver_id || j.assigned_driver_email);
                return {
                  ...j,
                  status: 'completed',
                  ...(!hadDriver && activeDriver
                    ? {
                        assigned_driver_id: activeDriver.userId,
                        assigned_driver_email: activeDriver.email,
                        assigned_driver_name: activeDriver.name,
                      }
                    : {}),
                };
              })
            );
          }
          setCompletingJob(null);
          router.refresh();
        }}
        locale={locale}
      />
    </div>
  );
}
