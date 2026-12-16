'use client';

import { useState } from 'react';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';

interface QuoteResponseClientProps {
  estimateId: string;
  token: string;
  initialStatus: string;
  initialAction?: 'approve' | 'decline' | null;
  organizationName: string;
  organizationLogoUrl?: string | null;
  headerColor?: string;
  quoteNumber?: string | null;
  quoteTitle: string;
  customerName: string;
  formattedAmount: string;
  notes?: string | null;
  locale?: string;
}

export default function QuoteResponseClient({
  estimateId,
  token,
  initialStatus,
  initialAction = null,
  organizationName,
  organizationLogoUrl,
  headerColor = '#009966',
  quoteNumber,
  quoteTitle,
  customerName,
  formattedAmount,
  notes,
  locale = 'en',
}: QuoteResponseClientProps) {
  const isEs = locale.toLowerCase().startsWith('es');
  const [status, setStatus] = useState(initialStatus.toLowerCase());
  const [customerNote, setCustomerNote] = useState('');
  const [submittingAction, setSubmittingAction] = useState<'approved' | 'declined' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isFinalized = status === 'approved' || status === 'declined';

  const submitDecision = async (decision: 'approved' | 'declined') => {
    setSubmittingAction(decision);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/quotes/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estimateId,
          token,
          decision,
          customerNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error || (isEs ? 'No se pudo procesar tu respuesta.' : 'Could not process your response.'));
        return;
      }
      setStatus(decision);
    } catch {
      setErrorMsg(isEs ? 'Error de conexión. Intenta de nuevo.' : 'Network error. Please try again.');
    } finally {
      setSubmittingAction(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div
        className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden border-t-4"
        style={{ borderTopColor: headerColor || '#009966' }}
      >
        {/* Clean Light Header (no white contour around logos) */}
        <div className="px-6 py-5 bg-slate-50/90 border-b border-slate-200">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {organizationLogoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={organizationLogoUrl}
                  alt={organizationName}
                  className="h-10 w-10 rounded-lg object-contain shrink-0"
                />
              ) : null}
              <div className="min-w-0">
                <p
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: headerColor || '#009966' }}
                >
                  {quoteNumber ? `${isEs ? 'Cotización' : 'Quote'} · ${quoteNumber}` : isEs ? 'Cotización' : 'Quote'}
                </p>
                <h1 className="text-lg font-bold tracking-tight text-slate-900 truncate">{organizationName}</h1>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {isEs ? 'Total' : 'Total Quote'}
              </p>
              <p className="text-xl font-bold tracking-tight tabular-nums text-slate-900">{formattedAmount}</p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-500">
              {isEs ? `Hola ${customerName},` : `Hello ${customerName},`}
            </p>
            <h2 className="text-xl font-bold text-slate-900">{quoteTitle}</h2>
          </div>

          {notes ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                {isEs ? 'Detalles / Alcance' : 'Scope / Notes'}
              </p>
              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">{notes}</p>
            </div>
          ) : null}

          {status === 'approved' ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-emerald-900">
                  {isEs ? '¡Cotización aprobada!' : 'Quote Approved!'}
                </h3>
                <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                  {isEs
                    ? `Gracias por aprobar esta cotización. Hemos notificado a ${organizationName} de inmediato para coordinar y agendar tu servicio.`
                    : `Thank you for approving this quote. We have notified ${organizationName} immediately so they can schedule your job.`}
                </p>
              </div>
            </div>
          ) : status === 'declined' ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 flex items-start gap-3">
              <XCircle className="w-6 h-6 text-slate-500 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isEs ? 'Cotización rechazada' : 'Quote Declined'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {isEs
                    ? `Hemos informado a ${organizationName} sobre tu respuesta. Si deseas solicitar cambios, contáctalos directamente.`
                    : `We have let ${organizationName} know about your decision. If you would like any revisions, feel free to reply to their email.`}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {isEs
                    ? 'Nota o fecha preferida (opcional)'
                    : 'Note or preferred date (optional)'}
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder={
                    isEs
                      ? 'Ej. Por favor agendar para el próximo martes por la mañana...'
                      : 'e.g. Please schedule for next Tuesday morning...'
                  }
                  disabled={!!submittingAction}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 resize-none"
                />
              </div>

              {errorMsg ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {errorMsg}
                </div>
              ) : null}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => void submitDecision('approved')}
                  disabled={!!submittingAction}
                  className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white transition shadow-sm cursor-pointer disabled:opacity-60 ${
                    initialAction === 'decline'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-emerald-600 hover:bg-emerald-700 ring-2 ring-emerald-500/20'
                  }`}
                >
                  {submittingAction === 'approved' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{isEs ? 'Aprobar Cotización' : 'Approve Quote'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void submitDecision('declined')}
                  disabled={!!submittingAction}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-5 py-3 text-sm font-semibold transition cursor-pointer disabled:opacity-60 ${
                    initialAction === 'decline'
                      ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {submittingAction === 'declined' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <XCircle className="w-4 h-4" />
                  )}
                  <span>{isEs ? 'Rechazar' : 'Decline'}</span>
                </button>
              </div>
            </div>
          )}

          {!isFinalized ? (
            <p className="text-[11px] text-slate-400 text-center">
              {isEs
                ? 'No necesitas iniciar sesión. Tu respuesta se enviará de forma segura a través de Prado.'
                : 'No login required. Your response is sent securely directly to the service provider.'}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
