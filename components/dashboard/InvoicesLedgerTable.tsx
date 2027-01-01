'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { markInvoiceAsPaid, sendInvoiceOverdueReminderAction } from '@/app/actions';
import { getTranslations } from '@/lib/translations';
import { formatCurrency, normalizeCurrencyCode } from '@/lib/currency';
import { AlertCircle, CheckCircle2, Plus } from 'lucide-react';
import EditInvoiceModal from './EditInvoiceModal';
import InvoiceRowActions from './InvoiceRowActions';

type FilterType = 'all' | 'unpaid' | 'paid';
type SortColumn = 'customer' | 'type' | 'notes' | 'date' | 'tax' | 'total' | 'status';
type SortDirection = 'asc' | 'desc';

interface InvoiceRow {
  id: string;
  customer_id: string;
  invoice_number?: number | null;
  due_date: string;
  tax_amount: number;
  total_amount: number;
  currency_code?: string | null;
  status: 'paid' | 'unpaid';
  stripe_payment_url?: string | null;
  job_id?: string | null;
  invoice_type?: string | null;
  notes?: string | null;
  photos?: string[] | null;
  customers?: {
    first_name?: string | null;
    last_name?: string | null;
    company_name?: string | null;
    email?: string | null;
  } | null;
}

interface InvoicesLedgerTableProps {
  invoices: InvoiceRow[];
  locale?: string;
  orgTaxRatePercent?: number;
}

