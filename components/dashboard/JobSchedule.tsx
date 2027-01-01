'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import JobRowActions from '@/components/dashboard/JobRowActions';
import { completeJob, updateJobScheduleDetails, createDepositInvoiceForJob } from '@/app/actions';
import { getTranslations } from '@/lib/translations';
import { downloadICS } from '@/lib/icsExport';
import { Loader2 } from 'lucide-react';
import CompleteJobModal from '@/components/dashboard/CompleteJobModal';
import type { AssignableDriver } from '@/lib/driverAssignments';

type FilterType = 'all' | 'scheduled' | 'completed' | 'archived';
type SortColumn = 'date' | 'address' | 'type' | 'truck' | 'cost' | 'action';
type SortDirection = 'asc' | 'desc';
type ScheduleView = 'list' | 'calendar';
type TimelineSpan = 7 | 12 | 14;

interface JobScheduleProps {
  jobs: any[] | null;
  trucks: Array<{ id: string; name: string; plate_number?: string | null }>;
  teamMembers?: Array<{ email: string; first_name?: string; last_name?: string; role: string }> | null;
  assignableDrivers?: AssignableDriver[] | null;
  locale?: string;
}

export default function JobSchedule({ jobs, trucks, teamMembers, assignableDrivers, locale = 'en' }: JobScheduleProps) {
  const router = useRouter();
  const translations = getTranslations(locale);
  const isEs = locale.toLowerCase().startsWith('es');
  const dateLocale = isEs ? 'es-ES' : 'en-US';
  const jobsList = jobs || [];
  const [filter, setFilter] = useState<FilterType>('all');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [sortColumn, setSortColumn] = useState<SortColumn>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [activeView, setActiveView] = useState<ScheduleView>('list');
  const [timelineSpan, setTimelineSpan] = useState<TimelineSpan>(12);
  const [timelineStart, setTimelineStart] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const [timelineVehicle, setTimelineVehicle] = useState<string>('all');
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [editingDate, setEditingDate] = useState('');
  const [editingTruckId, setEditingTruckId] = useState('');
  const [editingDriverKey, setEditingDriverKey] = useState('');
  const [editingSubcontractorId, setEditingSubcontractorId] = useState('');
  const [editingSubcontractorPayAmount, setEditingSubcontractorPayAmount] = useState('');
  const [editingIsRecurring, setEditingIsRecurring] = useState(false);
  const [editingRecurrenceIntervalDays, setEditingRecurrenceIntervalDays] = useState('30');
  const [editingAutoChargeEnabled, setEditingAutoChargeEnabled] = useState(false);
  const [isUpdatingSchedule, setIsUpdatingSchedule] = useState(false);
  const [completingJob, setCompletingJob] = useState<any | null>(null);
  const [creatingDepositJobId, setCreatingDepositJobId] = useState<string | null>(null);

  const handleCreateDeposit = async (job: any) => {
    const confirmMsg = isEs
      ? `¿Deseas generar la Factura de Anticipo (50%) para "${job.job_type}"?`
      : `Generate a 50% Deposit Invoice for "${job.job_type}"?`;
    if (!window.confirm(confirmMsg)) return;

    setCreatingDepositJobId(job.id);
    try {
      const res = await createDepositInvoiceForJob(job.id, 50);
      if (res.error) {
        alert(res.error);
      } else {
        router.refresh();
      }
    } catch (err: any) {
      alert(err?.message || 'Error creating deposit invoice.');
    } finally {
      setCreatingDepositJobId(null);
    }
  };

  const openScheduleDetails = (job: any) => {
    setEditingJobId(job.id);
    setEditingDate((job.scheduled_date || '').slice(0, 10));
    setEditingTruckId(job.truck_id || '');
    setEditingDriverKey(job.assigned_driver_id || job.assigned_driver_email || '');
    setEditingSubcontractorId(job.subcontractor_id || '');
    setEditingSubcontractorPayAmount(job.subcontractor_pay_amount ? String(job.subcontractor_pay_amount) : '');
    const isRecurring = Boolean(job.is_recurring);
    setEditingIsRecurring(isRecurring);
    setEditingRecurrenceIntervalDays(isRecurring && Number(job.recurrence_interval_days || 0) > 0 ? String(job.recurrence_interval_days) : '30');
    setEditingAutoChargeEnabled(isRecurring ? Boolean(job.auto_charge_enabled) : false);
  };

  const closeScheduleDetails = () => {
    if (isUpdatingSchedule) return;
    setEditingJobId(null);
    setEditingDate('');
    setEditingTruckId('');
    setEditingDriverKey('');
    setEditingSubcontractorId('');
    setEditingSubcontractorPayAmount('');
    setEditingIsRecurring(false);
    setEditingRecurrenceIntervalDays('30');
    setEditingAutoChargeEnabled(false);
  };

  const handleScheduleUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingJobId || !editingDate || isUpdatingSchedule) return;

    const normalizedInterval = Number.parseInt(editingRecurrenceIntervalDays || '0', 10);
    if (editingIsRecurring && (!Number.isFinite(normalizedInterval) || normalizedInterval < 1)) {
      alert(isEs ? 'La frecuencia debe ser un numero mayor a 0.' : 'Frequency must be a number greater than 0.');
      return;
    }

    setIsUpdatingSchedule(true);
    const result = await updateJobScheduleDetails(editingJobId, editingDate, editingTruckId || null, {
      isRecurring: editingIsRecurring,
      recurrenceIntervalDays: editingIsRecurring ? normalizedInterval : null,
      autoChargeEnabled: editingIsRecurring ? editingAutoChargeEnabled : false,
      subcontractorId: editingSubcontractorId || null,
      subcontractorPayAmount: parseFloat(editingSubcontractorPayAmount || '0'),
      assignedDriverKey: editingDriverKey || null,
    });

    if (result?.error) {
      alert(result.error);
      setIsUpdatingSchedule(false);
      return;
    }

    closeScheduleDetails();
    setIsUpdatingSchedule(false);
    router.refresh();
  };

  const filteredJobs = jobsList
    ? filter === 'all'
      ? jobsList.filter((job) => job.status !== 'archived')
      : filter === 'archived'
        ? jobsList.filter((job) => job.status === 'archived')
      : filter === 'scheduled'
        ? jobsList.filter((job) => job.status === 'scheduled' || job.status === 'dispatched')
      : jobsList.filter((job) => job.status === filter)
    : [];

  const sortedJobs = useMemo(() => {
    const truckNameById = new Map(trucks.map((truck) => [truck.id, truck.name]));
    const getAddress = (job: any) => (job.properties?.street_address || '').toLowerCase();
    const getType = (job: any) => (job.job_type || '').toLowerCase();
    const getTruck = (job: any) => (
      (job.truck_id ? (truckNameById.get(job.truck_id) || '') : (isEs ? 'sin asignar' : 'unassigned'))
        .toLowerCase()
    );
    const getCost = (job: any) => Number.parseFloat(String(job.cost_amount || 0));
    const getDate = (job: any) => new Date(job.scheduled_date || 0).getTime();
    const getActionRank = (job: any) => {
      if (job.status === 'scheduled' || job.status === 'dispatched') return 1;
      if (job.status === 'completed') return 2;
      if (job.status === 'archived') return 3;
      return 4;
    };

    const sorted = [...filteredJobs].sort((a, b) => {
      let result = 0;

      if (sortColumn === 'date') {
        result = getDate(a) - getDate(b);
      } else if (sortColumn === 'address') {
        result = getAddress(a).localeCompare(getAddress(b));
      } else if (sortColumn === 'type') {
        result = getType(a).localeCompare(getType(b));
      } else if (sortColumn === 'truck') {
        result = getTruck(a).localeCompare(getTruck(b));
      } else if (sortColumn === 'cost') {
        result = getCost(a) - getCost(b);
      } else if (sortColumn === 'action') {
        result = getActionRank(a) - getActionRank(b);
      }

      return sortDirection === 'asc' ? result : -result;
    });

    return sorted;
  }, [filteredJobs, isEs, sortColumn, sortDirection, trucks]);

  const totalPages = Math.max(1, Math.ceil(sortedJobs.length / pageSize));
  const paginatedJobs = sortedJobs.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    setCurrentPage(1);
  }, [filter, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const handleSort = (column: SortColumn) => {
    if (sortColumn === column) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }

    setSortColumn(column);
    setSortDirection('asc');
  };

  const renderSortIndicator = (column: SortColumn) => (
    <span className="inline-flex flex-col leading-none text-[8px]">
      <span className={sortColumn === column && sortDirection === 'asc' ? 'text-slate-700' : 'text-slate-300'}>▲</span>
      <span className={sortColumn === column && sortDirection === 'desc' ? 'text-slate-700' : 'text-slate-300'}>▼</span>
    </span>
  );

  const filters: { key: FilterType; label: string }[] = [
    { key: 'all', label: translations.dashboard.filterAll },
    { key: 'scheduled', label: translations.dashboard.filterInProgress },
    { key: 'completed', label: translations.dashboard.completed },
    { key: 'archived', label: translations.dashboard.filterArchived },
  ];

  const formatJobDate = (value: string | null | undefined) => {
    if (!value) return '—';
    const normalized = value.length === 10 ? `${value}T00:00:00` : value;
    return new Date(normalized).toLocaleDateString(dateLocale);
  };

  const toDateKey = (value: string | null | undefined) => {
    if (!value) return null;
    return value.slice(0, 10);
  };

  const getDateKey = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const calendarJobs = useMemo(
    () =>
      jobsList.filter(
        (job) =>
          (job.status === 'scheduled' || job.status === 'dispatched' || job.status === 'completed') &&
          Boolean(toDateKey(job.scheduled_date))
      ),
    [jobsList]
  );

  const timelineDays = useMemo(() => {
    return Array.from({ length: timelineSpan }, (_, index) => {
      const date = new Date(timelineStart);
      date.setDate(timelineStart.getDate() + index);
      const key = getDateKey(date);
      return {
        key,
        weekday: new Intl.DateTimeFormat(dateLocale, { weekday: 'short' }).format(date),
        dayNumber: date.getDate(),
        isWeekend: date.getDay() === 0 || date.getDay() === 6,
        isToday: key === getDateKey(new Date()),
      };
    });
  }, [dateLocale, timelineSpan, timelineStart]);

  const timelineRangeLabel = useMemo(() => {
    const end = new Date(timelineStart);
    end.setDate(timelineStart.getDate() + (timelineSpan - 1));
    const rangeFormat = new Intl.DateTimeFormat(dateLocale, { month: 'short', day: 'numeric' });
    return `${rangeFormat.format(timelineStart)} - ${rangeFormat.format(end)}`;
  }, [dateLocale, timelineSpan, timelineStart]);

  const timelineJobsByDay = useMemo(() => {
    const jobsByDay = new Map<string, any[]>();
    for (const day of timelineDays) {
      jobsByDay.set(
        day.key,
        calendarJobs.filter((job) => {
          if (toDateKey(job.scheduled_date) !== day.key) return false;
          if (timelineVehicle === 'all') return true;
          if (timelineVehicle === '__unassigned__') return !job.truck_id;
          return job.truck_id === timelineVehicle;
        })
      );
    }
    return jobsByDay;
  }, [calendarJobs, timelineDays, timelineVehicle]);

  return (
    <>
      <div className="mb-3 sm:mb-6 md:mb-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white p-0.5 w-fit">
          <button
            type="button"
            onClick={() => setActiveView('list')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
              activeView === 'list' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {isEs ? 'Lista' : 'List'}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('calendar')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
              activeView === 'calendar' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {isEs ? 'Calendario' : 'Calendar'}
          </button>
        </div>
      </div>

      {activeView === 'list' ? (
        <>
      {/* Filter tabs + pagination */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between mb-3 sm:mb-4 md:mb-3">
        {/* Status filter toggle buttons */}
        <div
          role="group"
          aria-label={isEs ? 'Filtro por estado de trabajo' : 'Filter by job status'}
          className="flex w-full sm:inline-flex sm:w-fit items-center gap-1 sm:gap-0.5 bg-slate-100 p-1 sm:p-0.5 rounded-lg border border-slate-200/80 overflow-x-auto no-scrollbar shrink-0"
        >
          {filters.map(({ key, label }) => {
            const isActive = filter === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setFilter(key);
                  setCurrentPage(1);
                }}
                className={`flex-1 sm:flex-none h-8 sm:h-7 px-2.5 sm:px-3 rounded-md text-xs font-semibold whitespace-nowrap transition cursor-pointer inline-flex items-center justify-center ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Desktop pagination */}
        <div className="hidden sm:flex items-center gap-2 sm:ml-auto">
          <label htmlFor="jobs-page-size" className="text-xs font-semibold text-slate-600 whitespace-nowrap">
            {isEs ? 'Registros por pagina' : 'Rows per page'}
          </label>
          <select
            id="jobs-page-size"
            value={pageSize}
            onChange={(event) => setPageSize(Number(event.target.value))}
            className="h-8 text-xs bg-white border border-gray-300 rounded-md px-2 text-slate-700"
          >
            {[25, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            className="h-8 inline-flex items-center text-xs font-semibold text-slate-700 border border-gray-300 rounded-md px-2.5 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isEs ? 'Anterior' : 'Prev'}
          </button>

          <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
            {isEs ? 'Pagina' : 'Page'} {currentPage} / {totalPages}
          </span>

          <button
            type="button"
            onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
            disabled={currentPage >= totalPages}
            className="h-8 inline-flex items-center text-xs font-semibold text-slate-700 border border-gray-300 rounded-md px-2.5 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isEs ? 'Siguiente' : 'Next'}
          </button>
        </div>
      </div>

      {filteredJobs.length > 0 ? (
        <>
        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-xs font-medium text-gray-500">
              <tr>
                <th className="px-4 py-3 table-date-column">
                  <button type="button" onClick={() => handleSort('date')} className="inline-flex items-center gap-1">
                    <span>{translations.dashboard.date}</span>
                    {renderSortIndicator('date')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => handleSort('address')} className="inline-flex items-center gap-1">
                    <span>{translations.dashboard.address}</span>
                    {renderSortIndicator('address')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => handleSort('type')} className="inline-flex items-center gap-1">
                    <span>{translations.dashboard.type}</span>
                    {renderSortIndicator('type')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => handleSort('truck')} className="inline-flex items-center gap-1">
                    <span>{isEs ? 'Vehículo' : 'Vehicle'}</span>
                    {renderSortIndicator('truck')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <span>{isEs ? 'Conductor' : 'Driver'}</span>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => handleSort('cost')} className="inline-flex items-center gap-1">
                    <span>{translations.dashboard.cost}</span>
                    {renderSortIndicator('cost')}
                  </button>
                </th>
                <th className="px-4 py-3 text-right min-w-[160px]">
                  <button type="button" onClick={() => handleSort('action')} className="inline-flex items-center gap-1 justify-end">
                    <span>{translations.dashboard.action}</span>
                    {renderSortIndicator('action')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {paginatedJobs.map((job) => (
                <tr key={job.id} className="hover:bg-gray-50/50 transition duration-150">
                  <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap table-date-column">
                    {formatJobDate(job.scheduled_date)}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500">{job.properties?.street_address || '—'}</td>
                  <td className="px-4 py-3 text-xs text-gray-500">{job.job_type}</td>
                  <td className="px-4 py-3 text-xs text-gray-500">
                    {job.truck_id
                      ? (trucks.find((t) => t.id === job.truck_id)?.name ?? (isEs ? 'Sin asignar' : 'Unassigned'))
                      : (isEs ? 'Sin asignar' : 'Unassigned')}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {job.assigned_driver_name || job.assigned_driver_email ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {job.assigned_driver_name || job.assigned_driver_email}
                      </span>
                    ) : (
                      <span className="text-gray-400">{isEs ? 'Sin asignar' : 'Unassigned'}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs font-bold text-slate-800 whitespace-nowrap">
                    ${Number(job.cost_amount || 0).toFixed(2)}
                    {Number(job.subcontractor_pay_amount || 0) > 0 ? (
                      <span className="block text-[10px] text-emerald-700 font-semibold mt-0.5">
                        {isEs ? 'Margen:' : 'Margin:'} ${(Number(job.cost_amount || 0) - Number(job.subcontractor_pay_amount || 0)).toFixed(2)}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right min-w-[160px]">
                    <JobRowActions
                      job={job}
                      trucks={trucks}
                      locale={locale}
                      translations={translations}
                      onComplete={setCompletingJob}
                      onOpenScheduleDetails={openScheduleDetails}
                      onCreateDeposit={handleCreateDeposit}
                      isCreatingDeposit={creatingDepositJobId === job.id}
                      onDownloadICS={downloadICS}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile pagination (below table) */}
        <div className="sm:hidden mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            className="h-9 px-3.5 inline-flex items-center justify-center text-xs font-semibold text-slate-700 bg-white border border-gray-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isEs ? 'Anterior' : 'Prev'}
          </button>

          <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
            {isEs ? 'Página' : 'Page'} {currentPage} / {totalPages}
          </span>

          <button
            type="button"
            onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
            disabled={currentPage >= totalPages}
            className="h-9 px-3.5 inline-flex items-center justify-center text-xs font-semibold text-slate-700 bg-white border border-gray-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isEs ? 'Siguiente' : 'Next'}
          </button>
        </div>
        </>
      ) : (
        <p className="text-gray-500 text-sm italic">{translations.dashboard.noActiveDispatchLogs}</p>
      )}
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = new Date(timelineStart);
                  next.setDate(timelineStart.getDate() - timelineSpan);
                  setTimelineStart(next);
                }}
                className="text-xs font-semibold text-slate-700 border border-gray-300 rounded-md px-2.5 py-1.5 hover:bg-slate-50"
              >
                {isEs ? 'Anterior' : 'Prev'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setTimelineStart(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
                }}
                className="text-xs font-semibold text-emerald-700 border border-emerald-200 bg-emerald-50 rounded-md px-2.5 py-1.5 hover:bg-emerald-100"
              >
                {isEs ? 'Hoy' : 'Today'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = new Date(timelineStart);
                  next.setDate(timelineStart.getDate() + timelineSpan);
                  setTimelineStart(next);
                }}
                className="text-xs font-semibold text-slate-700 border border-gray-300 rounded-md px-2.5 py-1.5 hover:bg-slate-50"
              >
                {isEs ? 'Siguiente' : 'Next'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <select
                aria-label={isEs ? 'Filtrar por vehículo' : 'Filter by vehicle'}
                value={timelineVehicle}
                onChange={(event) => setTimelineVehicle(event.target.value)}
                className="text-xs bg-white border border-gray-300 rounded-md px-2 py-1.5 text-slate-700 font-semibold max-w-[180px] cursor-pointer"
              >
                <option value="all">{isEs ? 'Todos los vehículos' : 'All vehicles'}</option>
                <option value="__unassigned__">{isEs ? 'Sin asignar' : 'Unassigned'}</option>
                {trucks.map((truck) => (
                  <option key={truck.id} value={truck.id}>
                    {truck.name}
                  </option>
                ))}
              </select>
              <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-gray-200 bg-white p-0.5">
                {[7, 12, 14].map((span) => (
                  <button
                    key={span}
                    type="button"
                    onClick={() => setTimelineSpan(span as TimelineSpan)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                      timelineSpan === span ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {span}d
                  </button>
                ))}
              </div>
              <p className="text-sm font-bold text-slate-900">{timelineRangeLabel}</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[760px] border border-slate-200 rounded-lg overflow-hidden bg-white">
              <div
                className="grid border-b border-slate-200 bg-white"
                style={{ gridTemplateColumns: `repeat(${timelineDays.length}, minmax(0, 1fr))` }}
              >
                {timelineDays.map((day) => (
                  <div
                    key={day.key}
                    className="flex flex-col items-center gap-0.5 py-2 border-r last:border-r-0 border-slate-200"
                  >
                    <span className="text-[10px] font-medium uppercase text-slate-500">{day.weekday}</span>
                    <span
                      className={`flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-sm font-medium ${
                        day.isToday ? 'bg-emerald-600 text-white' : 'text-slate-700'
                      }`}
                    >
                      {day.dayNumber}
                    </span>
                  </div>
                ))}
              </div>

              <div
                className="grid"
                style={{ gridTemplateColumns: `repeat(${timelineDays.length}, minmax(0, 1fr))` }}
              >
                {timelineDays.map((day) => {
                  const dayJobs = timelineJobsByDay.get(day.key) || [];
                  return (
                    <div
                      key={day.key}
                      className={`min-h-[420px] border-r last:border-r-0 border-slate-200 p-1 ${
                        day.isWeekend ? 'bg-slate-100/70' : 'bg-white'
                      }`}
                    >
                      <div className="space-y-0.5">
                        {dayJobs.slice(0, 8).map((job) => (
                          <button
                            key={job.id}
                            type="button"
                            onClick={() => openScheduleDetails(job)}
                            className={`w-full truncate rounded px-1.5 py-1 text-left text-[10px] font-semibold transition ${
                              job.status === 'completed'
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : !job.truck_id
                                  ? 'border border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                                  : 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            }`}
                            title={`${job.job_type} • ${job.properties?.street_address || ''}`}
                          >
                            {job.job_type}
                          </button>
                        ))}
                        {dayJobs.length > 8 ? (
                          <p className="px-1 text-[10px] font-semibold text-slate-500">+{dayJobs.length - 8}</p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {editingJobId && (
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-gray-200 w-full max-w-md rounded-2xl overflow-hidden shadow-xl p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-4">{translations.dashboard.scheduleDetails}</h3>

            <form onSubmit={handleScheduleUpdate} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="block text-slate-600 font-semibold">{translations.dashboard.date}</label>
                <input
                  type="date"
                  required
                  value={editingDate}
                  onChange={(event) => setEditingDate(event.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2.5 text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-slate-600 font-semibold">{translations.dashboard.selectTruckOptional}</label>
                <select
                  value={editingTruckId}
                  onChange={(event) => setEditingTruckId(event.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2.5 text-slate-900"
                >
                  <option value="">{translations.dashboard.selectTruckOptional}</option>
                  {trucks.map((truck) => (
                    <option key={truck.id} value={truck.id}>
                      {truck.name}{truck.plate_number ? ` • ${truck.plate_number}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {assignableDrivers && assignableDrivers.length > 0 && (
                <div className="space-y-1">
                  <label className="block text-slate-600 font-semibold">
                    {isEs ? 'Conductor Asignado' : 'Assigned Driver'}
                  </label>
                  <select
                    value={editingDriverKey}
                    onChange={(event) => setEditingDriverKey(event.target.value)}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2.5 text-slate-900"
                  >
                    <option value="">{isEs ? 'Sin conductor...' : 'No driver assigned...'}</option>
                    {assignableDrivers.map((driver) => (
                      <option key={driver.key} value={driver.key}>
                        {driver.name} ({driver.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {teamMembers && teamMembers.length > 0 && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {isEs ? 'Subcontratista Asignado' : 'Assigned Subcontractor'}
                  </label>
                  <select
                    value={editingSubcontractorId}
                    onChange={(event) => setEditingSubcontractorId(event.target.value)}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2.5 text-slate-900"
                  >
                    <option value="">{isEs ? 'Sin subcontratista...' : 'No subcontractor...'}</option>
                    {teamMembers.map((member) => (
                      <option key={member.email} value={member.email}>
                        {`${member.first_name || ''} ${member.last_name || ''}`.trim() || member.email} ({member.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {isEs ? 'Pago a Subcontratista ($)' : 'Subcontractor Pay ($)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editingSubcontractorPayAmount}
                  onChange={(event) => setEditingSubcontractorPayAmount(event.target.value)}
                  placeholder="0.00"
                  className="w-full bg-white border border-gray-300 rounded-lg p-2.5 text-slate-900"
                />
              </div>

              <div className="rounded-lg border border-gray-200 bg-slate-50 p-3 space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={editingIsRecurring}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setEditingIsRecurring(checked);
                      if (!checked) {
                        setEditingAutoChargeEnabled(false);
                      }
                    }}
                    className="h-4 w-4 rounded border-gray-300 text-emerald-600"
                  />
                  {isEs ? 'Servicio recurrente' : 'Recurring service'}
                </label>

                {editingIsRecurring ? (
                  <>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {isEs ? 'Frecuencia (dias)' : 'Frequency (days)'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={editingRecurrenceIntervalDays}
                        onChange={(event) => setEditingRecurrenceIntervalDays(event.target.value)}
                        className="w-full bg-white border border-gray-300 rounded-lg p-2.5 text-slate-900"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={editingAutoChargeEnabled}
                        onChange={(event) => setEditingAutoChargeEnabled(event.target.checked)}
                        className="h-4 w-4 rounded border-gray-300 text-emerald-600"
                      />
                      {isEs ? 'Pagos recurrentes (autocobro)' : 'Recurring payments (auto-charge)'}
                    </label>

                    <p className="text-[11px] text-slate-500">
                      {isEs
                        ? 'Al completar el trabajo, Prado creara el siguiente servicio recurrente y aplicara el autocobro si el cliente tiene autopago activo.'
                        : 'When this job is completed, Prado will create the next recurring service and apply auto-charge if customer autopay is active.'}
                    </p>
                  </>
                ) : null}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeScheduleDetails}
                  disabled={isUpdatingSchedule}
                  className="w-1/2 border border-gray-300 hover:bg-gray-50 p-2.5 rounded-lg transition font-bold text-slate-700 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingSchedule}
                  className="w-1/2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 disabled:cursor-not-allowed text-white p-2.5 rounded-lg transition font-bold"
                >
                  {isUpdatingSchedule ? `${translations.dashboard.updateSchedule}...` : translations.dashboard.updateSchedule}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {completingJob && (
        <CompleteJobModal
          job={completingJob}
          isOpen={Boolean(completingJob)}
          onClose={() => setCompletingJob(null)}
          locale={locale}
          onSuccess={() => {
            setCompletingJob(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}