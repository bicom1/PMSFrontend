import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { Button, PageHeader, Spinner, TextInput } from '../../components/common/ui.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import { Pagination } from '../../components/common/ui.jsx';
import { http } from '../../services/api.js';
import { useApiQuery, usePagedQuery, useQueryError } from '../../services/query.js';

const PAGE_SIZES = ['5', '10', '25', '50', '100'];

const EMPTY_FILTERS = {
  departmentCode: '',
  bookingStatus: '',
  consultationStatus: '',
  doctorId: '',
  dateFrom: '',
  dateTo: '',
  search: '',
  referredBy: '',
  remarkCategory: '',
  limit: 10,
};

function toParams(filters, page, allowClinical) {
  const next = Object.fromEntries(
    Object.entries({ ...filters, page }).filter(([, value]) => value !== '' && value != null),
  );
  if (!allowClinical) delete next.remarkCategory;
  return next;
}

export default function ReportScreen({ allowClinical = false }) {
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState({ ...EMPTY_FILTERS, page: 1 });
  const params = useMemo(() => toParams(applied, applied.page, allowClinical), [applied, allowClinical]);
  const reportQuery = usePagedQuery(['reports', params], '/reports', params);
  const referralQuery = useApiQuery(['master-data', 'REFERRAL_SOURCE'], '/master-data', { type: 'REFERRAL_SOURCE', active: 'true' }, { staleTime: 5 * 60_000 });
  const categoryQuery = useApiQuery(['master-data', 'REMARK_CATEGORY'], '/master-data', { type: 'REMARK_CATEGORY', active: 'true' }, { enabled: allowClinical, staleTime: 5 * 60_000 });
  const doctorQuery = useApiQuery(['directory-doctors'], '/directory/doctors', { limit: '100' }, { staleTime: 5 * 60_000 });
  useQueryError(reportQuery.error);
  const report = reportQuery.data;
  const referrals = referralQuery.data?.data || [];
  const categories = categoryQuery.data?.data || [];
  const doctors = doctorQuery.data?.data || [];
  const doctorOptions = draft.departmentCode
    ? doctors.filter((doctor) => (doctor.departments || []).some((item) => item.code === draft.departmentCode))
    : doctors;

  function updateDraft(partial) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function applyFilters() {
    setApplied({ ...draft, page: 1 });
  }

  function clearFilters() {
    setDraft(EMPTY_FILTERS);
    setApplied({ ...EMPTY_FILTERS, page: 1 });
  }

  async function download(path, filename) {
    const exportParams = Object.fromEntries(
      Object.entries(params).filter(([key, value]) => key !== 'page' && value !== '' && value != null),
    );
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
          ? 'Filter and export appointment records across Skin and Dental.'
          : 'Filter and export appointment records. Clinical notes remain with clinicians and administrators.'}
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
          <TextInput placeholder="Name, phone, or patient ID" value={draft.search} onChange={(event) => updateDraft({ search: event.target.value })} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Department</span>
          <select className="field" value={draft.departmentCode} onChange={(event) => updateDraft({ departmentCode: event.target.value, doctorId: '' })}>
            <option value="">All departments</option>
            <option value="SKIN">Skin</option>
            <option value="SURGERY">Surgery</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Attending doctor</span>
          <select className="field" value={draft.doctorId} onChange={(event) => updateDraft({ doctorId: event.target.value })}>
            <option value="">All doctors</option>
            {doctorOptions.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.fullName}</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Booking status</span>
          <select className="field" value={draft.bookingStatus} onChange={(event) => updateDraft({ bookingStatus: event.target.value })}>
            <option value="">All booking statuses</option>
            <option value="BOOKED">Booked appointments</option>
            <option value="NOT_BOOKED">Pending booking</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Consultation status</span>
          <select className="field" value={draft.consultationStatus} onChange={(event) => updateDraft({ consultationStatus: event.target.value })}>
            <option value="">All consultations</option>
            <option value="PENDING">Pending consultation</option>
            <option value="COMPLETED">Completed consultation</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Referral source</span>
          <select className="field" value={draft.referredBy} onChange={(event) => updateDraft({ referredBy: event.target.value })}>
            <option value="">All referral sources</option>
            {referrals.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        {allowClinical && (
          <label className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Clinical category</span>
            <select className="field" value={draft.remarkCategory} onChange={(event) => updateDraft({ remarkCategory: event.target.value })}>
              <option value="">All clinical categories</option>
              {categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        )}
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Date from</span>
          <TextInput type="date" value={draft.dateFrom} onChange={(event) => updateDraft({ dateFrom: event.target.value })} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Date to</span>
          <TextInput type="date" value={draft.dateTo} onChange={(event) => updateDraft({ dateTo: event.target.value })} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Rows per page</span>
          <select className="field" value={String(draft.limit)} onChange={(event) => updateDraft({ limit: Number(event.target.value) })}>
            {PAGE_SIZES.map((size) => <option key={size} value={size}>{size} appointments</option>)}
          </select>
        </label>
        <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-2">
          <Button className="w-full" onClick={applyFilters}>Apply filters</Button>
          <Button variant="secondary" className="w-full" onClick={clearFilters}>Clear filters</Button>
        </div>
      </div>

      <div className="card min-w-0 overflow-hidden p-4">
        <div className="mb-3">
          <h2 className="text-xl font-bold text-ink-900">Matching appointments</h2>
          <p className="text-sm font-bold text-slate-600">{report?.meta?.total || 0} appointments match the current filters</p>
        </div>
        {reportQuery.isPending && !reportQuery.data && <div className="space-y-3 py-4">{[1,2,3].map((row) => <div key={row} className="h-10 animate-pulse rounded-xl bg-slate-100" />)}</div>}
        <DataTable
          rows={report?.items || []}
          rowKey={(row) => row.id}
          emptyTitle="No matching appointments"
          emptyText="Adjust or clear the filters, then apply again."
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
        <Pagination meta={report?.meta} onPage={(page) => setApplied((current) => ({ ...current, page }))} />
      </div>
    </div>
  );
}
