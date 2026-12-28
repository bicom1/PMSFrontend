import { Download } from 'lucide-react';
import { announceLiveChange } from '../../services/live.js';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { api, loadProtectedFile } from '../../services/api.js';
import { errorMessage } from '../../utils/format.js';
import { departmentLabel } from '../../utils/departments.js';
import { Badge, Button, Field, PageHeader, SelectInput, TextInput, useToast } from '../../components/common/ui.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import ScannerStation from './ScannerStation.jsx';

const FORM_TYPES = [
  { value: 'REGISTRATION', label: 'Patient registration form' },
  { value: 'CONSENT', label: 'Consent form' },
  { value: 'IDENTITY', label: 'Identity document' },
];

function statusTone(status) {
  if (status === 'SUBMITTED' || status === 'REVIEWED') return 'green';
  if (status === 'REJECTED') return 'rose';
  if (status === 'COMPLETED_NOT_SUBMITTED') return 'teal';
  return 'amber';
}

export default function DepartmentScanner({ departmentCode, homePath }) {
  const toast = useToast();
  const role = useSelector((state) => state.auth.user?.role);
  const canScan = ['ADMIN', 'CLINIC_MANAGER', 'RECEPTIONIST'].includes(role);
  const canReview = ['ADMIN', 'CLINIC_MANAGER'].includes(role);
  const prefix = departmentCode === 'SKIN' ? 'SKN' : 'DNT';
  const stationRef = useRef(null);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState([]);
  const [patient, setPatient] = useState(null);
  const [formType, setFormType] = useState('REGISTRATION');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState('');
  const [forms, setForms] = useState([]);
  const [rejectReason, setRejectReason] = useState('');
  const [savedPreview, setSavedPreview] = useState(null);

  async function refreshList() {
    const payload = await api.get('/registration-forms', { departmentCode, page: 1, limit: 20 });
    setForms(payload.items || []);
  }

  useEffect(() => {
    refreshList().catch(() => setForms([]));
  }, [departmentCode]);

  async function searchPatients() {
    try {
      const payload = await api.get('/registration-forms/patients', { departmentCode, q: query.trim() });
      setMatches(payload.data || []);
      if (!(payload.data || []).length) toast.error(`No ${prefix} patient matched that search`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function startForm(selected) {
    try {
      const payload = await api.post('/registration-forms', {
        departmentCode,
        patientCode: selected.patientCode,
        formType,
      });
      setPatient(selected);
      setForm(payload.data);
      await refreshList();
      toast.success(`${selected.patientCode} selected. Scan or upload the form pages.`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function savePages() {
    const station = stationRef.current;
    const generated = await station?.generatePdf();
    if (!generated?.blob) return null;
    if (!form || !patient) {
      toast.success('PDF generated. Choose the patient to save this form.');
      return generated;
    }
    const body = new FormData();
    generated.pages.forEach((page, index) => body.append('pages', page.blob, page.pdf ? `page-${index + 1}.pdf` : `page-${index + 1}.jpg`));
    body.append('pdf', generated.blob, `${patient.patientCode}-form.pdf`);
    body.append('source', generated.pages[0]?.source || 'UPLOAD');
    body.append('replace', 'true');
    const payload = await api.post(`/registration-forms/${form.id}/pages`, body);
    setForm(payload.data);
    await refreshList();
    toast.success('PDF saved on the patient record');
    return payload.data;
  }

  async function generatePdf() {
    setBusy('pdf');
    try {
      await savePages();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy('');
    }
  }

  async function submitForm() {
    if (!form || !patient) {
      toast.error(`Choose the ${prefix} patient before submitting`);
      return;
    }
    setBusy('submit');
    try {
      const saved = await savePages();
      const current = saved?.id ? saved : (await api.get(`/registration-forms/${form.id}`)).data;
      const payload = await api.post(`/registration-forms/${current.id}/submit`);
      announceLiveChange();
      setForm(payload.data);
      await refreshList();
      toast.success('Form submitted');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy('');
    }
  }

  async function review(decision) {
    try {
      const payload = await api.post(`/registration-forms/${form.id}/review`, { decision, reason: rejectReason });
      setForm(payload.data);
      setRejectReason('');
      await refreshList();
      toast.success(decision === 'REVIEWED' ? 'Form marked reviewed' : 'Form rejected');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function openSaved(item) {
    try {
      const payload = await api.get(`/registration-forms/${item.id}`);
      setForm(payload.data);
      setPatient({ patientCode: payload.data.patientCode, fullName: payload.data.patientName, departmentCode });
      if (payload.data.hasPdf) {
        const pdf = await loadProtectedFile(`/registration-forms/${item.id}/pdf`, { mimeType: 'application/pdf', filename: payload.data.pdfFilename });
        setSavedPreview(pdf.url);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  function downloadPdf() {
    const pdfBlob = stationRef.current?.pdfBlob;
    if (!pdfBlob && !savedPreview) {
      toast.error('Generate the PDF first');
      return;
    }
    const link = document.createElement('a');
    link.href = savedPreview || URL.createObjectURL(pdfBlob);
    link.download = `${patient?.patientCode || prefix}-form.pdf`;
    link.click();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${departmentLabel(departmentCode)} form scanner`}
        text={`This scanner stores files only against ${prefix} patient IDs.`}
        actions={<Link to={homePath} className="inline-flex h-12 items-center justify-center rounded-xl bg-white px-4 font-bold text-ink-900">All scanners</Link>}
      />

      {canScan && (
        <>
          {form && (
            <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
              <p className="text-base font-bold text-ink-900">{form.patientCode} · {form.patientName} · {form.formTypeLabel}</p>
              <Badge tone={statusTone(form.status)}>{form.statusLabel}</Badge>
            </div>
          )}
          {(!form || !['SUBMITTED', 'REVIEWED'].includes(form.status)) && (
            <ScannerStation ref={stationRef} departmentCode={departmentCode} hidePdfActions />
          )}
          <section className="card flex flex-wrap gap-2 p-5">
            {canScan && (!form || !['SUBMITTED', 'REVIEWED'].includes(form.status)) && <Button disabled={busy === 'pdf'} onClick={generatePdf}>Generate PDF</Button>}
            {canScan && form?.status === 'COMPLETED_NOT_SUBMITTED' && <Button disabled={busy === 'submit'} onClick={submitForm}>Submit form</Button>}
            <Button variant="secondary" onClick={downloadPdf}><Download size={18} /> Download PDF</Button>
          </section>
          {savedPreview && <iframe title="Saved form PDF" src={savedPreview} className="h-[420px] w-full rounded-2xl border border-slate-200" />}
          {canReview && form?.status === 'SUBMITTED' && (
            <div className="card grid gap-2 p-5 sm:grid-cols-[1fr_auto_auto]">
              <TextInput value={rejectReason} placeholder="Reason if rejecting" onChange={(event) => setRejectReason(event.target.value)} />
              <Button onClick={() => review('REVIEWED')}>Mark reviewed</Button>
              <Button variant="danger" onClick={() => review('REJECTED')}>Reject</Button>
            </div>
          )}
        </>
      )}

      {canScan && (
        <section className="card space-y-4 p-5">
          <div className="grid gap-3 md:grid-cols-[1fr_auto]">
            <Field label={`${prefix} patient ID or name`}>
              <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`${prefix}-000001`} />
            </Field>
            <div className="flex items-end"><Button onClick={searchPatients}>Find patient</Button></div>
          </div>
          {matches.length > 0 && (
            <div className="grid gap-2">
              {matches.map((item) => (
                <button key={item.id} type="button" className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left font-bold hover:border-brand-600" onClick={() => startForm(item)}>
                  <span>{item.patientCode} · {item.fullName}</span>
                  <span className="text-sm text-slate-500">{prefix}</span>
                </button>
              ))}
            </div>
          )}
          <Field label="Form type">
            <SelectInput value={formType} onChange={(event) => setFormType(event.target.value)}>
              {FORM_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </SelectInput>
          </Field>
        </section>
      )}

      <section className="card p-4">
        <h2 className="mb-3 font-bold">{departmentLabel(departmentCode)} scanned forms</h2>
        <DataTable
          rows={forms}
          rowKey={(row) => row.id}
          onRow={openSaved}
          emptyTitle="No scanned forms yet"
          emptyText={`Scan a ${prefix} registration form to start tracking.`}
          columns={[
            { key: 'patientCode', header: 'Patient ID' },
            { key: 'patientName', header: 'Name' },
            { key: 'formTypeLabel', header: 'Form' },
            { key: 'statusLabel', header: 'Status', render: (row) => <Badge tone={statusTone(row.status)}>{row.statusLabel}</Badge> },
            { key: 'pageCount', header: 'Pages' },
          ]}
        />
      </section>
    </div>
  );
}