export default function InvoicesLedgerTable({
  invoices,
  locale = 'en',
  orgTaxRatePercent,
}: InvoicesLedgerTableProps) {
  const translations = getTranslations(locale);
  const isEs = locale.toLowerCase().startsWith('es');
  const [invoiceRows, setInvoiceRows] = useState<InvoiceRow[]>(invoices);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRow | null>(null);
  const [filter, setFilter] = useState<FilterType>('all');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [sortColumn, setSortColumn] = useState<SortColumn>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [sendingReminderId, setSendingReminderId] = useState<string | null>(null);
  const [reminderNotification, setReminderNotification] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setInvoiceRows(invoices);
  }, [invoices]);

  const handleSendRowReminder = async (invoiceId: string) => {
    setSendingReminderId(invoiceId);
    setReminderNotification(null);
    try {
      const res = await sendInvoiceOverdueReminderAction(invoiceId);
      if (res.error) {
        setReminderNotification({ type: 'error', text: res.error });
      } else {
        setReminderNotification({
          type: 'success',
          text: isEs
            ? 'Recordatorio de pago enviado exitosamente al cliente.'
            : 'Payment reminder email sent successfully to customer.',
        });
      }
    } catch (err: any) {
      setReminderNotification({ type: 'error', text: err?.message || 'Error sending reminder.' });
    } finally {
      setSendingReminderId(null);
    }
  };

  const handleMarkAsPaid = async (invoiceId: string, customerId: string) => {
    await markInvoiceAsPaid(invoiceId, customerId);
    setInvoiceRows((prev) =>
      prev.map((r) => (r.id === invoiceId ? { ...r, status: 'paid' } : r))
    );
  };

  const filteredInvoices =
    filter === 'all' ? invoiceRows : invoiceRows.filter((inv) => inv.status === filter);

  const sortedInvoices = useMemo(() => {
    const getCustomerName = (inv: InvoiceRow) => {
      return (
        `${inv.customers?.first_name || ''} ${inv.customers?.last_name || ''}`.trim() ||
        inv.customers?.company_name ||
        'Customer'
      ).toLowerCase();
    };
    const getDate = (inv: InvoiceRow) => new Date(inv.due_date || 0).getTime();
    const getInvoiceType = (inv: InvoiceRow) => (inv.invoice_type || 'standard').toLowerCase();
    const getNotes = (inv: InvoiceRow) => (inv.notes || '').trim().toLowerCase();
    const getTax = (inv: InvoiceRow) => Number(inv.tax_amount || 0);
    const getTotal = (inv: InvoiceRow) => Number(inv.total_amount || 0);
    const getStatus = (inv: InvoiceRow) => (inv.status === 'paid' ? 2 : 1);

    const sorted = [...filteredInvoices].sort((a, b) => {
      let result = 0;

      if (sortColumn === 'customer') {
        result = getCustomerName(a).localeCompare(getCustomerName(b));
      } else if (sortColumn === 'type') {
        result = getInvoiceType(a).localeCompare(getInvoiceType(b));
      } else if (sortColumn === 'notes') {
        result = getNotes(a).localeCompare(getNotes(b));
      } else if (sortColumn === 'date') {
        result = getDate(a) - getDate(b);
      } else if (sortColumn === 'tax') {
        result = getTax(a) - getTax(b);
      } else if (sortColumn === 'total') {
        result = getTotal(a) - getTotal(b);
      } else if (sortColumn === 'status') {
        result = getStatus(a) - getStatus(b);
      }

      return sortDirection === 'asc' ? result : -result;
    });

    return sorted;
  }, [filteredInvoices, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedInvoices.length / pageSize));
  const paginatedInvoices = sortedInvoices.slice((currentPage - 1) * pageSize, currentPage * pageSize);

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
    { key: 'unpaid', label: translations.dashboard.filterUnpaid },
    { key: 'paid', label: translations.dashboard.filterPaid },
  ];

  return (
    <>
      {/* 1. Header Row - Title & Subtitle on left, New Invoice Button on right end */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {translations.dashboard.invoicesAndLedger}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {isEs
              ? 'Monitorea el estado de pago de todas las facturas emitidas en tu workspace.'
              : 'Monitor payment status for all invoices issued in your workspace.'}
          </p>
        </div>
        <Link
          href={`/${locale}/dashboard/invoices-ledger/new`}
          className="cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-lg transition shadow-sm inline-flex items-center justify-center gap-1.5 shrink-0"
        >
          <Plus className="w-3.5 h-3.5 text-white" />
          <span>{isEs ? 'Nueva Factura' : 'New Invoice'}</span>
        </Link>
      </div>

      {reminderNotification && (
        <div className={`mb-3 p-3 rounded-xl border flex items-center justify-between text-xs font-semibold ${
          reminderNotification.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-red-50 border-red-200 text-red-800'
        }`}>
          <div className="flex items-center gap-2">
            {reminderNotification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{reminderNotification.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setReminderNotification(null)}
            className="text-slate-400 hover:text-slate-600 font-bold ml-2 cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}

      {/* Filter tabs + pagination */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between mb-3 sm:mb-4 md:mb-3">
        {/* Status filter toggle buttons */}
        <div
          role="group"
          aria-label={isEs ? 'Filtro por estado de factura' : 'Filter by invoice status'}
          className="grid grid-cols-3 w-full sm:inline-flex sm:w-fit items-center gap-1 sm:gap-0.5 bg-slate-100 p-1 sm:p-0.5 rounded-lg border border-slate-200/80 shrink-0"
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
                className={`h-8 sm:h-7 px-2 sm:px-3 rounded-md text-xs font-semibold whitespace-nowrap transition cursor-pointer inline-flex items-center justify-center ${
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
          <label htmlFor="invoices-page-size" className="text-xs font-semibold text-slate-600 whitespace-nowrap">
            {isEs ? 'Registros por pagina' : 'Rows per page'}
          </label>
          <select
            id="invoices-page-size"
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

      {sortedInvoices.length > 0 ? (
        <>
        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-xs font-medium text-gray-500">
              <tr>
                <th className="px-4 py-3 table-date-column">
                  <button type="button" onClick={() => handleSort('date')} className="inline-flex items-center gap-1">
                    <span>{translations.dashboard.dueDate}</span>
                    {renderSortIndicator('date')}
                  </button>
                </th>
                <th className="px-4 py-3 min-w-[180px]">
                  <button type="button" onClick={() => handleSort('customer')} className="inline-flex items-center gap-1">
                    <span>{isEs ? 'Cliente' : 'Customer'}</span>
                    {renderSortIndicator('customer')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => handleSort('type')} className="inline-flex items-center gap-1">
                    <span>{isEs ? 'Tipo' : 'Type'}</span>
                    {renderSortIndicator('type')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => handleSort('notes')} className="inline-flex items-center gap-1">
                    <span>{isEs ? 'Notas' : 'Notes'}</span>
                    {renderSortIndicator('notes')}
                  </button>
                </th>
                <th className="px-4 py-3 text-right">
                  <button type="button" onClick={() => handleSort('total')} className="inline-flex items-center gap-1 justify-end">
                    <span>{translations.dashboard.totalOwed}</span>
                    {renderSortIndicator('total')}
                  </button>
                </th>
                <th className="px-4 py-3 text-right">
                  <button type="button" onClick={() => handleSort('status')} className="inline-flex items-center gap-1 justify-end">
                    <span>{translations.dashboard.status}</span>
                    {renderSortIndicator('status')}
                  </button>
                </th>
                <th className="px-4 py-3 text-right min-w-[160px]">
                  <span>{isEs ? 'Acciones' : 'Actions'}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {paginatedInvoices.map((inv) => {
                const customerName =
                  `${inv.customers?.first_name || ''} ${inv.customers?.last_name || ''}`.trim() ||
                  inv.customers?.company_name ||
                  'Customer';
                const rowCurrency = normalizeCurrencyCode(inv.currency_code);

                return (
                  <tr key={inv.id} className="hover:bg-gray-50/50 transition duration-150">
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap table-date-column">
                      {new Date(inv.due_date).toLocaleDateString(isEs ? 'es-ES' : 'en-US')}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-900 font-normal min-w-[180px]">
                      {customerName}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 font-normal">
                      {inv.invoice_type === 'deposit'
                        ? isEs
                          ? 'Anticipo'
                          : 'Deposit'
                        : inv.invoice_type === 'final'
                          ? isEs
                            ? 'Saldo'
                            : 'Final'
                          : isEs
                            ? 'Estándar'
                            : 'Standard'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 font-normal">
                      {inv.notes ? (
                        <span className="block truncate max-w-xs" title={inv.notes}>
                          {inv.notes}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-right font-bold text-slate-800 whitespace-nowrap">{formatCurrency(Number(inv.total_amount || 0), rowCurrency)}</td>
                    <td className="px-4 py-3 text-right">
                      {inv.status === 'paid' ? (
                        <span className="text-[10px] uppercase tracking-wider font-bold bg-gray-100 text-gray-500 px-2 py-1 rounded-[5px] border border-gray-200 shadow-xs select-none">
                          {translations.dashboard.paid}
                        </span>
                      ) : (
                        <form
                          action={async () => {
                            await markInvoiceAsPaid(inv.id, inv.customer_id);
                            setInvoiceRows((prev) =>
                              prev.map((r) => (r.id === inv.id ? { ...r, status: 'paid' } : r))
                            );
                          }}
                          className="inline-block"
                        >
                          <button
                            type="submit"
                            title={translations.dashboard.markAsPaid}
                            className="px-2 py-1 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white rounded-[5px] transition duration-200 border border-emerald-200 text-[10px] uppercase tracking-wider font-bold shadow-xs cursor-pointer"
                          >
                            {translations.dashboard.unpaid}
                          </button>
                        </form>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right min-w-[160px]">
                      <InvoiceRowActions
                        invoice={inv}
                        locale={locale}
                        translations={translations}
                        sendingReminderId={sendingReminderId}
                        onSendReminder={handleSendRowReminder}
                        onEdit={setEditingInvoice}
                        onPrint={(invoice) =>
                          window.open(`/api/invoices/${invoice.id}/pdf?lng=${locale}`, '_blank', 'noopener,noreferrer')
                        }
                        onMarkAsPaid={handleMarkAsPaid}
                      />
                    </td>
                  </tr>
                );
              })}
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
        <p className="text-gray-400 text-xs italic text-center py-4">{translations.dashboard.noStatements}</p>
      )}

      <EditInvoiceModal
        isOpen={!!editingInvoice}
        onClose={() => setEditingInvoice(null)}
        invoice={
          editingInvoice
            ? {
                ...editingInvoice,
                customerName: (
                  `${editingInvoice.customers?.first_name || ''} ${editingInvoice.customers?.last_name || ''}`.trim() ||
                  editingInvoice.customers?.company_name ||
                  'Customer'
                ),
                customerEmail: editingInvoice.customers?.email || null,
              }
            : null
        }
        onSuccess={(updated) => {
          setInvoiceRows((prev) =>
            prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
          );
        }}
        locale={locale}
        orgTaxRatePercent={orgTaxRatePercent}
      />

    </>
  );
}
