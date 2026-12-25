'use client';

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { createJob } from '@/app/actions';
import { getTranslations } from '@/lib/translations';
import type { AssignableDriver } from '@/lib/driverAssignments';

interface Property {
  id: string;
  street_address: string;
  customer_id: string;
}

interface Customer {
  id: string;
  first_name: string;
  last_name: string;
  company_name: string | null;
}

interface Service {
  id: string;
  name: string;
  base_price: number | null;
  is_recurring_default?: boolean | null;
  recurrence_interval_days?: number | null;
  auto_charge_default?: boolean | null;
}

interface Truck {
  id: string;
  name: string;
  plate_number: string | null;
  is_active: boolean | null;
  status: string | null;
}

interface TeamMember {
  email: string;
  first_name?: string;
  last_name?: string;
  role: string;
}

interface ScheduleJobModalProps {
  properties: Property[] | null;
  customers: Customer[] | null;
  services: Service[] | null;
  trucks: Truck[] | null;
  teamMembers?: TeamMember[] | null;
  assignableDrivers?: AssignableDriver[] | null;
  isIndividualAccount?: boolean;
  locale?: string;
}

export default function ScheduleJobModal({ properties, customers, services, trucks, teamMembers, assignableDrivers, isIndividualAccount = false, locale = 'en' }: ScheduleJobModalProps) {
  const translations = getTranslations(locale);
  const isEs = locale.toLowerCase().startsWith('es');
  const [isOpen, setIsOpen] = useState(false);
  const [isRendered, setIsRendered] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [costAmount, setCostAmount] = useState('');
  const [assignedDriverKey, setAssignedDriverKey] = useState('');
  const [subcontractorId, setSubcontractorId] = useState('');
  const [subcontractorPayAmount, setSubcontractorPayAmount] = useState('');
  const [useServiceDefaults, setUseServiceDefaults] = useState(true);
  const [overrideIsRecurring, setOverrideIsRecurring] = useState(false);
  const [overrideRecurrenceIntervalDays, setOverrideRecurrenceIntervalDays] = useState('30');
  const [overrideAutoChargeEnabled, setOverrideAutoChargeEnabled] = useState(false);

  const selectedService = useMemo(
    () => services?.find((service) => service.id === selectedServiceId) || null,
    [services, selectedServiceId]
  );

  const serviceDefaultIsRecurring = Boolean(selectedService?.is_recurring_default);
  const serviceDefaultIntervalDays = selectedService?.recurrence_interval_days ? String(selectedService.recurrence_interval_days) : '30';
  const serviceDefaultAutoCharge = Boolean(selectedService?.auto_charge_default);

  const effectiveIsRecurring = useServiceDefaults ? serviceDefaultIsRecurring : overrideIsRecurring;
  const effectiveRecurrenceIntervalDays = effectiveIsRecurring
    ? (useServiceDefaults ? serviceDefaultIntervalDays : overrideRecurrenceIntervalDays)
    : '';
  const effectiveAutoChargeEnabled = effectiveIsRecurring
    ? (useServiceDefaults ? serviceDefaultAutoCharge : overrideAutoChargeEnabled)
    : false;

  const filteredProperties = useMemo(() => {
    if (!selectedCustomerId || !properties) return [];
    return properties.filter((p) => p.customer_id === selectedCustomerId);
  }, [selectedCustomerId, properties]);

  const handleCustomerChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedCustomerId(e.target.value);
    setSelectedPropertyId('');
  };

  const handleClose = () => {
    setIsOpen(false);
    setSelectedCustomerId('');
    setSelectedPropertyId('');
    setSelectedServiceId('');
    setCostAmount('');
    setAssignedDriverKey('');
    setSubcontractorId('');
    setSubcontractorPayAmount('');
    setUseServiceDefaults(true);
    setOverrideIsRecurring(false);
    setOverrideRecurrenceIntervalDays('30');
    setOverrideAutoChargeEnabled(false);
  };

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
      return () => cancelAnimationFrame(raf);
    }

    setIsVisible(false);
    const timeout = window.setTimeout(() => {
      setIsRendered(false);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3 py-2 rounded-lg transition shadow-sm"
      >
        + {translations.dashboard.scheduleJob}
      </button>

      {isRendered && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="schedule-job-modal-title"
              className="fixed inset-0 z-[80] overflow-hidden"
            >
              {/* Backdrop */}
              <div
                onClick={handleClose}
                className={`fixed inset-0 bg-slate-950/45 backdrop-blur-xs transition-opacity duration-250 ease-out ${
                  isVisible ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {/* Right Slide-Over Drawer Panel */}
              <div className="fixed inset-y-0 right-0 flex max-w-full pl-10 pointer-events-none">
                <div
                  className={`pointer-events-auto w-screen max-w-lg bg-white border-l border-slate-200 shadow-2xl h-dvh flex flex-col transform transition-transform duration-250 ease-in-out ${
                    isVisible ? 'translate-x-0' : 'translate-x-full'
                  }`}
                >
                  {/* Header */}
                  <div className="flex items-start justify-between px-6 py-5 border-b border-slate-200 bg-slate-50/70 shrink-0">
                    <div>
                      <h3 id="schedule-job-modal-title" className="text-base font-bold text-slate-900 tracking-tight">
                        {translations.dashboard.scheduleJob}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isEs
                          ? 'Selecciona el cliente, sitio de trabajo, servicio y fecha programada.'
                          : 'Select the customer, job site, service, and scheduled date.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleClose}
                      aria-label={isEs ? 'Cerrar' : 'Close'}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Form Body */}
                  <form
                    action={async (formData: FormData) => {
                      formData.set('propertyId', selectedPropertyId);
                      const res = await createJob(formData);
                      if (res?.success) {
                        handleClose();
                      }
                    }}
                    id="schedule-job-form"
                    className="flex flex-col flex-1 min-h-0"
                  >
                    <div className="p-6 space-y-4 overflow-y-auto flex-1">
                      <select
                        required
                        value={selectedCustomerId}
                        onChange={handleCustomerChange}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 cursor-pointer text-slate-900"
                      >
                        <option value="">{translations.dashboard.selectCustomer}</option>
                        {customers?.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.first_name} {c.last_name} {c.company_name ? `(${c.company_name})` : ''}
                          </option>
                        ))}
                      </select>

                      <select
                        name="propertyId"
                        required
                        value={selectedPropertyId}
                        disabled={!selectedCustomerId}
                        onChange={(e) => setSelectedPropertyId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 cursor-pointer disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed text-slate-900"
                      >
                        <option value="">
                          {!selectedCustomerId ? translations.dashboard.chooseCustomerFirst : translations.dashboard.selectTargetSite}
                        </option>
                        {filteredProperties.map((p) => (
                          <option key={p.id} value={p.id}>{p.street_address}</option>
                        ))}
                      </select>

                      <input
                        type="date"
                        name="scheduledDate"
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                      />

                      <select
                        name="serviceId"
                        required
                        value={selectedServiceId}
                        onChange={(event) => {
                          const nextServiceId = event.target.value;
                          setSelectedServiceId(nextServiceId);
                          const nextService = services?.find((service) => service.id === nextServiceId) || null;
                          setCostAmount(nextService?.base_price != null ? Number(nextService.base_price).toFixed(2) : '');
                          setUseServiceDefaults(true);
                          setOverrideIsRecurring(Boolean(nextService?.is_recurring_default));
                          setOverrideRecurrenceIntervalDays(nextService?.recurrence_interval_days ? String(nextService.recurrence_interval_days) : '30');
                          setOverrideAutoChargeEnabled(Boolean(nextService?.auto_charge_default));
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 cursor-pointer text-slate-900"
                      >
                        <option value="">{translations.dashboard.selectService}</option>
                        {services?.map((service) => (
                          <option key={service.id} value={service.id}>{service.name}</option>
                        ))}
                      </select>

                      {selectedService ? (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={useServiceDefaults}
                              onChange={(event) => setUseServiceDefaults(event.target.checked)}
                              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                            />
                            {isEs ? 'Usar configuracion por defecto del servicio' : 'Use service default settings'}
                          </label>

                          {!useServiceDefaults ? (
                            <>
                              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={overrideIsRecurring}
                                  onChange={(event) => setOverrideIsRecurring(event.target.checked)}
                                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                                />
                                {isEs ? 'Trabajo recurrente' : 'Recurring job'}
                              </label>

                              {overrideIsRecurring ? (
                                <>
                                  <div className="space-y-1">
                                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                                      {isEs ? 'Frecuencia (dias)' : 'Frequency (days)'}
                                    </label>
                                    <input
                                      type="number"
                                      min="1"
                                      step="1"
                                      value={overrideRecurrenceIntervalDays}
                                      onChange={(event) => setOverrideRecurrenceIntervalDays(event.target.value)}
                                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none text-slate-900 bg-white"
                                    />
                                  </div>

                                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={overrideAutoChargeEnabled}
                                      onChange={(event) => setOverrideAutoChargeEnabled(event.target.checked)}
                                      className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                                    />
                                    {isEs ? 'Auto cobro despues del primer pago' : 'Auto-charge after first payment'}
                                  </label>
                                </>
                              ) : null}
                            </>
                          ) : (
                            <p className="text-[11px] text-slate-500">
                              {serviceDefaultIsRecurring
                                ? `${isEs ? 'Este servicio se programara cada' : 'This service will recur every'} ${serviceDefaultIntervalDays} ${isEs ? 'dias' : 'days'}${serviceDefaultAutoCharge ? ` • ${isEs ? 'Auto cobro activado' : 'Auto-charge enabled'}` : ''}`
                                : isEs
                                  ? 'Este servicio no es recurrente por defecto.'
                                  : 'This service is non-recurring by default.'}
                            </p>
                          )}

                          {effectiveIsRecurring ? (
                            <p className="text-[11px] text-slate-500">
                              {isEs
                                ? 'El siguiente trabajo se crea automaticamente al completar el trabajo actual.'
                                : 'The next job is created automatically when the current job is completed.'}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      <input type="hidden" name="jobType" value={selectedService?.name || ''} />
                      <input type="hidden" name="isRecurring" value={effectiveIsRecurring ? 'true' : 'false'} />
                      <input type="hidden" name="recurrenceIntervalDays" value={effectiveRecurrenceIntervalDays} />
                      <input type="hidden" name="autoChargeEnabled" value={effectiveAutoChargeEnabled ? 'true' : 'false'} />

                      {!isIndividualAccount && (
                        <select
                          name="truckId"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 cursor-pointer text-slate-900"
                        >
                          <option value="">{translations.dashboard.selectTruckOptional}</option>
                          {trucks?.map((truck) => (
                            <option key={truck.id} value={truck.id}>
                              {truck.name}{truck.plate_number ? ` • ${truck.plate_number}` : ''}
                            </option>
                          ))}
                        </select>
                      )}

                      {assignableDrivers && assignableDrivers.length > 0 && (
                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-slate-500">
                            {isEs ? 'Conductor Asignado' : 'Assigned Driver'}
                          </label>
                          <select
                            name="assignedDriverKey"
                            value={assignedDriverKey}
                            onChange={(e) => setAssignedDriverKey(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 cursor-pointer text-slate-900"
                          >
                            <option value="">{isEs ? 'Seleccionar conductor (Opcional)...' : 'Select driver (Optional)...'}</option>
                            {assignableDrivers.map((driver) => (
                              <option key={driver.key} value={driver.key}>
                                {driver.name} ({driver.role})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            {isEs ? 'Precio al Cliente ($)' : 'Customer Price ($)'}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            name="costAmount"
                            value={costAmount}
                            onChange={(event) => setCostAmount(event.target.value)}
                            placeholder="0.00"
                            required
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            {isEs ? 'Pago a Subcontratista ($)' : 'Subcontractor Pay ($)'}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            name="subcontractorPayAmount"
                            value={subcontractorPayAmount}
                            onChange={(event) => setSubcontractorPayAmount(event.target.value)}
                            placeholder="0.00"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                          />
                        </div>
                      </div>

                      {teamMembers && teamMembers.length > 0 && (
                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-slate-500">
                            {isEs ? 'Subcontratista / Personal Asignado' : 'Assigned Subcontractor / Staff'}
                          </label>
                          <select
                            name="subcontractorId"
                            value={subcontractorId}
                            onChange={(e) => setSubcontractorId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 cursor-pointer text-slate-900"
                          >
                            <option value="">{isEs ? 'Seleccionar subcontratista (Opcional)...' : 'Select subcontractor (Optional)...'}</option>
                            {teamMembers.map((member) => (
                              <option key={member.email} value={member.email}>
                                {`${member.first_name || ''} ${member.last_name || ''}`.trim() || member.email} ({member.role})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {parseFloat(costAmount || '0') > 0 && parseFloat(subcontractorPayAmount || '0') > 0 && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5 flex items-center justify-between text-xs font-semibold text-emerald-900">
                          <span>{isEs ? 'Margen Neto Estimado:' : 'Estimated Net Margin:'}</span>
                          <span>
                            ${(parseFloat(costAmount) - parseFloat(subcontractorPayAmount)).toFixed(2)} (
                            {(((parseFloat(costAmount) - parseFloat(subcontractorPayAmount)) / parseFloat(costAmount)) * 100).toFixed(1)}%)
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Pinned Footer Actions */}
                    <div className="flex items-center gap-2.5 px-6 py-4 border-t border-slate-200 bg-slate-50/70 shrink-0">
                      <button
                        type="submit"
                        className="cursor-pointer flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-2.5 rounded-lg transition shadow-sm"
                      >
                        {translations.dashboard.dispatchJobTarget}
                      </button>
                      <button
                        type="button"
                        onClick={handleClose}
                        className="cursor-pointer px-4 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs py-2.5 rounded-lg transition font-semibold"
                      >
                        {isEs ? 'Cancelar' : 'Cancel'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
