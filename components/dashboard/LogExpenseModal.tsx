'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { createExpense } from '@/app/actions';
import ExpenseCategorySelect from '@/components/dashboard/ExpenseCategorySelect';
import { getTranslations } from '@/lib/translations';

interface LogExpenseModalProps {
  locale?: string;
  triggerLabel?: string;
  jobs?: Array<{
    id: string;
    job_type: string;
    scheduled_date?: string | null;
    properties?: { street_address?: string | null } | null;
  }>;
}

export default function LogExpenseModal({ locale = 'en', triggerLabel, jobs = [] }: LogExpenseModalProps) {
  const translations = getTranslations(locale);
  const isEs = locale.toLowerCase().startsWith('es');
  const [isOpen, setIsOpen] = useState(false);
  const [isRendered, setIsRendered] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  const handleClose = () => setIsOpen(false);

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
        className="cursor-pointer bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-2 rounded-lg transition shadow-sm"
      >
        {triggerLabel ?? `+ ${translations.dashboard.logExpense}`}
      </button>

      {isRendered && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="log-expense-modal-title"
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
                      <h3 id="log-expense-modal-title" className="text-base font-bold text-slate-900 tracking-tight">
                        {translations.dashboard.logExpense}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isEs
                          ? 'Registra un gasto operativo o vincúlalo directamente a un job.'
                          : 'Record an operating expense or link it directly to a job.'}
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
                      await (createExpense as (formData: FormData) => void)(formData);
                      handleClose();
                    }}
                    className="flex flex-col flex-1 min-h-0"
                  >
                    <div className="p-6 space-y-4 overflow-y-auto flex-1">
                      <input
                        type="date"
                        name="expenseDate"
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                      />
                      <select
                        name="jobId"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                        defaultValue=""
                      >
                        <option value="">{isEs ? 'Sin job asignado (opcional)' : 'No job assigned (optional)'}</option>
                        {jobs.map((job) => {
                          const dateLabel = job.scheduled_date
                            ? new Date(job.scheduled_date).toLocaleDateString(isEs ? 'es-ES' : 'en-US')
                            : isEs
                              ? 'Sin fecha'
                              : 'No date';
                          const address = job.properties?.street_address?.trim() || (isEs ? 'Sin direccion' : 'No address');

                          return (
                            <option key={job.id} value={job.id}>
                              {`${job.job_type} | ${dateLabel} | ${address}`}
                            </option>
                          );
                        })}
                      </select>
                      <ExpenseCategorySelect
                        name="category"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                      />
                      <input
                        type="text"
                        name="vendor"
                        placeholder={translations.dashboard.vendorPlaceholder}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                      />
                      <input
                        type="number"
                        step="0.01"
                        name="amount"
                        placeholder={translations.dashboard.amountPlaceholder}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                      />
                      <textarea
                        name="description"
                        placeholder={isEs ? 'Descripción' : 'Description'}
                        rows={3}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900 resize-none"
                      />
                    </div>

                    {/* Pinned Footer Actions */}
                    <div className="flex items-center gap-2.5 px-6 py-4 border-t border-slate-200 bg-slate-50/70 shrink-0">
                      <button
                        type="submit"
                        className="cursor-pointer flex-1 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold py-2.5 rounded-lg transition shadow-sm"
                      >
                        {translations.dashboard.saveExpenseEntry}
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
