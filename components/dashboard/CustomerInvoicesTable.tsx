'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { markInvoiceAsPaid } from '@/app/actions';
import { getTranslations } from '@/lib/translations';
import { formatCurrency, normalizeCurrencyCode } from '@/lib/currency';
import { Printer, Pencil, Plus } from 'lucide-react';
import EditInvoiceModal from './EditInvoiceModal';
import CreateInvoiceModal, { type InvoiceJobOption } from './CreateInvoiceModal';

interface InvoiceRow {
  id: string;
  due_date: string;
  tax_amount: number | string | null;
  total_amount: number | string | null;
  currency_code?: string | null;
  status: string | null;
  stripe_payment_url?: string | null;
  invoice_number?: number | null;
  job_id?: string | null;
  invoice_type?: string | null;
  notes?: string | null;
  photos?: string[] | null;
}

interface CustomerInvoicesTableProps {
  invoices: InvoiceRow[];
  customerId: string;
  customerName?: string;
  customerEmail?: string | null;
  customerJobs?: InvoiceJobOption[];
  locale?: string;
  orgTaxRatePercent?: number;
}

type StatusFilter = 'all' | 'paid' | 'unpaid';
type SortColumn = 'date' | 'type' | 'notes' | 'total' | 'status';
type SortDirection = 'asc' | 'desc';

