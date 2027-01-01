import { createClient } from '@/lib/supabaseServer';
import { redirect } from 'next/navigation';
import PrintPageButton from '@/components/dashboard/PrintPageButton';
import PrintReportFilters from '@/components/dashboard/PrintReportFilters';
import { getUserOrganization } from '@/lib/organization';

type ReportType = 'revenue' | 'expenses' | 'jobs' | 'customers' | 'estimates' | 'schedule';
type PeriodType = 'month' | '30d' | 'quarter' | 'year' | 'last_year' | 'all' | 'custom';

const REPORT_TYPES: ReportType[] = ['revenue', 'expenses', 'jobs', 'customers', 'estimates', 'schedule'];
const PERIOD_TYPES: PeriodType[] = ['month', '30d', 'quarter', 'year', 'last_year', 'all', 'custom'];

function toPeriodBounds(period: PeriodType): { start: Date; end: Date } {
  const now = new Date();

  if (period === 'month') {
    return {
      start: new Date(now.getFullYear(), now.getMonth(), 1),
      end: now,
    };
  }

  if (period === 'quarter') {
    const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
    return {
      start: new Date(now.getFullYear(), quarterStartMonth, 1),
      end: now,
    };
  }

  if (period === 'year') {
    return {
      start: new Date(now.getFullYear(), 0, 1),
      end: now,
    };
  }

  if (period === 'last_year') {
    return {
      start: new Date(now.getFullYear() - 1, 0, 1),
      end: new Date(now.getFullYear() - 1, 11, 31),
    };
  }

  return {
    start: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
    end: now,
  };
}

function isReportType(value: string | undefined): value is ReportType {
  return typeof value === 'string' && REPORT_TYPES.includes(value as ReportType);
}

function isPeriodType(value: string | undefined): value is PeriodType {
  return typeof value === 'string' && PERIOD_TYPES.includes(value as PeriodType);
}

