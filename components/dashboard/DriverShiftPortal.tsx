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
  updateJobTruckAssignment,
} from '@/app/actions';
import type {
  AssignableDriver,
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
  Plus,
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
  currentDriverKey: string;
  canManageDrivers: boolean;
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
  currentDriverKey,
  canManageDrivers,
  locale = 'en',
}: DriverShiftPortalProps) {
  const router = useRouter();
  const isEs = locale.toLowerCase().startsWith('es');

  const [jobs, setJobs] = useState<ShiftJob[]>(initialJobs);
  const [shifts, setShifts] = useState<Record<string, DriverShiftRecord>>(initialShifts);
  const [vehicleLocks, setVehicleLocks] = useState<Record<string, VehicleLockInfo>>(initialVehicleLocks);

  useEffect(() => {
    setJobs(initialJobs);
  }, [initialJobs]);

  useEffect(() => {
    setShifts(initialShifts);
  }, [initialShifts]);

  useEffect(() => {
    setVehicleLocks(initialVehicleLocks);
  }, [initialVehicleLocks]);

  const [selectedDriverKey, setSelectedDriverKey] = useState<string>(() => {
    if (!canManageDrivers) return currentDriverKey;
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
  const [assigningJobId, setAssigningJobId] = useState<string>('');
  const [isAssigning, setIsAssigning] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'completed'>('all');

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

  // Open jobs not yet assigned to this driver or their selected vehicle (for manager quick-assign)
  const assignableOpenJobs = useMemo(() => {
    if (!canManageDrivers) return [];
    return jobs.filter((j) => {
      if (j.status === 'completed') return false;
      if (matchesDriver(activeDriver, j)) return false;
      const hasAssignedDriver = Boolean(j.assigned_driver_id || j.assigned_driver_email);
      if (selectedVehicleId && j.truck_id === selectedVehicleId && !hasAssignedDriver) return false;
      return true;
    });
  }, [canManageDrivers, jobs, activeDriver, selectedVehicleId]);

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

  // Assign an open job to the selected driver
  const handleQuickAssignJob = async () => {
    if (!assigningJobId || !activeDriver || isAssigning) return;
    setIsAssigning(true);
    try {
      const res = await assignDriverToJob(assigningJobId, activeDriver.key);
      if (res?.error) {
        alert(res.error);
        return;
      }
      // If the driver already selected a vehicle, also assign that vehicle to the newly assigned job
      let appliedTruckId: string | undefined;
      if (selectedVehicleId) {
        const vehRes = await updateJobTruckAssignment(assigningJobId, selectedVehicleId);
        if (!vehRes?.error) {
          appliedTruckId = selectedVehicleId;
        }
      }
      setJobs((prev) =>
        prev.map((j) =>
          j.id === assigningJobId
            ? {
                ...j,
                assigned_driver_id: activeDriver.userId,
                assigned_driver_email: activeDriver.email,
                assigned_driver_name: activeDriver.name,
                ...(appliedTruckId !== undefined ? { truck_id: appliedTruckId } : {}),
              }
            : j
        )
      );
      setAssigningJobId('');
      router.refresh();
    } finally {
      setIsAssigning(false);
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

        {/* Shift Action Controls: Vehicle Selector + Start/End Shift */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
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

      {/* Driver, Shift Status & Live GPS Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Driver Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              {isEs ? 'Conductor' : 'Driver'}
            </label>
            {activeDriver && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-[5px] border border-slate-200 capitalize">
                <User className="w-3 h-3 text-slate-400" />
                {activeDriver.role}
              </span>
            )}
          </div>

          {canManageDrivers && drivers.length > 1 ? (
            <select
              value={selectedDriverKey}
              onChange={(e) => setSelectedDriverKey(e.target.value)}
              className="w-full text-sm font-semibold border border-slate-300 rounded-lg px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 cursor-pointer"
            >
              {drivers.map((driver) => (
                <option key={driver.key} value={driver.key}>
                  {driver.name} ({driver.email})
                </option>
              ))}
            </select>
          ) : (
            <div className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {activeDriver?.name || '—'}
              </p>
              {activeDriver?.email && activeDriver.email !== activeDriver.name && (
                <p className="text-[11px] text-slate-500 truncate">{activeDriver.email}</p>
              )}
            </div>
          )}
        </div>

        {/* Shift Status Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isEs ? 'Estado del Turno' : 'Shift Status'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-2 py-0.5 rounded-[5px] ${
                isShiftActive
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isShiftActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              {isShiftActive
                ? isEs
                  ? 'En Turno'
                  : 'On Shift'
                : isEs
                ? 'Fuera de Turno'
                : 'Off Duty'}
            </span>
          </div>

          <div className="mt-2.5 text-xs text-slate-500 flex items-center justify-between">
            {isShiftActive ? (
              <>
                <span>
                  {isEs ? 'Iniciado:' : 'Clocked in:'} {formatClockTime(shiftStartTime, isEs)}
                </span>
                <span className="font-mono font-semibold text-slate-800">
                  {formatTimer(elapsedSeconds)}
                </span>
              </>
            ) : activeShift?.endedAt ? (
              <span>
                {isEs ? 'Último turno finalizado:' : 'Last shift ended:'}{' '}
                {formatClockTime(activeShift.endedAt, isEs)}
              </span>
            ) : (
              <span>
                {isEs
                  ? 'Presiona Iniciar Turno para registrar entrada'
                  : 'Click Start Shift to clock in'}
              </span>
            )}
          </div>
        </div>

        {/* Live GPS Broadcast Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isEs ? 'Transmisión GPS' : 'Live GPS Broadcast'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-2 py-0.5 rounded-[5px] ${
                isGpsStreaming
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isGpsStreaming ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {isGpsStreaming
                ? isEs
                  ? 'Activo'
                  : 'Broadcasting'
                : isEs
                ? 'En espera'
                : 'Standby'}
            </span>
          </div>

          <div className="mt-2.5 text-xs text-slate-500 flex items-center justify-between">
            <span>
              {lastPingTime
                ? `${isEs ? 'Último ping:' : 'Last ping:'} ${lastPingTime}`
                : isEs
                ? 'Esperando inicio de turno'
                : 'Awaiting clock-in'}
            </span>
            {isShiftActive && (
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.geolocation) {
                    navigator.geolocation.getCurrentPosition((pos) => {
                      sendTelematicsPing(
                        pos.coords.latitude,
                        pos.coords.longitude,
                        pos.coords.speed || 0
                      );
                    });
                  }
                }}
                className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 underline cursor-pointer"
              >
                {isEs ? 'Enviar Ping' : 'Ping GPS'}
              </button>
            )}
          </div>
          {gpsError && <p className="text-[10px] text-rose-500 mt-1">{gpsError}</p>}
        </div>
      </div>

      {/* Assigned Jobs Table Card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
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
            {/* Quick Assign Job control for managers / owners */}
            {canManageDrivers && assignableOpenJobs.length > 0 && activeDriver && (
              <div className="flex items-center gap-1.5">
                <select
                  value={assigningJobId}
                  onChange={(e) => setAssigningJobId(e.target.value)}
                  className="text-xs font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 max-w-[230px]"
                >
                  <option value="">
                    {isEs ? '+ Asignar trabajo...' : '+ Select job to assign...'}
                  </option>
                  {assignableOpenJobs.map((job) => {
                    const cust = job.properties?.customers;
                    const custLabel =
                      cust?.company_name ||
                      `${cust?.first_name || ''} ${cust?.last_name || ''}`.trim() ||
                      job.properties?.street_address ||
                      'Job';
                    return (
                      <option key={job.id} value={job.id}>
                        {job.job_type} — {custLabel} ({formatScheduledDate(job.scheduled_date, isEs)})
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={handleQuickAssignJob}
                  disabled={!assigningJobId || isAssigning}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isEs ? 'Asignar' : 'Assign'}
                </button>
              </div>
            )}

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