export default function CustomerInvoicesTable({
  invoices,
  customerId,
  customerName,
  customerEmail,
  customerJobs = [],
  locale = 'en',
  orgTaxRatePercent,
}: CustomerInvoicesTableProps) {
  const translations = getTranslations(locale);
  const isEs = locale.toLowerCase().startsWith('es');
  const router = useRouter();
  const [rows, setRows] = useState(invoices);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRow | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortColumn, setSortColumn] = useState<SortColumn>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setRows(invoices);
  }, [invoices]);

  const filteredRows = useMemo(() => {
    if (statusFilter === 'all') return rows;
    return rows.filter((invoice) => (invoice.status || '').toLowerCase() === statusFilter);
  }, [rows, statusFilter]);

  const sortedRows = useMemo(() => {
    const getDate = (inv: InvoiceRow) => new Date(`${inv.due_date}T00:00:00`).getTime() || 0;
    const getType = (inv: InvoiceRow) => (inv.invoice_type || 'standard').toLowerCase();
    const getNotes = (inv: InvoiceRow) => (inv.notes || '').trim().toLowerCase();
    const getTotal = (inv: InvoiceRow) => Number(inv.total_amount || 0);
    const getStatus = (inv: InvoiceRow) => ((inv.status || '').toLowerCase() === 'paid' ? 2 : 1);

    return [...filteredRows].sort((a, b) => {
      let result = 0;

      if (sortColumn === 'date') {
        result = getDate(a) - getDate(b);
      } else if (sortColumn === 'type') {
        result = getType(a).localeCompare(getType(b));
      } else if (sortColumn === 'notes') {
        result = getNotes(a).localeCompare(getNotes(b));
      } else if (sortColumn === 'total') {
        result = getTotal(a) - getTotal(b);
      } else if (sortColumn === 'status') {
        result = getStatus(a) - getStatus(b);
      }

      return sortDirection === 'asc' ? result : -result;
    });
  }, [filteredRows, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const paginatedRows = sortedRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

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

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const rowsPerPageLabel = isEs ? 'Filas por pagina' : 'Rows per page';
  const prevPageLabel = isEs ? 'Anterior' : 'Prev';
  const nextPageLabel = isEs ? 'Siguiente' : 'Next';
  const pageLabel = isEs ? 'Pagina' : 'Page';

  const handleMarkPaid = (invoiceId: string) => {
    startTransition(async () => {
      const result = await markInvoiceAsPaid(invoiceId, customerId);
      if (!result?.error) {
        setRows((current) => current.map((invoice) => (
          invoice.id === invoiceId ? { ...invoice, status: 'paid' } : invoice
        )));
      }
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">{translations.dashboard.invoicesAndLedger}</h2>
        <button
          type="button"
          onClick={() => setIsCreateModalOpen(true)}
          className="w-full sm:w-auto cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-lg transition shadow-sm inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5 text-white" />
          <span>{isEs ? 'Nueva Factura' : 'New Invoice'}</span>
        </button>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Desktop filter buttons */}
          <div className="hidden sm:flex gap-1 bg-gray-100 p-1 rounded-lg w-fit">
            {[
              { key: 'all' as const, label: translations.dashboard.filterAll },
              { key: 'unpaid' as const, label: translations.dashboard.filterUnpaid },
              { key: 'paid' as const, label: translations.dashboard.filterPaid },
            ].map((filter) => (
              <button
                key={filter.key}
                type="button"
                onClick={() => setStatusFilter(filter.key)}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition duration-150 cursor-pointer ${
                  statusFilter === filter.key
                    ? 'bg-white text-gray-900 shadow-xs border border-gray-200'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
          
          {/* Mobile filter dropdown */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="sm:hidden text-xs bg-white border border-gray-300 rounded-md px-3 py-1.5 text-slate-700 w-full"
          >
            {[
              { key: 'all' as const, label: translations.dashboard.filterAll },
              { key: 'unpaid' as const, label: translations.dashboard.filterUnpaid },
              { key: 'paid' as const, label: translations.dashboard.filterPaid },
            ].map((filter) => (
              <option key={filter.key} value={filter.key}>
                {filter.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 sm:ml-auto">
            <label htmlFor="customer-invoices-page-size" className="text-xs font-semibold text-slate-600 whitespace-nowrap">
              {rowsPerPageLabel}
            </label>
            <select
              id="customer-invoices-page-size"
              value={pageSize}
              onChange={(event) => setPageSize(Number(event.target.value))}
              className="text-xs bg-white border border-gray-300 rounded-md px-2 py-1.5 text-slate-700"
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
              className="text-xs font-semibold text-slate-700 border border-gray-300 rounded-md px-2.5 py-1.5 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {prevPageLabel}
            </button>

            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
              {pageLabel} {currentPage} / {totalPages}
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={currentPage >= totalPages}
              className="text-xs font-semibold text-slate-700 border border-gray-300 rounded-md px-2.5 py-1.5 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {nextPageLabel}
            </button>
          </div>
        </div>

        <section className="border border-gray-200 bg-white rounded-xl overflow-hidden shadow-xs">
          {filteredRows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 bg-slate-50 text-slate-500 font-bold">
                    <th className="p-4 table-date-column">
                      <button type="button" onClick={() => handleSort('date')} className="inline-flex items-center gap-1 cursor-pointer">
                        <span>{translations.dashboard.dueDate}</span>
                        {renderSortIndicator('date')}
                      </button>
                    </th>
                    <th className="p-4">
                      <button type="button" onClick={() => handleSort('type')} className="inline-flex items-center gap-1 cursor-pointer">
                        <span>{isEs ? 'Tipo' : 'Type'}</span>
                        {renderSortIndicator('type')}
                      </button>
                    </th>
                    <th className="p-4">
                      <button type="button" onClick={() => handleSort('notes')} className="inline-flex items-center gap-1 cursor-pointer">
                        <span>{isEs ? 'Notas' : 'Notes'}</span>
                        {renderSortIndicator('notes')}
                      </button>
                    </th>
                    <th className="p-4 text-right">
                      <button type="button" onClick={() => handleSort('total')} className="inline-flex items-center gap-1 justify-end cursor-pointer">
                        <span>{translations.dashboard.totalOwed}</span>
                        {renderSortIndicator('total')}
                      </button>
                    </th>
                    <th className="p-4 text-right">{isEs ? 'Pago' : 'Payment'}</th>
                    <th className="p-4 text-right">
                      <button type="button" onClick={() => handleSort('status')} className="inline-flex items-center gap-1 justify-end cursor-pointer">
                        <span>{translations.dashboard.status}</span>
                        {renderSortIndicator('status')}
                      </button>
                    </th>
                    <th className="p-4 text-right">{isEs ? 'Acciones' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paginatedRows.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50 transition">
                      <td className="p-4 text-slate-700 whitespace-nowrap table-date-column">
                        {new Date(`${inv.due_date}T00:00:00`).toLocaleDateString(isEs ? 'es-ES' : 'en-US')}
                      </td>
                      <td className="p-4 text-slate-700 font-normal whitespace-nowrap">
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
                      <td className="p-4 text-slate-600 font-normal">
                        {inv.notes ? (
                          <span className="block truncate max-w-xs" title={inv.notes}>
                            {inv.notes}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-4 text-right font-bold text-slate-800">{formatCurrency(Number(inv.total_amount || 0), normalizeCurrencyCode(inv.currency_code))}</td>
                      <td className="p-4 text-right">
                        {inv.status !== 'paid' && inv.stripe_payment_url ? (
                          <a
                            href={inv.stripe_payment_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-700 transition hover:bg-sky-100"
                          >
                            {isEs ? 'Cobrar' : 'Pay Link'}
                          </a>
                        ) : (
                          <span className="text-[10px] uppercase tracking-wide text-slate-300">N/A</span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        {(inv.status || '').toLowerCase() === 'paid' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase tracking-wide border bg-emerald-100 text-emerald-700 border-emerald-200">
                            {translations.dashboard.paid}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(inv.id)}
                            disabled={pending}
                            title={translations.dashboard.markAsPaid}
                            className="px-2 py-0.5 bg-red-50 hover:bg-emerald-50 text-red-700 hover:text-emerald-700 border border-red-200/80 hover:border-emerald-200/80 rounded-[5px] text-[10px] uppercase font-bold tracking-wide transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {translations.dashboard.unpaid}
                          </button>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingInvoice(inv)}
                            title={isEs ? 'Editar factura' : 'Edit invoice'}
                            aria-label={isEs ? 'Editar factura' : 'Edit invoice'}
                            className="inline-flex items-center justify-center p-1.5 rounded-md text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition duration-150 cursor-pointer border border-transparent hover:border-emerald-100"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => window.open(`/api/invoices/${inv.id}/pdf?lng=${locale}`, '_blank', 'noopener,noreferrer')}
                            title={isEs ? 'Imprimir factura' : 'Print invoice'}
                            aria-label={isEs ? 'Imprimir factura' : 'Print invoice'}
                            className="inline-flex items-center justify-center p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition duration-150 cursor-pointer border border-transparent hover:border-gray-200"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-slate-500 font-medium text-xs">{translations.dashboard.noStatements}</div>
          )}
        </section>
      </div>

      <EditInvoiceModal
        isOpen={!!editingInvoice}
        onClose={() => setEditingInvoice(null)}
        invoice={
          editingInvoice
            ? {
                ...editingInvoice,
                customerName: customerName || 'Customer',
                customerEmail: customerEmail || null,
              }
            : null
        }
        onSuccess={(updated) => {
          setRows((prev) =>
            prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
          );
        }}
        locale={locale}
        orgTaxRatePercent={orgTaxRatePercent}
      />

      {isCreateModalOpen && (
        <CreateInvoiceModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          customers={[{ id: customerId, first_name: customerName, email: customerEmail }]}
          jobs={customerJobs}
          defaultCustomerId={customerId}
          locale={locale}
          orgTaxRatePercent={orgTaxRatePercent}
          onSuccess={(createdInvoice) => {
            setRows((prev) => [createdInvoice, ...prev]);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}