import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Download } from 'lucide-react';
import { api, openProtectedFile } from '../../services/api.js';
import { readSessionCache, writeSessionCache } from '../../services/query.js';
import { errorMessage } from '../../utils/format.js';
import { Badge, Button, PageHeader, statusTone, useToast } from '../../components/common/ui.jsx';
import DocumentPanel from '../../features/documents/DocumentPanel.jsx';

export default function PatientProfilePage({ submissionBase }) {
  const { id } = useParams();
  const toast = useToast();
  const role = useSelector((state) => state.auth.user?.role);
  const cachedProfile = readSessionCache(`patient-profile:${id}`);
  const [data, setData] = useState(cachedProfile?.data || null);
  const [submissions, setSubmissions] = useState(cachedProfile?.submissions || []);
  const [documents, setDocuments] = useState(cachedProfile?.documents || null);

  async function loadDocuments() {
    const body = await api.get(`/patients/${id}/documents`);
    setDocuments(body.data);
    const current = readSessionCache(`patient-profile:${id}`) || {};
    writeSessionCache(`patient-profile:${id}`, { ...current, documents: body.data });
  }

  useEffect(() => {
    let active = true;
    api.get(`/patients/${id}`).then(async (body) => {
      if (!active) return;
      setData(body.data);
      const codes = body.data.appointments?.length
        ? body.data.appointments
        : [{ patientCode: body.data.patient.patientCode }];
      const lists = await Promise.all(
        codes.map((item) => api.get('/submissions', { patientCode: item.patientCode, limit: '100' })),
      );
      if (!active) return;
      const wanted = new Set(codes.map((item) => item.patientCode));
      const rows = lists
        .flatMap((list) => list.items || [])
        .filter((item) => wanted.has(item.patientCode))
        .sort((left, right) => String(right.formDate || '').localeCompare(String(left.formDate || '')));
      setSubmissions(rows);
      writeSessionCache(`patient-profile:${id}`, { data: body.data, submissions: rows, documents: cachedProfile?.documents || null });
    }).catch((error) => toast.error(errorMessage(error)));
    loadDocuments().then(() => {}).catch((error) => toast.error(errorMessage(error)));
    return () => { active = false; };
  }, [id, toast]);

  const appointments = useMemo(() => {
    if (!data) return [];
    return data.appointments?.length
      ? data.appointments
      : [{ id: data.patient.id, patientCode: data.patient.patientCode, departmentCode: data.patient.departmentCode }];
  }, [data]);

  if (!data) {
    return (
      <div className="space-y-4">
        <PageHeader title="Patient profile" text="Identity, documents, and past appointments." />
      </div>
    );
  }
  const patient = data.patient;
  const label = (code) => (code === 'SKIN' ? 'Skin' : code === 'DENTAL' || code === 'SURGERY' ? 'Dental' : code);
  const canUpload = role === 'ADMIN' || role === 'CLINIC_MANAGER';

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${patient.patientCode} · ${patient.fullName}`}
        text={appointments.length > 1
          ? 'This person has Skin and Dental records. Past appointments from both are listed below.'
          : `${label(patient.departmentCode)} record. Past appointments for this patient are listed below.`}
        actions={(
          <Button
            variant="secondary"
            onClick={() => openProtectedFile(`/patients/${patient.id}/history.pdf`, {
              downloadName: `${appointments.map((item) => item.patientCode).join('-')}-medical-history.pdf`,
              mimeType: 'application/pdf',
            }).catch((error) => toast.error(errorMessage(error)))}
          >
            <Download size={18} /> Download medical history
          </Button>
        )}
      />

      {appointments.length > 1 && (
        <div className="rounded-2xl bg-teal-50 px-4 py-3 text-base font-bold text-teal-950">
          {appointments.map((item) => (
            <p key={item.id}>{label(item.departmentCode)} form · {item.patientCode}</p>
          ))}
        </div>
      )}

      <section className="card grid gap-3 p-5 text-sm md:grid-cols-2">
        {[['Phone', patient.contactNumber], ['CNIC', patient.cnic], ['Date of birth', patient.dateOfBirth], ['Age', patient.age], ['Gender', patient.gender], ['City', patient.city], ['Address', patient.address]].map(([labelName, value]) => (
          <div key={labelName}>
            <p className="text-slate-400">{labelName}</p>
            <p className="font-bold">{value || '—'}</p>
          </div>
        ))}
      </section>

      {documents && (
        <DocumentPanel
          documents={documents.documents}
          visits={documents.visits}
          canUpload={canUpload}
          onChanged={loadDocuments}
        />
      )}

      {appointments.map((appointment) => {
        const visits = submissions.filter((item) => item.patientCode === appointment.patientCode);
        return (
          <section key={appointment.id} className="card p-5">
            <div className="mb-3">
              <h2 className="text-xl font-bold text-ink-900">{label(appointment.departmentCode)} · {appointment.patientCode}</h2>
              <p className="text-sm font-bold text-slate-600">
                {visits.length ? `${visits.length} past appointment${visits.length === 1 ? '' : 's'}` : 'No appointments yet'}
              </p>
            </div>
            <ul className="space-y-2 text-sm">
              {visits.map((item) => (
                <li key={item.id} className="rounded-xl border border-slate-200 px-3 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link className="font-bold text-brand-700" to={`${submissionBase}/${item.id}`}>
                      {item.formDate} · {item.procedure || 'No procedure'} · {item.doctorName || 'No doctor'}
                    </Link>
                    <div className="flex gap-2">
                      <Badge tone={statusTone(item.bookingStatus)}>{String(item.bookingStatus || '').replaceAll('_', ' ')}</Badge>
                      <Badge tone={statusTone(item.consultationStatus)}>{item.consultationStatus}</Badge>
                    </div>
                  </div>
                </li>
              ))}
              {!visits.length && <li className="font-bold text-slate-500">No form in this department yet.</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