function isDateInput(value: string | undefined): value is string {
  if (!value) return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function formatCurrency(value: number) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function formatDateShort(value: string | null | undefined, locale: string) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat(locale.startsWith('es') ? 'es-ES' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export default async function PrintReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ lng?: string }>;
  searchParams: Promise<{ report?: string; period?: string; start?: string; end?: string }>;
}) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;
  const locale = resolvedParams.lng ?? 'en';
  const isEs = locale.toLowerCase().startsWith('es');

  const reportParam = resolvedSearchParams.report;
  const periodParam = resolvedSearchParams.period;

  const selectedReport: ReportType = isReportType(reportParam) ? reportParam : 'revenue';
  const selectedPeriod: PeriodType = isPeriodType(periodParam) ? periodParam : '30d';
  const isAllTime = selectedPeriod === 'all';

  const fallbackBounds = toPeriodBounds(
    selectedPeriod === 'custom' || selectedPeriod === 'all' ? '30d' : selectedPeriod
  );

  const selectedStartDate = isDateInput(resolvedSearchParams.start)
    ? new Date(`${resolvedSearchParams.start}T00:00:00`)
    : fallbackBounds.start;
  const selectedEndDate = isDateInput(resolvedSearchParams.end)
    ? new Date(`${resolvedSearchParams.end}T23:59:59.999`)
    : fallbackBounds.end;

  const hasValidCustomRange =
    selectedPeriod === 'custom' &&
    isDateInput(resolvedSearchParams.start) &&
    isDateInput(resolvedSearchParams.end) &&
    selectedStartDate.getTime() <= selectedEndDate.getTime();

  const effectiveStartDate = hasValidCustomRange ? selectedStartDate : fallbackBounds.start;
  const effectiveEndDate = hasValidCustomRange ? selectedEndDate : fallbackBounds.end;

  const rangeStart = new Date(
    effectiveStartDate.getFullYear(),
    effectiveStartDate.getMonth(),
    effectiveStartDate.getDate(),
    0,
    0,
    0,
    0
  );
  const rangeEnd = new Date(
    effectiveEndDate.getFullYear(),
    effectiveEndDate.getMonth(),
    effectiveEndDate.getDate(),
    23,
    59,
    59,
    999
  );

  const rangeStartISO = rangeStart.toISOString();
  const rangeEndISO = rangeEnd.toISOString();
  const rangeStartDate = rangeStartISO.slice(0, 10);
  const rangeEndDate = rangeEndISO.slice(0, 10);
  const customStartValue = isDateInput(resolvedSearchParams.start) ? resolvedSearchParams.start : rangeStartDate;
  const customEndValue = isDateInput(resolvedSearchParams.end) ? resolvedSearchParams.end : rangeEndDate;

  const t = isEs
    ? {
        title: 'Reportes',
        subtitle: 'Genera reportes listos para imprimir y compartir con tu equipo o contabilidad.',
        sectionTitle: 'Reportes Disponibles',
        sectionDescription: 'Selecciona un reporte y genera una vista optimizada para impresion en papel o PDF.',
        reportRevenue: 'Resumen de Ingresos',
        reportExpenses: 'Resumen de Gastos',
        reportJobs: 'Rendimiento de Jobs',
        reportCustomers: 'Estado de Clientes',
        reportEstimates: 'Conversión de Cotizaciones',
        reportSchedule: 'Agenda Semanal',
        periodLabel: 'Periodo',
        periodThisMonth: 'Este mes',
        periodMonth: 'Ultimos 30 dias',
        periodQuarter: 'Trimestre actual',
        periodYear: 'Año actual',
        periodLastYear: 'Año pasado',
        periodAllTime: 'Todo el tiempo',
        periodCustom: 'Rango personalizado',
        selectRange: 'Seleccionar rango',
        cancel: 'Cancelar',
        last30Days: 'Últimos 30 días',
        thisQuarter: 'Este trimestre',
        yearToDate: 'Este año',
        applyRange: 'Aplicar rango',
        generate: 'Generar Vista de Impresion',
        print: 'Imprimir / Guardar PDF',
        totalRevenue: 'Total facturado',
        totalPaid: 'Pagado',
        totalUnpaid: 'Pendiente',
        outstandingBalance: 'Saldo pendiente neto',
        totalInvoices: 'Facturas totales',
        totalDraft: 'Total en borrador',
        totalSent: 'Total enviado',
        totalApproved: 'Total aprobado',
        records: 'Registros',
        thDate: 'Fecha',
        thCustomer: 'Cliente',
        thAmount: 'Monto',
        thStatus: 'Estado',
        thJob: 'Trabajo',
        totalExpenses: 'Total de gastos',
        thCategory: 'Categoria',
        thVendor: 'Proveedor',
        completedJobs: 'Jobs completados',
        scheduledJobs: 'Jobs agendados',
        thJobType: 'Servicio',
        thAddress: 'Direccion',
        totalCustomers: 'Clientes totales',
        withDebt: 'Con deuda',
        thName: 'Nombre',
        thEmail: 'Email',
        thOutstanding: 'Saldo pendiente',
        thPaid: 'Pagado',
        estimatesCreated: 'Cotizaciones creadas',
        approved: 'Aprobadas',
        conversionRate: 'Tasa de conversión',
        thTitle: 'Título',
        thCreated: 'Creada',
        upcomingJobs: 'Próximos jobs',
        thWhen: 'Programado',
        thTruck: 'Camión',
        noData: 'No hay datos en el periodo seleccionado.',
      }
    : {
        title: 'Reports',
        subtitle: 'Generate print-ready reports to share with your team or accounting workflow.',
        sectionTitle: 'Available Reports',
        sectionDescription: 'Select a report and generate a print-optimized view for paper or PDF.',
        reportRevenue: 'Revenue Summary',
        reportExpenses: 'Expense Summary',
        reportJobs: 'Job Performance',
        reportCustomers: 'Customer Status',
        reportEstimates: 'Quote Conversion',
        reportSchedule: 'Weekly Schedule',
        periodLabel: 'Period',
        periodThisMonth: 'This month',
        periodMonth: 'Last 30 days',
        periodQuarter: 'Current quarter',
        periodYear: 'Current year',
        periodLastYear: 'Last year',
        periodAllTime: 'All time',
        periodCustom: 'Custom range',
        selectRange: 'Select range',
        cancel: 'Cancel',
        last30Days: 'Last 30 days',
        thisQuarter: 'This quarter',
        yearToDate: 'Year to date',
        applyRange: 'Apply range',
        generate: 'Generate Print View',
        print: 'Print / Save PDF',
        totalRevenue: 'Total invoiced',
        totalPaid: 'Paid',
        totalUnpaid: 'Unpaid',
        outstandingBalance: 'Net outstanding',
        totalInvoices: 'Total invoices',
        totalDraft: 'Total in draft',
        totalSent: 'Total sent',
        totalApproved: 'Total approved',
        records: 'Records',
        thDate: 'Date',
        thCustomer: 'Customer',
        thAmount: 'Amount',
        thStatus: 'Status',
        thJob: 'Job',
        totalExpenses: 'Total expenses',
        thCategory: 'Category',
        thVendor: 'Vendor',
        completedJobs: 'Completed jobs',
        scheduledJobs: 'Scheduled jobs',
        thJobType: 'Service',
        thAddress: 'Address',
        totalCustomers: 'Total customers',
        withDebt: 'With debt',
        thName: 'Name',
        thEmail: 'Email',
        thOutstanding: 'Outstanding',
        thPaid: 'Paid',
        estimatesCreated: 'Quotes created',
        approved: 'Approved',
        conversionRate: 'Conversion rate',
        thTitle: 'Title',
        thCreated: 'Created',
        upcomingJobs: 'Upcoming jobs',
        thWhen: 'Scheduled',
        thTruck: 'Truck',
        noData: 'No records found for the selected period.',
      };

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { organization: org } = await getUserOrganization(user.id);

  if (!org) {
    redirect(`/${locale}/auth/access-pending`);
  }

  const reportLabels: Record<ReportType, string> = {
    revenue: t.reportRevenue,
    expenses: t.reportExpenses,
    jobs: t.reportJobs,
    customers: t.reportCustomers,
    estimates: t.reportEstimates,
    schedule: t.reportSchedule,
  };

  const periodLabels: Record<PeriodType, string> = {
    month: t.periodThisMonth,
    '30d': t.periodMonth,
    quarter: t.periodQuarter,
    year: t.periodYear,
    last_year: t.periodLastYear,
    all: t.periodAllTime,
    custom: t.periodCustom,
  };

  const pdfQuery = new URLSearchParams({
    report: selectedReport,
    period: selectedPeriod,
    lng: locale,
  });

  if (selectedPeriod === 'custom') {
    pdfQuery.set('start', customStartValue);
    pdfQuery.set('end', customEndValue);
  }

  const pdfHref = `/api/reports/pdf?${pdfQuery.toString()}`;

  let reportSummary: Array<{ label: string; value: string }> = [];
  let reportHeaders: string[] = [];
  let reportRows: Array<string[]> = [];

  if (selectedReport === 'revenue') {
    const { data: customers } = await supabase
      .from('customers')
      .select('id, first_name, last_name, company_name')
      .eq('organization_id', org.id);
    const customerMap = new Map<string, string>();
    (customers || []).forEach((c) => {
      const name = `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.company_name || 'Unknown';
      customerMap.set(c.id, name);
    });

    const customerIds = (customers || []).map((c) => c.id);
    let invoicesQuery = supabase
      .from('invoices')
      .select('created_at, customer_id, total_amount, status')
      .in('customer_id', customerIds);
    if (!isAllTime) {
      invoicesQuery = invoicesQuery.gte('created_at', rangeStartISO).lte('created_at', rangeEndISO);
    }
    const { data: invoices } = customerIds.length
      ? await invoicesQuery.order('created_at', { ascending: false })
      : { data: [] as any[] };

    const totalRevenue = (invoices || []).reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0);
    const totalPaid = (invoices || [])
      .filter((inv) => inv.status === 'paid')
      .reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0);
    const totalUnpaid = (invoices || [])
      .filter((inv) => inv.status === 'unpaid')
      .reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0);

    reportSummary = [
      { label: t.totalRevenue, value: formatCurrency(totalRevenue) },
      { label: t.totalPaid, value: formatCurrency(totalPaid) },
      { label: t.totalUnpaid, value: formatCurrency(totalUnpaid) },
      { label: t.totalInvoices, value: String(invoices?.length || 0) },
    ];
    reportHeaders = [t.thDate, t.thCustomer, t.thAmount, t.thStatus];
    reportRows = (invoices || []).map((inv) => [
      formatDateShort(inv.created_at, locale),
      customerMap.get(inv.customer_id) || 'Unknown',
      formatCurrency(Number(inv.total_amount || 0)),
      String(inv.status || '-'),
    ]);
  }

  if (selectedReport === 'expenses') {
    let expensesQuery = supabase
      .from('expenses')
      .select('expense_date, category, vendor, amount, jobs(job_type)')
      .eq('organization_id', org.id);
    if (!isAllTime) {
      expensesQuery = expensesQuery.gte('expense_date', rangeStartDate).lte('expense_date', rangeEndDate);
    }
    const { data: expenses } = await expensesQuery.order('expense_date', { ascending: false });

    const totalExpenses = (expenses || []).reduce((sum, exp) => sum + Number(exp.amount || 0), 0);
    reportSummary = [
      { label: t.totalExpenses, value: formatCurrency(totalExpenses) },
      { label: t.records, value: String(expenses?.length || 0) },
    ];
    reportHeaders = [t.thDate, t.thCategory, t.thJob, t.thVendor, t.thAmount];
    reportRows = (expenses || []).map((exp) => {
      const jobRecord = Array.isArray(exp.jobs) ? exp.jobs[0] : exp.jobs;

      return [
        formatDateShort(exp.expense_date, locale),
        String(exp.category || '-'),
        String(jobRecord?.job_type || (isEs ? 'Sin asignar' : 'Unassigned')),
        String(exp.vendor || '-'),
        formatCurrency(Number(exp.amount || 0)),
      ];
    });
  }

  if (selectedReport === 'jobs' || selectedReport === 'schedule') {
    const { data: customers } = await supabase
      .from('customers')
      .select('id, first_name, last_name, company_name')
      .eq('organization_id', org.id);
    const customerIds = (customers || []).map((c) => c.id);

    const customerMap = new Map<string, string>();
    (customers || []).forEach((c) => {
      const name = `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.company_name || 'Unknown';
      customerMap.set(c.id, name);
    });

    const { data: properties } = customerIds.length
      ? await supabase.from('properties').select('id, customer_id, street_address').in('customer_id', customerIds)
      : { data: [] as any[] };
    const propertyIds = (properties || []).map((p) => p.id);
    const propertyMap = new Map<string, { customerName: string; address: string }>();
    (properties || []).forEach((p) => {
      propertyMap.set(p.id, {
        customerName: customerMap.get(p.customer_id) || 'Unknown',
        address: p.street_address || '-',
      });
    });

    let jobsQuery = supabase
      .from('jobs')
      .select('scheduled_date, job_type, cost_amount, status, property_id, truck_id')
      .in('property_id', propertyIds);
    if (!isAllTime) {
      jobsQuery = jobsQuery.gte('scheduled_date', rangeStartDate).lte('scheduled_date', rangeEndDate);
    }
    const { data: jobs } = propertyIds.length
      ? await jobsQuery.order('scheduled_date', { ascending: true })
      : { data: [] as any[] };

    const activeJobs = (jobs || []).filter((job) => job.status !== 'archived');
    const completedCount = activeJobs.filter((job) => job.status === 'completed').length;
    const scheduledCount = activeJobs.filter((job) => job.status === 'scheduled').length;

    if (selectedReport === 'jobs') {
      reportSummary = [
        { label: t.completedJobs, value: String(completedCount) },
        { label: t.scheduledJobs, value: String(scheduledCount) },
        { label: t.records, value: String(activeJobs.length) },
      ];
      reportHeaders = [t.thWhen, t.thCustomer, t.thJobType, t.thAmount, t.thStatus];
      reportRows = activeJobs.map((job) => [
        formatDateShort(job.scheduled_date, locale),
        propertyMap.get(job.property_id)?.customerName || 'Unknown',
        String(job.job_type || '-'),
        formatCurrency(Number(job.cost_amount || 0)),
        String(job.status || '-'),
      ]);
    } else {
      reportSummary = [
        { label: t.upcomingJobs, value: String(activeJobs.length) },
        { label: t.scheduledJobs, value: String(scheduledCount) },
      ];
      reportHeaders = [t.thWhen, t.thCustomer, t.thAddress, t.thJobType, t.thStatus];
      reportRows = activeJobs.map((job) => [
        formatDateShort(job.scheduled_date, locale),
        propertyMap.get(job.property_id)?.customerName || 'Unknown',
        propertyMap.get(job.property_id)?.address || '-',
        String(job.job_type || '-'),
        String(job.status || '-'),
      ]);
    }
  }

  if (selectedReport === 'customers') {
    const { data: customers } = await supabase
      .from('customers')
      .select('id, first_name, last_name, company_name, email')
      .eq('organization_id', org.id)
      .order('last_name', { ascending: true });

    const customerIds = (customers || []).map((c) => c.id);
    let customerInvoicesQuery = supabase
      .from('invoices')
      .select('customer_id, total_amount, status, created_at')
      .in('customer_id', customerIds);
    if (!isAllTime) {
      customerInvoicesQuery = customerInvoicesQuery
        .gte('created_at', rangeStartISO)
        .lte('created_at', rangeEndISO);
    }
    const { data: invoices } = customerIds.length
      ? await customerInvoicesQuery
      : { data: [] as any[] };

    const unpaidByCustomer = new Map<string, number>();
    const paidByCustomer = new Map<string, number>();

    (invoices || []).forEach((inv) => {
      const amount = Number(inv.total_amount || 0);
      if (inv.status === 'unpaid') {
        unpaidByCustomer.set(inv.customer_id, (unpaidByCustomer.get(inv.customer_id) || 0) + amount);
      }
      if (inv.status === 'paid') {
        paidByCustomer.set(inv.customer_id, (paidByCustomer.get(inv.customer_id) || 0) + amount);
      }
    });

    const withDebt = Array.from(unpaidByCustomer.values()).filter((v) => v > 0).length;
    const totalUnpaid = Array.from(unpaidByCustomer.values()).reduce((sum, amount) => sum + amount, 0);
    const totalPaid = Array.from(paidByCustomer.values()).reduce((sum, amount) => sum + amount, 0);

    reportSummary = [
      { label: t.totalCustomers, value: String(customers?.length || 0) },
      { label: t.withDebt, value: String(withDebt) },
      { label: t.records, value: String(customers?.length || 0) },
      { label: t.totalUnpaid, value: formatCurrency(totalUnpaid) },
      { label: t.totalPaid, value: formatCurrency(totalPaid) },
      { label: t.outstandingBalance, value: formatCurrency(Math.max(totalUnpaid - totalPaid, 0)) },
    ];
    reportHeaders = [t.thName, t.thEmail, t.thOutstanding, t.thPaid];
    reportRows = (customers || []).map((customer) => {
      const name = `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.company_name || 'Unknown';
      return [
        name,
        String(customer.email || '-'),
        formatCurrency(unpaidByCustomer.get(customer.id) || 0),
        formatCurrency(paidByCustomer.get(customer.id) || 0),
      ];
    });
  }

  if (selectedReport === 'estimates') {
    let estimatesQuery = supabase
      .from('estimates')
      .select('created_at, title, estimated_amount, status')
      .eq('organization_id', org.id);
    if (!isAllTime) {
      estimatesQuery = estimatesQuery.gte('created_at', rangeStartISO).lte('created_at', rangeEndISO);
    }
    const { data: estimates } = await estimatesQuery.order('created_at', { ascending: false });

    const approvedCount = (estimates || []).filter((est) => est.status === 'approved').length;
    const conversionRate = estimates?.length ? Math.round((approvedCount / estimates.length) * 100) : 0;
    const totalByStatus = (status: string) =>
      (estimates || [])
        .filter((estimate) => estimate.status === status)
        .reduce((sum, estimate) => sum + Number(estimate.estimated_amount || 0), 0);

    reportSummary = [
      { label: t.estimatesCreated, value: String(estimates?.length || 0) },
      { label: t.approved, value: String(approvedCount) },
      { label: t.conversionRate, value: `${conversionRate}%` },
      { label: t.totalDraft, value: formatCurrency(totalByStatus('draft')) },
      { label: t.totalSent, value: formatCurrency(totalByStatus('sent')) },
      { label: t.totalApproved, value: formatCurrency(totalByStatus('approved')) },
    ];
    reportHeaders = [t.thCreated, t.thTitle, t.thAmount, t.thStatus];
    reportRows = (estimates || []).map((est) => [
      formatDateShort(est.created_at, locale),
      String(est.title || '-'),
      formatCurrency(Number(est.estimated_amount || 0)),
      String(est.status || '-'),
    ]);
  }

  return (
    <main className="flex-1 overflow-y-auto">
      <div className="w-full px-6 md:px-10 pt-10 pb-8 grid grid-cols-1 gap-8 text-left">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.title}</h1>
          <p className="text-xs text-slate-400 mt-1">{t.subtitle}</p>
        </div>

        <section className="space-y-4">
          <PrintReportFilters
            reportTypes={REPORT_TYPES}
            periodTypes={PERIOD_TYPES}
            reportLabels={reportLabels}
            periodLabels={periodLabels}
            selectedReport={selectedReport}
            selectedPeriod={selectedPeriod}
            customStartValue={customStartValue}
            customEndValue={customEndValue}
            locale={locale}
            sectionTitle={t.sectionTitle}
            periodLabel={t.periodLabel}
            periodCustomLabel={t.periodCustom}
            selectRangeLabel={t.selectRange}
            applyRangeLabel={t.applyRange}
            cancelLabel={t.cancel}
            last30DaysLabel={t.last30Days}
            thisQuarterLabel={t.thisQuarter}
            yearToDateLabel={t.yearToDate}
            generateLabel={t.generate}
          />
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">{reportLabels[selectedReport]}</h3>
            <PrintPageButton label={t.print} href={pdfHref} />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {reportSummary.map((metric) => (
              <div key={metric.label} className="border border-gray-200 rounded-xl p-3.5 bg-white shadow-2xs">
                <p className="text-xs uppercase font-semibold tracking-wider text-slate-500">{metric.label}</p>
                <p className="text-xl font-bold text-slate-900 mt-1">{metric.value}</p>
              </div>
            ))}
          </div>

          {reportRows.length === 0 ? (
            <p className="text-xs text-slate-500">{t.noData}</p>
          ) : (
            <div className="overflow-x-auto border border-gray-200 rounded-xl bg-white shadow-2xs">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    {reportHeaders.map((header) => (
                      <th key={header} className="text-left py-2.5 px-3 text-xs font-semibold text-slate-500">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reportRows.map((row, rowIndex) => (
                    <tr key={`${row.join('-')}-${rowIndex}`} className="border-t border-gray-100 hover:bg-slate-50/60">
                      {row.map((cell, cellIndex) => (
                        <td key={`${rowIndex}-${cellIndex}`} className="py-2.5 px-3 text-sm text-gray-800">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
