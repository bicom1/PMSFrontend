import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { Badge, Button, PageHeader, Spinner, TextInput } from '../../components/common/ui.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import { Pagination } from '../../components/common/ui.jsx';
import { http } from '../../services/api.js';
import { useApiQuery, useDebouncedValue, usePagedQuery, useQueryError } from '../../services/query.js';

const PAGE_SIZES = ['5', '10', '25', '50', '100'];
const MIN_REGISTRATIONS = ['', '1', '2', '3', '4', '5', '10', '25'];

export default function ReportScreen({ allowClinical = false }) {
  const [query, setQuery] = useState({
    page: 1,
    limit: 10,
    departmentCode: '',
    bookingStatus: '',
    consultationStatus: '',
    doctorId: '',
    dateFrom: '',
    dateTo: '',
    search: '',
    referredBy: '',
    remarkCategory: '',
    minPatients: '',
  });
  const search = useDebouncedValue(query.search);
  const params = useMemo(() => {
    const next = Object.fromEntries(Object.entries({ ...query, search }).filter(([, value]) => value !== '' && value != null));
    if (!allowClinical) delete next.remarkCategory;
    return next;
  }, [query, search, allowClinical]);
  const reportQuery = usePagedQuery(['reports', params], '/reports', params);
  const analyticsQuery = usePagedQuery(['reports-analytics', params], '/reports/analytics', params);
  const referralQuery = useApiQuery(['master-data', 'REFERRAL_SOURCE'], '/master-data', { type: 'REFERRAL_SOURCE', active: 'true' }, { staleTime: 5 * 60_000 });
  const categoryQuery = useApiQuery(['master-data', 'REMARK_CATEGORY'], '/master-data', { type: 'REMARK_CATEGORY', active: 'true' }, { enabled: allowClinical, staleTime: 5 * 60_000 });
  const doctorQuery = useApiQuery(['directory-doctors'], '/directory/doctors', { limit: '100' }, { staleTime: 5 * 60_000 });
  useQueryError(reportQuery.error || analyticsQuery.error);
  const report = reportQuery.data;
  const analytics = analyticsQuery.data?.data;
  const referrals = referralQuery.data?.data || [];
  const categories = categoryQuery.data?.data || [];
  const doctors = doctorQuery.data?.data || [];
  const doctorOptions = query.departmentCode
    ? doctors.filter((doctor) => (doctor.departments || []).some((item) => item.code === query.departmentCode))
    : doctors;

  function update(partial) {
    setQuery((current) => ({ ...current, page: 1, ...partial }));
  }

  async function download(path, filename) {
    const exportParams = Object.fromEntries(Object.entries(params).filter(([key, value]) => key !== 'page' && value !== '' && value != null));
    const response = await http.get(path, { params: exportParams, responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports & analytics"
        text={allowClinical
          ? 'Operational and clinical reporting with doctor performance by department.'
          : 'Operational reporting with doctor performance by department. Clinical notes remain with clinicians and administrators.'}
        actions={(
          <>
            <Button variant="secondary" onClick={() => download('/reports/export.csv', 'clinic-report.csv')}><Download size={18} /> Export CSV</Button>
            <Button onClick={() => download('/reports/export.xlsx', 'clinic-report.xlsx')}><FileSpreadsheet size={18} /> Export Excel</Button>
          </>
        )}
      />

      <div className="card grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Patient search</span>
          <TextInput placeholder="Name, phone, or patient ID" value={query.search} onChange={(event) => update({ search: event.target.value })} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Department</span>
          <select className="field" value={query.departmentCode} onChange={(event) => update({ departmentCode: event.target.value, doctorId: '' })}>
            <option value="">All departments</option>
            <option value="SKIN">Skin</option>
            <option value="SURGERY">Surgery</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Attending doctor</span>
          <select className="field" value={query.doctorId} onChange={(event) => update({ doctorId: event.target.value })}>
            <option value="">All doctors</option>
            {doctorOptions.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.fullName}</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Booking status</span>
          <select className="field" value={query.bookingStatus} onChange={(event) => update({ bookingStatus: event.target.value })}>
            <option value="">All booking statuses</option>
            <option value="BOOKED">Booked appointments</option>
            <option value="NOT_BOOKED">Pending booking</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Consultation status</span>
          <select className="field" value={query.consultationStatus} onChange={(event) => update({ consultationStatus: event.target.value })}>
            <option value="">All consultations</option>
            <option value="PENDING">Pending consultation</option>
            <option value="COMPLETED">Completed consultation</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Referral source</span>
          <select className="field" value={query.referredBy} onChange={(event) => update({ referredBy: event.target.value })}>
            <option value="">All referral sources</option>
            {referrals.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        {allowClinical && (
          <label className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Clinical category</span>
            <select className="field" value={query.remarkCategory} onChange={(event) => update({ remarkCategory: event.target.value })}>
              <option value="">All clinical categories</option>
              {categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        )}
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Date from</span>
          <TextInput type="date" value={query.dateFrom} onChange={(event) => update({ dateFrom: event.target.value })} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Date to</span>
          <TextInput type="date" value={query.dateTo} onChange={(event) => update({ dateTo: event.target.value })} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Rows per page</span>
          <select className="field" value={String(query.limit)} onChange={(event) => update({ limit: Number(event.target.value) })}>
            {PAGE_SIZES.map((size) => <option key={size} value={size}>{size} appointments</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Doctor min. registrations</span>
          <select className="field" value={query.minPatients} onChange={(event) => update({ minPatients: event.target.value })}>
            <option value="">Any registration volume</option>
            {MIN_REGISTRATIONS.filter(Boolean).map((size) => <option key={size} value={size}>{size}+ registered patients</option>)}
          </select>
        </label>
        <div className="flex items-end">
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => setQuery({
              page: 1, limit: 10, departmentCode: '', bookingStatus: '', consultationStatus: '', doctorId: '',
              dateFrom: '', dateTo: '', search: '', referredBy: '', remarkCategory: '', minPatients: '',
            })}
          >
            Clear filters
          </Button>
        </div>
      </div>

      {analytics && (
        <>
          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <div className="card min-w-0 overflow-hidden p-4">
              <h2 className="font-bold">Appointment conversion · {analytics.conversion.rate}%</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={[{ name: 'Booked', value: analytics.conversion.booked }, { name: 'Not booked', value: analytics.conversion.notBooked }]} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80}>
                      <Cell fill="#0f766e" /><Cell fill="#f59e0b" />
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card min-w-0 overflow-hidden p-4">
              <h2 className="font-bold">Procedures by volume</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.proceduresPerDepartment}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="procedure" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0f766e" radius={6} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="card p-4">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">Doctor performance</h2>
                <p className="text-sm font-bold text-slate-600">Registrations and outcomes by doctor and department for the current filters.</p>
              </div>
              {query.minPatients && <Badge tone="teal">{query.minPatients}+ registrations</Badge>}
            </div>
            <DataTable
              rows={analytics.doctorStats || []}
              rowKey={(row) => `${row.doctorId || row.doctor}-${row.department}`}
              emptyTitle="No doctor performance data"
              emptyText="Adjust filters or register appointments to see doctor performance."
              columns={[
                { key: 'doctor', header: 'Doctor' },
                { key: 'department', header: 'Department', render: (row) => row.department === 'SKIN' ? 'Skin' : row.department === 'SURGERY' ? 'Surgery' : row.department || '—' },
                { key: 'registrations', header: 'Registrations' },
                { key: 'booked', header: 'Booked' },
                { key: 'notBooked', header: 'Not booked' },
                { key: 'pending', header: 'Pending consult' },
                { key: 'completed', header: 'Completed' },
                { key: 'bookingRate', header: 'Booking %', render: (row) => `${row.bookingRate ?? 0}%` },
                { key: 'completionRate', header: 'Completion %', render: (row) => `${row.completionRate ?? 0}%` },
              ]}
            />
          </div>
        </>
      )}

      <div className="card min-w-0 overflow-hidden p-4">
        {reportQuery.isPending && <Spinner label="Loading appointments" />}
        <p className="mb-3 text-base font-bold text-slate-600">{report?.meta?.total || 0} matching appointments</p>
        <DataTable
          rows={report?.items || []}
          rowKey={(row) => row.id}
          columns={[
            { key: 'patientCode', header: 'Patient ID' },
            { key: 'patientName', header: 'Patient name' },
            { key: 'phoneNumber', header: 'Contact number' },
            { key: 'department', header: 'Department' },
            { key: 'procedure', header: 'Procedure' },
            { key: 'doctorName', header: 'Attending doctor' },
            { key: 'formDate', header: 'Visit date' },
            { key: 'bookingStatus', header: 'Booking status' },
            { key: 'consultationStatus', header: 'Consultation' },
          ]}
        />
        <Pagination meta={report?.meta} onPage={(page) => setQuery((current) => ({ ...current, page }))} />
      </div>
    </div>
  );
}
