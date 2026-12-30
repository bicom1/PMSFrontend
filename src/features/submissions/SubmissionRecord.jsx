import { CalendarCheck, CalendarX, Download, FileText, Printer, Stethoscope, StickyNote, UserRoundPen } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { api, openProtectedFile, openProtectedPdf } from '../../services/api.js';
import { readSessionCache, writeSessionCache } from '../../services/query.js';
import { clinicToday, errorMessage, formatHeight, formatWhen } from '../../utils/format.js';
import { normalizeDepartmentCode } from '../../utils/departments.js';
import { Badge, Button, Field, PageHeader, TextArea, TextInput, statusTone, useToast } from '../../components/common/ui.jsx';
import SearchableSelect from '../../components/common/SearchableSelect.jsx';
import ProcedureMultiSelect from '../../components/common/ProcedureMultiSelect.jsx';
import DocumentPanel from '../documents/DocumentPanel.jsx';
import VoiceDocumentation from '../voice/VoiceDocumentation.jsx';

const tabs = ['Overview', 'Patient profile', 'Medical history', 'Documents', 'Prescriptions', 'Clinical remarks'];

function prettyStatus(status) {
  return String(status || '—').replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function seedFromRow(row) {
  if (!row) return null;
  return {
    submission: row,
    patient: {
      id: row.patientId,
      patientCode: row.patientCode,
      fullName: row.patientName,
      contactNumber: row.phoneNumber || '',
    },
    skinDetails: null,
    surgeryDetails: null,
    departmentFields: [],
    linkedVisit: null,
    documents: [],
    prescriptions: [],
    remarks: [],
    voiceRecordings: [],
    history: [],
    capabilities: {},
  };
}

function seedRecordFromLists(queryClient, id) {
  const lists = queryClient.getQueriesData({ queryKey: ['submissions'] });
  for (const [, data] of lists) {
    const row = (data?.items || []).find((item) => String(item.id) === String(id));
    if (row) return seedFromRow(row);
  }
  const dashboards = queryClient.getQueriesData({ queryKey: ['dashboard'] });
  for (const [, data] of dashboards) {
    const row = (data?.data?.recent || data?.recent || []).find((item) => String(item.id) === String(id));
    if (row) return seedFromRow(row);
  }
  return null;
}

function assignedDoctorIds(visit) {
  if (visit?.doctorIds?.length) return visit.doctorIds.map((item) => String(item));
  if (visit?.doctorId) return [String(visit.doctorId)];
  return [];
}

function sameDoctorIds(left = [], right = []) {
  if (left.length !== right.length) return false;
  const other = new Set(right.map(String));
  return left.every((id) => other.has(String(id)));
}

function surgeryDetailRows(details) {
  if (!details) {
    return [
      ['Anesthesia type', ''],
      ['Diet', ''],
      ['Blood test status', ''],
      ['Location of procedure', ''],
      ['MRI', ''],
      ['Dental cost', ''],
      ['Follow-up sessions', ''],
      ['Any other', ''],
    ];
  }
  return [
    ['Anesthesia type', details.anesthesiaTypeLabel || details.anesthesiaType],
    ['Diet', details.dietLabel || details.diet],
    ['Blood test status', details.bloodTestStatusLabel || details.bloodTestStatus],
    ['Location of procedure', details.locationOfSurgeryLabel || details.locationOfSurgery],
    ['MRI', details.mriLabel || details.mri],
    ['Dental cost', details.surgeryCost],
    ['Follow-up sessions', details.followUpSessions],
    ['Any other', details.anyOther],
  ];
}

export default function SubmissionRecord({ id }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const userRole = useSelector((state) => state.auth.user?.role);
  const detailPath = userRole === 'DOCTOR' ? `/doctor/patients/${id}` : `/submissions/${id}`;
  const cachedRecord = queryClient.getQueryData(['submission', id, detailPath])?.data
    || readSessionCache(`submission:${id}:${detailPath}`)
    || seedRecordFromLists(queryClient, id);
  const [record, setRecord] = useState(cachedRecord || null);
  const localChangeRef = useRef(0);
  const [tab, setTab] = useState('Overview');
  const [doctors, setDoctors] = useState([]);
  const [procedures, setProcedures] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const [remark, setRemark] = useState(cachedRecord?.submission?.operationalRemark || '');
  const [doctorIds, setDoctorIds] = useState([]);
  const [procedureIds, setProcedureIds] = useState([]);
  const [referredBy, setReferredBy] = useState('');
  const [referredByOther, setReferredByOther] = useState('');
  const [formDate, setFormDate] = useState('');
  const [reason, setReason] = useState('');
  const [medicines, setMedicines] = useState([{ name: '', dose: '', frequency: '', duration: '', instructions: '' }]);
  const [rxDate, setRxDate] = useState(clinicToday);
  const [editingRx, setEditingRx] = useState(null);
  const [historyId, setHistoryId] = useState(null);
  const [linkedDoctorIds, setLinkedDoctorIds] = useState([]);
  const [surgeryForm, setSurgeryForm] = useState({
    anesthesiaType: '',
    diet: '',
    bloodTestStatus: '',
    locationOfSurgery: '',
    mri: '',
    surgeryCost: '',
    followUpSessions: '',
    anyOther: '',
  });
  const [surgeryOptions, setSurgeryOptions] = useState({
    ANESTHESIA_TYPE: [],
    DIET: [],
    BLOOD_TEST_STATUS: [],
    SURGERY_LOCATION: [],
    MRI_STATUS: [],
  });
  const [skinForm, setSkinForm] = useState([]);

  function applyRecord(body) {
    setRecord(body.data);
    writeSessionCache(`submission:${id}:${detailPath}`, body.data);
    setRemark(body.data.submission.operationalRemark || '');
    setDoctorIds(assignedDoctorIds(body.data.submission));
    const savedProcedures = body.data.submission.procedureIds?.length
      ? body.data.submission.procedureIds.map((item) => String(item))
      : (body.data.submission.procedureId ? [String(body.data.submission.procedureId)] : []);
    setProcedureIds(savedProcedures);
    setReferredBy(body.data.submission.referredBy || '');
    setReferredByOther(body.data.submission.referredByOther || '');
    setFormDate(body.data.submission.formDate || '');
    const surgery = body.data.surgeryDetails || {};
    setSurgeryForm({
      anesthesiaType: surgery.anesthesiaType || '',
      diet: surgery.diet || '',
      bloodTestStatus: surgery.bloodTestStatus || '',
      locationOfSurgery: surgery.locationOfSurgery || '',
      mri: surgery.mri || '',
      surgeryCost: surgery.surgeryCost == null ? '' : String(surgery.surgeryCost),
      followUpSessions: surgery.followUpSessions == null ? '' : String(surgery.followUpSessions),
      anyOther: surgery.anyOther || '',
    });
    setLinkedDoctorIds(assignedDoctorIds(body.data.linkedVisit));
    const savedSkin = new Map((body.data.skinDetails?.fields || []).map((field) => [field.key, field.value || '']));
    const definitions = body.data.departmentFields?.length
      ? body.data.departmentFields
      : (body.data.skinDetails?.fields || []).map((field) => ({ key: field.key, label: field.label }));
    setSkinForm(definitions
      .filter((field) => field.key !== 'xyz' && String(field.label || '').trim().toLowerCase() !== 'xyz')
      .map((field) => ({
      key: field.key,
      label: field.label,
      value: savedSkin.has(field.key) ? savedSkin.get(field.key) : '',
      placeholder: field.placeholder || '',
    })));
  }

  async function load() {
    const body = await api.get(detailPath);
    queryClient.setQueryData(['submission', id, detailPath], body);
    applyRecord(body);
  }

  function updateRecordData(update) {
    localChangeRef.current += 1;
    setRecord((current) => {
      if (!current) return current;
      const next = update(current);
      queryClient.setQueryData(['submission', id, detailPath], { success: true, data: next });
      writeSessionCache(`submission:${id}:${detailPath}`, next);
      return next;
    });
  }

  useEffect(() => {
    let active = true;
    // Paint instantly from cache, then refresh in the background.
    const cached = queryClient.getQueryData(['submission', id, detailPath]);
    if (cached?.data) applyRecord(cached);
    else if (cachedRecord) applyRecord({ data: cachedRecord });
    // Always hit the API so staff review (shared unread) is marked when either admin or manager opens.
    // Doctors load via /doctor/patients so assigned doctors always receive department form details.
    let initial = true;
    async function refresh(silent = false) {
      try {
        if (silent && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        const localVersion = localChangeRef.current;
        const body = await api.get(detailPath);
        if (!active) return;
        if (localVersion !== localChangeRef.current) {
          refresh(true);
          return;
        }
        queryClient.setQueryData(['submission', id, detailPath], body);
        writeSessionCache(`submission:${id}:${detailPath}`, body.data);
        if (initial) {
          initial = false;
          queryClient.invalidateQueries({ queryKey: ['alerts'] });
          queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['submissions'] });
        }
        if (silent) {
          // Update displayed details without wiping fields the manager is still editing.
          setRecord((current) => {
            if (!current) return body.data;
            return {
              ...current,
              submission: body.data.submission,
              surgeryDetails: body.data.surgeryDetails,
              skinDetails: body.data.skinDetails,
              linkedVisit: body.data.linkedVisit,
              history: body.data.history,
              patient: body.data.patient,
              documents: body.data.documents,
              departmentFields: body.data.departmentFields,
              capabilities: body.data.capabilities,
              remarks: body.data.remarks,
              voiceRecordings: body.data.voiceRecordings,
              prescriptions: body.data.prescriptions,
            };
          });
          return;
        }
        applyRecord(body);
      } catch (error) {
        if (active && !silent) toast.error(errorMessage(error));
      }
    }
    refresh(Boolean(cached?.data));
    // Slow silent sync — avoids hammering weak connections.
    const timer = setInterval(() => { refresh(true); }, 60_000);
    let missedRefresh = false;
    const onRemarksChanged = () => {
      if (document.visibilityState === 'hidden') {
        missedRefresh = true;
        return;
      }
      refresh(true);
    };
    const onRecordVisible = () => {
      if (document.visibilityState === 'visible' && missedRefresh) {
        missedRefresh = false;
        refresh(true);
      }
    };
    window.addEventListener('cpms:remarks-changed', onRemarksChanged);
    window.addEventListener('cpms:data-changed', onRemarksChanged);
    document.addEventListener('visibilitychange', onRecordVisible);
    const canAssignVisit = userRole === 'ADMIN' || userRole === 'CLINIC_MANAGER';
    if (canAssignVisit) {
      (async () => {
        try {
          const all = await queryClient.fetchQuery({
            queryKey: ['directory-doctors'],
            queryFn: () => api.get('/directory/doctors', { limit: '100' }),
            staleTime: 5 * 60_000,
          });
          if (!active) return;
          setDoctors(Array.isArray(all.data) ? all.data : (all.data?.items || []));
        } catch (error) {
          if (active) toast.error(errorMessage(error) || 'Could not load doctors');
        }
      })();
      queryClient.fetchQuery({
        queryKey: ['procedures', 'active'],
        queryFn: () => api.get('/procedures', { active: 'true' }),
        staleTime: 5 * 60_000,
      }).then((body) => {
        if (!active) return;
        setProcedures(Array.isArray(body.data) ? body.data : (body.data?.items || []));
      }).catch((error) => { if (active) toast.error(errorMessage(error) || 'Could not load procedures'); });
      queryClient.fetchQuery({
        queryKey: ['master-data', 'REFERRAL_SOURCE'],
        queryFn: () => api.get('/master-data', { type: 'REFERRAL_SOURCE', active: 'true' }),
        staleTime: 5 * 60_000,
      }).then((body) => {
        if (!active) return;
        setReferrals(Array.isArray(body.data) ? body.data : []);
      }).catch((error) => { if (active) toast.error(errorMessage(error) || 'Could not load referral sources'); });
      Promise.all(['ANESTHESIA_TYPE', 'DIET', 'BLOOD_TEST_STATUS', 'SURGERY_LOCATION', 'MRI_STATUS'].map((type) => (
        queryClient.fetchQuery({
          queryKey: ['master-data', type],
          queryFn: () => api.get('/master-data', { type, active: 'true' }),
          staleTime: 5 * 60_000,
        }).then((body) => [type, Array.isArray(body.data) ? body.data : []])
      ))).then((entries) => {
        if (!active) return;
        setSurgeryOptions(Object.fromEntries(entries));
      }).catch(() => {});
    }
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('cpms:remarks-changed', onRemarksChanged);
      window.removeEventListener('cpms:data-changed', onRemarksChanged);
      document.removeEventListener('visibilitychange', onRecordVisible);
    };
  }, [id, detailPath, queryClient, toast, userRole]);

  useEffect(() => {
    if (userRole === 'DOCTOR' && tab === 'Medical history') setTab('Overview');
  }, [userRole, tab]);

  const submission = record?.submission;
  const patient = record?.patient;
  const capabilities = record?.capabilities || {};
  const departmentDoctors = useMemo(() => {
    if (!submission) return doctors || [];
    const dept = String(submission.department || '').toUpperCase();
    const deptId = String(submission.departmentId || '');
    const filtered = (doctors || []).filter((doctor) => {
      const sameDept = (doctor.departments || []).some((item) => {
        const code = String(item.code || '').toUpperCase();
        const id = String(item.id || item._id || '');
        return normalizeDepartmentCode(code) === normalizeDepartmentCode(dept) || (deptId && id === deptId);
      });
      return sameDept || doctorIds.includes(String(doctor.id)) || assignedDoctorIds(submission).includes(String(doctor.id));
    });
    // If filtering yields nothing, still show all doctors so staff can assign.
    return filtered.length ? filtered : (doctors || []);
  }, [doctors, submission, doctorIds]);
  const doctorOptions = useMemo(
    () => departmentDoctors.map((doctor) => ({ value: String(doctor.id || doctor._id), label: doctor.fullName || doctor.username || 'Doctor' })),
    [departmentDoctors],
  );
  const procedureOptions = useMemo(
    () => (procedures || [])
      .filter((item) => !submission || item.departmentCode === submission.department || procedureIds.includes(String(item._id || item.id)))
      .map((item) => ({ value: String(item._id || item.id), label: item.name })),
    [procedures, submission, procedureIds],
  );
  const referralOptions = useMemo(
    () => (referrals || []).map((item) => ({ value: String(item.value), label: item.label })),
    [referrals],
  );
  const anesthesiaOptions = useMemo(
    () => (surgeryOptions.ANESTHESIA_TYPE || []).map((item) => ({ value: String(item.value), label: item.label })),
    [surgeryOptions],
  );
  const dietOptions = useMemo(
    () => (surgeryOptions.DIET || []).map((item) => ({ value: String(item.value), label: item.label })),
    [surgeryOptions],
  );
  const bloodTestOptions = useMemo(
    () => (surgeryOptions.BLOOD_TEST_STATUS || []).map((item) => ({ value: String(item.value), label: item.label })),
    [surgeryOptions],
  );
  const locationOptions = useMemo(
    () => (surgeryOptions.SURGERY_LOCATION || []).map((item) => ({ value: String(item.value), label: item.label })),
    [surgeryOptions],
  );
  const mriOptions = useMemo(
    () => (surgeryOptions.MRI_STATUS || []).map((item) => ({ value: String(item.value), label: item.label })),
    [surgeryOptions],
  );
  const linkedVisit = record?.linkedVisit || null;
  const linkedDoctorOptions = useMemo(() => {
    if (!linkedVisit) return [];
    const dept = String(linkedVisit.departmentCode || '').toUpperCase();
    const filtered = (doctors || []).filter((doctor) => (
      (doctor.departments || []).some((item) => normalizeDepartmentCode(item.code) === normalizeDepartmentCode(dept))
      || linkedDoctorIds.includes(String(doctor.id || doctor._id))
      || assignedDoctorIds(linkedVisit).includes(String(doctor.id || doctor._id))
    ));
    return (filtered.length ? filtered : doctors || []).map((doctor) => ({
      value: String(doctor.id || doctor._id),
      label: doctor.fullName || doctor.username || 'Doctor',
    }));
  }, [doctors, linkedVisit, linkedDoctorIds]);

  if (!record) {
    return (
      <div className="space-y-4">
        <PageHeader title="Patient record" text="Visit details, documents, and remarks." />
      </div>
    );
  }
  const isSurgeryVisit = submission.department === 'DENTAL' || submission.department === 'SURGERY' || Boolean(record.surgeryDetails);
  const isSkinVisit = submission.department === 'SKIN' || Boolean(record.skinDetails);
  // Managers/admins can add or update surgery department fields on overview (same staff gate as visit details).
  const canEditSurgeryDetails = Boolean(
    capabilities.canEditSurgeryDetails
    || (capabilities.canEditOperational && isSurgeryVisit),
  );
  const canEditSkinDetails = Boolean(
    capabilities.canEditSkinDetails
    || (capabilities.canEditOperational && isSkinVisit),
  );
  const skinDisplayFields = skinForm.length
    ? skinForm
    : (record.skinDetails?.fields || [])
      .filter((field) => field.key !== 'xyz' && String(field.label || '').trim().toLowerCase() !== 'xyz')
      .map((field) => ({ key: field.key, label: field.label, value: field.value || '' }));
  // Assigned doctors, managers, and admins can view Skin/Dental department form details.
  const canViewDepartmentDetails = Boolean(
    capabilities.canViewDepartmentDetails
    || capabilities.canEditOperational
    || capabilities.canViewClinical
    || capabilities.canEditClinical
    || userRole === 'DOCTOR'
    || userRole === 'ADMIN'
    || userRole === 'CLINIC_MANAGER',
  );
  const canEditClinicalNote = Boolean(capabilities.canEditOperational || capabilities.canEditClinicalRemarks);
  const canViewClinicalNote = Boolean(
    capabilities.canViewOperational
    || canEditClinicalNote
    || userRole === 'DOCTOR'
    || userRole === 'ADMIN',
  );
  const visibleTabs = tabs.filter((item) => {
    if (item === 'Prescriptions') return capabilities.canViewClinical;
    if (item === 'Clinical remarks') return capabilities.canViewClinicalRemarks ?? (userRole === 'DOCTOR' || userRole === 'ADMIN' || userRole === 'CLINIC_MANAGER');
    if (item === 'Medical history') return userRole !== 'DOCTOR';
    return true;
  });

  async function saveBooking(status) {
    const previous = record;
    setRecord((current) => (current ? { ...current, submission: { ...current.submission, bookingStatus: status } } : current));
    toast.success(status === 'BOOKED' ? 'Marked booked' : 'Marked not booked');
    try {
      await api.patch(`/submissions/${id}/booking`, { status, remark });
      load();
    } catch (error) {
      setRecord(previous);
      toast.error(errorMessage(error));
    }
  }

  async function reassignDoctor() {
    const currentIds = assignedDoctorIds(submission);
    if (!doctorIds.length) {
      if (!currentIds.length) {
        toast.error('Select at least one doctor to assign');
        return;
      }
      try {
        await api.patch(`/submissions/${id}/visit`, { doctorIds: [], doctorId: null });
        toast.success('Doctors cleared');
        await load();
      } catch (error) { toast.error(errorMessage(error)); }
      return;
    }
    if (sameDoctorIds(doctorIds, currentIds)) {
      toast.success('These doctors are already assigned');
      return;
    }
    try {
      await api.patch(`/submissions/${id}/doctor`, {
        doctorIds,
        doctorId: doctorIds[0],
        reason: currentIds.length ? 'Reassigned from overview' : 'Assigned from overview',
      });
      toast.success(currentIds.length ? 'Doctors updated' : 'Doctors assigned');
      await load();
    } catch (error) { toast.error(errorMessage(error)); }
  }

  async function saveVisitDetails() {
    try {
      await api.patch(`/submissions/${id}/visit`, {
        doctorIds,
        doctorId: doctorIds[0] || null,
        procedureIds,
        procedureId: procedureIds[0] || null,
        referredBy: referredBy || '',
        referredByOther: referredByOther || '',
        formDate: formDate || '',
      });
      toast.success(!sameDoctorIds(doctorIds, assignedDoctorIds(submission))
        ? 'Visit details saved and doctors updated'
        : 'Visit details saved');
      await load();
    } catch (error) { toast.error(errorMessage(error)); }
  }

  async function saveRemark(nextText = remark) {
    const text = typeof nextText === 'string' ? nextText : remark;
    const previousText = submission.operationalRemark || '';
    updateRecordData((current) => ({ ...current, submission: { ...current.submission, operationalRemark: text.trim() } }));
    try {
      const body = await api.patch(`/submissions/${id}/operational-remark`, { text });
      if (body?.data) {
        updateRecordData((current) => ({ ...current, submission: { ...current.submission, ...body.data } }));
      }
      if (!text.trim()) setRemark('');
      toast.success(text.trim() ? 'Clinic manager remark saved' : 'Clinic manager remark deleted');
    } catch (error) {
      updateRecordData((current) => ({ ...current, submission: { ...current.submission, operationalRemark: previousText } }));
      toast.error(errorMessage(error));
    }
  }

  async function assignLinkedDoctor() {
    if (!linkedVisit?.submissionId) {
      toast.error('No visit found in the other department yet');
      return;
    }
    const currentIds = assignedDoctorIds(linkedVisit);
    if (!linkedDoctorIds.length) {
      if (!currentIds.length) {
        toast.error('Select at least one doctor for the other department');
        return;
      }
      try {
        await api.patch(`/submissions/${linkedVisit.submissionId}/visit`, { doctorIds: [], doctorId: null });
        toast.success('Other department doctors cleared');
        await load();
      } catch (error) { toast.error(errorMessage(error)); }
      return;
    }
    if (sameDoctorIds(linkedDoctorIds, currentIds)) {
      toast.success('These doctors are already assigned');
      return;
    }
    try {
      await api.patch(`/submissions/${linkedVisit.submissionId}/doctor`, {
        doctorIds: linkedDoctorIds,
        doctorId: linkedDoctorIds[0],
        reason: currentIds.length ? 'Cross-department reassignment' : 'Cross-department assignment',
      });
      toast.success(currentIds.length ? 'Other department doctors updated' : 'Other department doctors assigned');
      await load();
    } catch (error) { toast.error(errorMessage(error)); }
  }

  async function saveSurgeryDetails() {
    try {
      const body = await api.patch(`/submissions/${id}/dental-details`, {
        anesthesiaType: surgeryForm.anesthesiaType || '',
        diet: surgeryForm.diet || '',
        bloodTestStatus: surgeryForm.bloodTestStatus || '',
        locationOfSurgery: surgeryForm.locationOfSurgery || '',
        mri: surgeryForm.mri || '',
        surgeryCost: surgeryForm.surgeryCost === '' ? null : Number(surgeryForm.surgeryCost),
        followUpSessions: surgeryForm.followUpSessions === '' ? null : Number(surgeryForm.followUpSessions),
        anyOther: surgeryForm.anyOther || '',
      });
      const surgery = body.data || {};
      setSurgeryForm({
        anesthesiaType: surgery.anesthesiaType || '',
        diet: surgery.diet || '',
        bloodTestStatus: surgery.bloodTestStatus || '',
        locationOfSurgery: surgery.locationOfSurgery || '',
        mri: surgery.mri || '',
        surgeryCost: surgery.surgeryCost == null ? '' : String(surgery.surgeryCost),
        followUpSessions: surgery.followUpSessions == null ? '' : String(surgery.followUpSessions),
        anyOther: surgery.anyOther || '',
      });
      setRecord((current) => (current ? { ...current, surgeryDetails: surgery } : current));
      toast.success('Dental department details saved');
      await load();
    } catch (error) { toast.error(errorMessage(error)); }
  }

  async function saveSkinDetails() {
    try {
      const body = await api.patch(`/submissions/${id}/skin-details`, {
        fields: skinForm.map((field) => ({ key: field.key, value: field.value || '' })),
      });
      const fields = body.data?.fields || skinForm.map((field) => ({
        key: field.key,
        label: field.label,
        value: field.value || '',
      }));
      setSkinForm(fields.map((field) => ({
        key: field.key,
        label: field.label,
        value: field.value || '',
        placeholder: '',
      })));
      setRecord((current) => (current ? {
        ...current,
        skinDetails: { ...(current.skinDetails || {}), fields },
      } : current));
      toast.success('Skin department details saved');
      await load();
    } catch (error) { toast.error(errorMessage(error)); }
  }

  async function savePrescription(event) {
    event.preventDefault();
    const payload = { prescriptionDate: rxDate, medicines: medicines.filter((item) => item.name), note: reason };
    try {
      if (editingRx) await api.post(`/prescriptions/${editingRx}/versions`, payload);
      else await api.post(`/submissions/${id}/prescriptions`, payload);
      toast.success(editingRx ? 'Prescription updated' : 'Prescription saved');
      setEditingRx(null);
      setMedicines([{ name: '', dose: '', frequency: '', duration: '', instructions: '' }]);
      await load();
    } catch (error) { toast.error(errorMessage(error)); }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${submission.patientCode} · ${patient.fullName}`}
        text={`${submission.department} · ${submission.procedure} · ${submission.doctorName}`}
        actions={<>
          <Badge tone={statusTone(submission.bookingStatus)}>{String(submission.bookingStatus || '').replaceAll('_', ' ')}</Badge>
          <Badge tone={statusTone(submission.consultationStatus)}>{prettyStatus(submission.consultationStatus)}</Badge>
        </>}
      />
      <div className="flex gap-2 overflow-x-auto">
        {visibleTabs.map((item) => (
          <button key={item} type="button" onClick={() => setTab(item)} className={`whitespace-nowrap rounded-full px-4 py-2 text-base font-bold ${tab === item ? 'bg-ink-900 text-white' : 'bg-white text-slate-600'}`}>{item}</button>
        ))}
      </div>

      {tab === 'Overview' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Visit', `${prettyStatus(submission.department)} · ${submission.procedure}`, submission.formDate],
              ['Doctor', submission.doctorName, 'Assigned for this visit'],
              ['Booking', prettyStatus(submission.bookingStatus), submission.bookedAt ? `Booked ${formatWhen(submission.bookedAt)}` : 'Not booked yet'],
              ['Consultation', prettyStatus(submission.consultationStatus), submission.consultationStatus === 'COMPLETED'
                ? (submission.consultationCompletedAt ? `Completed ${formatWhen(submission.consultationCompletedAt)}` : 'Completed')
                : 'Pending consultation'],
            ].map(([label, value, hint]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{label}</p>
                <p className="mt-2 text-lg font-bold text-ink-900">{value || '—'}</p>
                <p className="mt-1 text-base font-bold text-slate-600">{hint}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-100 text-brand-700"><CalendarCheck size={20} /></span>
                  <div>
                    <h2 className="text-xl font-bold text-ink-900">Booking</h2>
                    <p className="text-base font-bold text-slate-600">{submission.bookedAt ? `Booked ${formatWhen(submission.bookedAt)}` : 'This visit is not booked yet'}</p>
                  </div>
                </div>
                <Badge tone={statusTone(submission.bookingStatus)}>{prettyStatus(submission.bookingStatus)}</Badge>
              </div>
              <div className="space-y-4 p-5">
                {capabilities.canBook && (
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => saveBooking('BOOKED')} disabled={submission.bookingStatus === 'BOOKED'}><CalendarCheck size={18} /> Mark booked</Button>
                    <Button variant="secondary" onClick={() => saveBooking('NOT_BOOKED')} disabled={submission.bookingStatus === 'NOT_BOOKED'}><CalendarX size={18} /> Mark not booked</Button>
                  </div>
                )}
                {(capabilities.canReassign || capabilities.canChangeDoctor || capabilities.canBook) && (
                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="mb-1 flex items-center gap-2 text-sm font-bold text-ink-900"><Stethoscope size={16} /> Visit details</p>
                    <p className="mb-3 text-sm font-bold text-slate-600">
                      {submission.department === 'SKIN' ? 'Skin' : submission.department === 'DENTAL' ? 'Dental' : submission.department}
                      {' · '}
                      Current doctors: {submission.doctorName || 'Not assigned'}
                    </p>
                    <div className="grid gap-3">
                      <ProcedureMultiSelect
                        label="Doctors"
                        placeholder="Select doctors"
                        options={doctorOptions}
                        values={doctorIds}
                        onChange={setDoctorIds}
                      />
                      {!doctorOptions.length && (
                        <p className="text-xs font-bold text-rose-600">No doctors are available for this department yet.</p>
                      )}
                      <Button
                        onClick={reassignDoctor}
                        disabled={(!doctorIds.length && !assignedDoctorIds(submission).length) || sameDoctorIds(doctorIds, assignedDoctorIds(submission))}
                      >
                        <UserRoundPen size={18} />
                        {!doctorIds.length && assignedDoctorIds(submission).length
                          ? 'Clear doctors'
                          : assignedDoctorIds(submission).length
                            ? 'Update doctors'
                            : 'Assign doctors'}
                      </Button>
                      <ProcedureMultiSelect
                        label={submission.department === 'SKIN' ? 'Treatment' : 'Procedure'}
                        placeholder={submission.department === 'SKIN' ? 'Select treatment' : 'Select procedure'}
                        options={procedureOptions}
                        values={procedureIds}
                        onChange={setProcedureIds}
                      />
                      <SearchableSelect
                        label="Referred by"
                        placeholder="Select referral source"
                        value={referredBy}
                        onChange={(value) => setReferredBy(value ? String(value) : '')}
                        options={referralOptions}
                      />
                      {referrals.find((item) => item.value === referredBy)?.allowOther && (
                        <Field label="Other referral">
                          <TextInput value={referredByOther} onChange={(event) => setReferredByOther(event.target.value)} placeholder="Specify referral source" />
                        </Field>
                      )}
                      <Field label="Form date">
                        <TextInput type="date" max={clinicToday()} value={formDate} onChange={(event) => setFormDate(event.target.value)} />
                      </Field>
                      <Button variant="secondary" onClick={saveVisitDetails}>Save visit details</Button>
                      {linkedVisit && (
                        <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4">
                          <p className="mb-1 text-sm font-bold text-ink-900">Cross-department doctor</p>
                          <p className="mb-3 text-sm font-bold text-slate-600">
                            Same CNIC · {linkedVisit.departmentCode === 'SKIN' ? 'Skin' : 'Dental'} · {linkedVisit.patientCode}
                            {' · '}
                            Current doctors: {linkedVisit.doctorName || 'Not assigned'}
                          </p>
                          {linkedVisit.submissionId ? (
                            <div className="grid gap-3">
                              <ProcedureMultiSelect
                                label={`${linkedVisit.departmentCode === 'SKIN' ? 'Skin' : 'Dental'} doctors`}
                                placeholder="Select doctors"
                                options={linkedDoctorOptions}
                                values={linkedDoctorIds}
                                onChange={setLinkedDoctorIds}
                              />
                              <Button
                                onClick={assignLinkedDoctor}
                                disabled={(!linkedDoctorIds.length && !assignedDoctorIds(linkedVisit).length) || sameDoctorIds(linkedDoctorIds, assignedDoctorIds(linkedVisit))}
                              >
                                <UserRoundPen size={18} />
                                {!linkedDoctorIds.length && assignedDoctorIds(linkedVisit).length
                                  ? 'Clear other department doctors'
                                  : assignedDoctorIds(linkedVisit).length
                                    ? 'Update other department doctors'
                                    : 'Assign other department doctors'}
                              </Button>
                            </div>
                          ) : (
                            <p className="text-sm font-bold text-slate-600">No visit exists yet in the other department.</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                <div className="rounded-2xl bg-slate-50 px-4 py-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Current status</p>
                  <p className="mt-1 text-lg font-bold text-ink-900">{prettyStatus(submission.bookingStatus)}</p>
                  <p className="text-base font-bold text-slate-600">{submission.bookedAt ? formatWhen(submission.bookedAt) : 'Updated in place when you change booking'}</p>
                </div>
              </div>
            </section>
            {canViewClinicalNote && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-100 text-brand-700"><StickyNote size={20} /></span>
                <div>
                  <h2 className="text-xl font-bold text-ink-900">Clinic manager remarks</h2>
                  <p className="text-base font-bold text-slate-600">
                    {canEditClinicalNote
                      ? 'Clinic manager notes for this visit'
                      : 'Notes from the clinic manager for this visit'}
                  </p>
                </div>
              </div>
              <div className="space-y-4 p-5">
                {canEditClinicalNote ? (
                  <div className="space-y-3">
                    <TextArea value={remark} onChange={(event) => setRemark(event.target.value)} placeholder="Add a clinic manager remark" />
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => saveRemark(remark)} disabled={!remark.trim() || remark.trim() === (submission.operationalRemark || '')}>
                        {submission.operationalRemark ? 'Save changes' : 'Save clinic manager remark'}
                      </Button>
                      {submission.operationalRemark && (userRole === 'ADMIN' || userRole === 'CLINIC_MANAGER') && (
                        <Button variant="danger" onClick={() => saveRemark('')}>Delete</Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-ink-900">{submission.operationalRemark || 'No clinic manager remark yet.'}</p>
                )}
                {(capabilities.canUpdateConsultation || capabilities.canEditClinical) && (
                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="mb-1 text-sm font-bold text-ink-900">Consultation</p>
                    <p className="mb-3 text-sm font-bold text-slate-600">
                      Status: {prettyStatus(submission.consultationStatus)}
                      {submission.consultationStatus === 'COMPLETED' && submission.consultationCompletedAt
                        ? ` · ${formatWhen(submission.consultationCompletedAt)}`
                        : ''}
                    </p>
                    <Button onClick={async () => {
                      const next = submission.consultationStatus === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
                      const previousStatus = submission.consultationStatus;
                      const previousCompletedAt = submission.consultationCompletedAt;
                      updateRecordData((current) => ({ ...current, submission: { ...current.submission, consultationStatus: next } }));
                      try {
                        const path = capabilities.canEditClinical
                          ? `/doctor/patients/${id}/consultation`
                          : `/submissions/${id}/consultation`;
                        const body = await api.patch(path, { status: next });
                        if (body?.data) {
                          updateRecordData((current) => ({ ...current, submission: { ...current.submission, ...body.data } }));
                        }
                        toast.success(next === 'COMPLETED' ? 'Consultation marked complete' : 'Consultation reopened as pending');
                        queryClient.invalidateQueries({ queryKey: ['submissions'] });
                        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
                      } catch (error) {
                        updateRecordData((current) => ({
                          ...current,
                          submission: { ...current.submission, consultationStatus: previousStatus, consultationCompletedAt: previousCompletedAt },
                        }));
                        toast.error(errorMessage(error));
                      }
                    }}>
                      {submission.consultationStatus === 'COMPLETED' ? 'Reopen consultation' : 'Mark consultation complete'}
                    </Button>
                  </div>
                )}
              </div>
            </section>
            )}
          </div>

          {canViewDepartmentDetails && isSurgeryVisit && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-100 text-brand-700"><FileText size={20} /></span>
                <div>
                  <h2 className="text-xl font-bold text-ink-900">Department details</h2>
                  <p className="text-base font-bold text-slate-600">
                    {canEditSurgeryDetails
                      ? 'If these were not filled at intake, the clinic manager or admin can add or update them here'
                      : 'Dental form details for this patient — visible to the assigned doctor and clinic staff'}
                  </p>
                </div>
              </div>
              <div className="space-y-4 p-5">
                {canEditSurgeryDetails ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <SearchableSelect
                      label="Anesthesia type"
                      placeholder="Select anesthesia type"
                      value={surgeryForm.anesthesiaType}
                      onChange={(value) => setSurgeryForm((current) => ({ ...current, anesthesiaType: value ? String(value) : '' }))}
                      options={anesthesiaOptions}
                      allowCustom
                    />
                    <SearchableSelect
                      label="Diet"
                      placeholder="Select diet"
                      value={surgeryForm.diet}
                      onChange={(value) => setSurgeryForm((current) => ({ ...current, diet: value ? String(value) : '' }))}
                      options={dietOptions}
                      allowCustom
                    />
                    <SearchableSelect
                      label="Blood test status"
                      placeholder="Select blood test status"
                      value={surgeryForm.bloodTestStatus}
                      onChange={(value) => setSurgeryForm((current) => ({ ...current, bloodTestStatus: value ? String(value) : '' }))}
                      options={bloodTestOptions}
                      allowCustom
                    />
                    <SearchableSelect
                      label="Location of procedure"
                      placeholder="Select location of procedure"
                      value={surgeryForm.locationOfSurgery}
                      onChange={(value) => setSurgeryForm((current) => ({ ...current, locationOfSurgery: value ? String(value) : '' }))}
                      options={locationOptions}
                      allowCustom
                    />
                    <SearchableSelect
                      label="MRI"
                      placeholder="Select MRI status"
                      value={surgeryForm.mri}
                      onChange={(value) => setSurgeryForm((current) => ({ ...current, mri: value ? String(value) : '' }))}
                      options={mriOptions}
                      allowCustom
                    />
                    <div>
                      <Field label="Dental cost">
                        <TextInput
                          type="number"
                          min="0"
                          step="any"
                          value={surgeryForm.surgeryCost}
                          onChange={(event) => setSurgeryForm((current) => ({ ...current, surgeryCost: event.target.value }))}
                          placeholder="Enter any amount (not a payment)"
                        />
                      </Field>
                      <p className="mt-1 text-xs font-bold text-amber-800">Cost is not a payment — you can enter any amount.</p>
                    </div>
                    <Field label="Follow-up sessions">
                      <TextInput
                        type="number"
                        min="0"
                        max="500"
                        step="1"
                        value={surgeryForm.followUpSessions}
                        onChange={(event) => setSurgeryForm((current) => ({ ...current, followUpSessions: event.target.value }))}
                        placeholder="Select follow-up sessions"
                      />
                    </Field>
                    <div className="md:col-span-2">
                      <Field label="Any other">
                        <TextArea
                          value={surgeryForm.anyOther}
                          onChange={(event) => setSurgeryForm((current) => ({ ...current, anyOther: event.target.value }))}
                          placeholder="Any other notes"
                        />
                      </Field>
                    </div>
                    <div className="md:col-span-2">
                      <Button onClick={saveSurgeryDetails}>Save department details</Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {surgeryDetailRows(record.surgeryDetails).map(([label, value]) => (
                      <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
                        <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
                        <p className="mt-1 font-bold text-ink-900">{value || '—'}</p>
                      </div>
                    ))}
                    {record.surgeryDetails?.fields?.map((field) => (
                      <div key={field.key} className="rounded-xl bg-slate-50 px-3 py-2">
                        <p className="text-xs uppercase tracking-wide text-slate-400">{field.label}</p>
                        <p className="mt-1 font-bold text-ink-900">{field.value || '—'}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {canViewDepartmentDetails && isSkinVisit && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-100 text-brand-700"><FileText size={20} /></span>
                <div>
                  <h2 className="text-xl font-bold text-ink-900">Department details</h2>
                  <p className="text-base font-bold text-slate-600">
                    {canEditSkinDetails
                      ? 'If these were not filled at intake, the clinic manager or admin can add or update them here'
                      : 'Skin form details for this patient — visible to the assigned doctor and clinic staff'}
                  </p>
                </div>
              </div>
              <div className="space-y-4 p-5">
                {canEditSkinDetails ? (
                  skinDisplayFields.length ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      {skinDisplayFields.map((field) => (
                        <Field key={field.key} label={field.label}>
                          <TextInput
                            value={field.value || ''}
                            onChange={(event) => setSkinForm((current) => current.map((item) => (
                              item.key === field.key ? { ...item, value: event.target.value } : item
                            )))}
                            placeholder={field.placeholder || `Enter ${String(field.label || '').toLowerCase()}`}
                          />
                        </Field>
                      ))}
                      <div className="md:col-span-2">
                        <Button onClick={saveSkinDetails}>Save department details</Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm font-bold text-slate-600">
                      No skin department fields are configured yet. Add them in Form management → Skin, then fill them here.
                    </p>
                  )
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {skinDisplayFields.length ? (
                      skinDisplayFields.map((field) => (
                        <div key={field.key} className="rounded-xl bg-slate-50 px-3 py-2">
                          <p className="text-xs uppercase tracking-wide text-slate-400">{field.label}</p>
                          <p className="mt-1 font-bold text-ink-900">{field.value || '—'}</p>
                        </div>
                      ))
                    ) : (
                      <p className="md:col-span-2 text-sm font-bold text-slate-600">No additional skin fields have been configured for this visit.</p>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'Patient profile' && (
        <section className="card grid gap-3 p-5 text-sm md:grid-cols-2">
          {[['Patient ID', patient.patientCode], ['Name', patient.fullName], ['Phone', patient.contactNumber], ['CNIC', patient.cnic], ['Date of birth', patient.dateOfBirth], ['Age', patient.age], ['Gender', patient.gender], ['Nationality', patient.nationality], ['Occupation', patient.occupationOther || patient.occupation], ['City', patient.city], ['Address', patient.address], ['Weight', submission.weightKg ? `${submission.weightKg} kg` : ''], ['Height', formatHeight(submission.heightCm)], ['Referred by', submission.referredByOther || submission.referredByLabel], ['Doctor', submission.doctorName], [submission.department === 'SKIN' ? 'Treatment' : 'Procedure', submission.procedure], ['Form date', submission.formDate]].map(([label, value]) => (
            <div key={label}><p className="text-slate-400">{label}</p><p className="font-bold text-slate-800">{value || '—'}</p></div>
          ))}
          {linkedVisit && (
            <div className="md:col-span-2 rounded-xl bg-teal-50 px-4 py-3 text-teal-950">
              <p className="font-bold">Same CNIC · {linkedVisit.departmentCode === 'SKIN' ? 'Skin' : 'Dental'} · {linkedVisit.patientCode}</p>
              <p className="mt-1 text-sm font-bold">Doctor: {linkedVisit.doctorName || 'Not assigned'} · {linkedVisit.procedure || 'No procedure'} · {linkedVisit.formDate || '—'}</p>
            </div>
          )}
          {(record.surgeryDetails || isSurgeryVisit) && (
            <div className="md:col-span-2 grid gap-3 md:grid-cols-2 rounded-xl bg-slate-50 p-4">
              <p className="md:col-span-2 text-sm font-bold text-ink-900">Dental department details</p>
              <p className="md:col-span-2 text-sm text-amber-800">Cost is not a payment — you can enter any amount.</p>
              {surgeryDetailRows(record.surgeryDetails).map(([label, value]) => (
                <div key={label}><p className="text-slate-400">{label}</p><p className="font-bold text-slate-800">{value || '—'}</p></div>
              ))}
              {record.surgeryDetails?.fields?.map((field) => (
                <div key={field.key}><p className="text-slate-400">{field.label}</p><p className="font-bold text-slate-800">{field.value || '—'}</p></div>
              ))}
            </div>
          )}
          {(record.skinDetails || isSkinVisit) && (
            <div className="md:col-span-2 rounded-xl bg-amber-50 p-4 text-amber-900">
              <p className="font-bold text-ink-900">Skin department details</p>
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {skinDisplayFields.length
                  ? skinDisplayFields.map((field) => (
                    <div key={field.key}><p className="text-slate-500">{field.label}</p><p className="font-bold text-slate-800">{field.value || '—'}</p></div>
                  ))
                  : <p className="text-sm font-bold text-slate-600">No additional skin fields have been configured for this visit.</p>}
              </div>
            </div>
          )}
          {canViewClinicalNote && (
            <div className="md:col-span-2 rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-slate-400">Clinic manager remark</p>
              <p className="font-bold text-slate-800">{submission.operationalRemark || '—'}</p>
            </div>
          )}
          <div className="md:col-span-2 text-xs text-slate-500">Policy acknowledged {formatWhen(submission.policyAcknowledgement?.acknowledgedAt)}.</div>
        </section>
      )}

      {tab === 'Medical history' && (
        <div className="space-y-4">
          {capabilities.canBook && (
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => openProtectedFile(`/submissions/${id}/history.pdf`, { downloadName: `${record.history.map((group) => group.patientCode).filter(Boolean).join('-') || submission.patientCode}-medical-history.pdf`, mimeType: 'application/pdf' }).catch((error) => toast.error(errorMessage(error)))}><Download size={18} /> Download medical history</Button>
            </div>
          )}
          {record.history.length > 1 && (
            <p className="rounded-xl bg-teal-50 px-4 py-3 text-sm font-bold text-teal-900">
              Same CNIC found in Skin and Dental — showing both patient IDs in this medical history.
            </p>
          )}
          {record.history.map((group) => (
            <section key={`${group.departmentCode}-${group.patientCode}`} className="card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold">{group.departmentCode === 'SKIN' ? 'Skin form' : 'Dental form'} · {group.patientCode}</h2>
                {group.sameCnic && <Badge tone="teal">Same CNIC</Badge>}
              </div>
              <p className="text-base font-bold text-slate-600">{group.patientName}</p>
              <div className="mt-4 space-y-3">
                {group.submissions.map((item) => {
                  const open = historyId === item.id;
                  const surgery = item.surgeryDetails;
                  const skin = item.skinDetails;
                  return (
                    <article key={item.id} className="rounded-2xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-lg font-bold text-ink-900">{item.procedure}</p>
                          <p className="text-base font-bold text-slate-600">{item.formDate} · {item.doctorName}</p>
                          <div className="mt-2 flex gap-2">
                            <Badge tone={statusTone(item.bookingStatus)}>{item.bookingStatus?.replaceAll('_', ' ')}</Badge>
                            <Badge tone={statusTone(item.consultationStatus)}>{item.consultationStatus}</Badge>
                          </div>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => setHistoryId(open ? null : item.id)}>{open ? 'Hide details' : 'View details'}</Button>
                      </div>
                      {open && (
                        <div className="mt-4 grid gap-3 text-sm md:grid-cols-2">
                          {[['Weight', item.weightKg ? `${item.weightKg} kg` : ''], ['Height', formatHeight(item.heightCm)], ['Age at visit', item.ageAtSubmission], ['Referred by', item.referredByOther || item.referredByLabel], ['Booked', formatWhen(item.bookedAt)], ['Clinic manager remark', item.operationalRemark]].map(([label, value]) => (
                            <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
                              <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
                              <p className="mt-1 font-bold text-ink-900">{value || '—'}</p>
                            </div>
                          ))}
                          {surgery && surgeryDetailRows(surgery).map(([label, value]) => (
                            <div key={label} className="rounded-xl bg-teal-50 px-3 py-2">
                              <p className="text-xs uppercase tracking-wide text-teal-700">{label}</p>
                              <p className="mt-1 font-bold text-ink-900">{value || '—'}</p>
                            </div>
                          ))}
                          {surgery?.fields?.map((field) => (
                            <div key={field.key} className="rounded-xl bg-teal-50 px-3 py-2">
                              <p className="text-xs uppercase tracking-wide text-teal-700">{field.label}</p>
                              <p className="mt-1 font-bold text-ink-900">{field.value || '—'}</p>
                            </div>
                          ))}
                          {skin?.fields?.map((field) => (
                            <div key={field.key} className="rounded-xl bg-teal-50 px-3 py-2">
                              <p className="text-xs uppercase tracking-wide text-teal-700">{field.label}</p>
                              <p className="mt-1 font-bold text-ink-900">{field.value || '—'}</p>
                            </div>
                          ))}
                          {item.prescriptions?.map((rx) => <p key={rx.id} className="md:col-span-2 text-slate-600">Prescription: {rx.versions?.[0]?.medicines?.map((med) => med.name).join(', ') || '—'}</p>)}
                          {item.remarks?.map((note) => <p key={note.id} className="md:col-span-2 text-slate-600">Remark: {note.versions?.[0]?.notes}</p>)}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {tab === 'Documents' && (
        <DocumentPanel
          documents={record.documents}
          canUpload={capabilities.canUpload}
          submissionId={id}
          onChanged={load}
        />
      )}

      {tab === 'Prescriptions' && (
        <section className="space-y-4">
          {capabilities.canEditClinical && (
            <form className="card space-y-3 p-5" onSubmit={savePrescription}>
              <h2 className="font-bold">{editingRx ? 'Update prescription' : 'New prescription'}</h2>
              <Field label="Prescription date"><TextInput type="date" value={rxDate} onChange={(event) => setRxDate(event.target.value)} required /></Field>
              {medicines.map((medicine, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                  {['name', 'dose', 'frequency', 'duration', 'instructions'].map((key) => (
                    <TextInput key={key} placeholder={key} value={medicine[key]} onChange={(event) => setMedicines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: event.target.value } : item))} />
                  ))}
                </div>
              ))}
              <div className="flex gap-2">
                <Button variant="secondary" type="button" onClick={() => setMedicines((current) => [...current, { name: '', dose: '', frequency: '', duration: '', instructions: '' }])}>Add medicine</Button>
                <Button type="submit">Save</Button>
              </div>
            </form>
          )}
          {!capabilities.canEditClinical && !record.prescriptions.length && (
            <p className="card p-5 text-base font-bold text-slate-600">No prescriptions yet. The assigned doctor can add them here.</p>
          )}
          {capabilities.canEditClinical && !record.prescriptions.length && (
            <p className="text-sm font-bold text-slate-500">No prescriptions saved for this visit yet.</p>
          )}
          {record.prescriptions.map((rx) => (
            <article key={rx.id} className="card p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h3 className="font-bold">{rx.doctorName}</h3>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => openProtectedPdf(`/prescriptions/${rx.id}/pdf`)}><FileText size={16} /> PDF</Button>
                  <Button size="sm" variant="secondary" onClick={() => window.print()}><Printer size={16} /> Print</Button>
                  {rx.canEdit && <Button size="sm" onClick={() => { setEditingRx(rx.id); setTab('Prescriptions'); const current = rx.versions[0]; setMedicines(current.medicines); setRxDate(current.prescriptionDate); }}>Update prescription</Button>}
                </div>
              </div>
              {rx.versions.map((version) => (
                <div key={version.id} className={`print-sheet mt-3 rounded-xl p-3 text-sm ${version.versionNumber === rx.currentVersion ? 'bg-teal-50' : 'bg-slate-50'}`}>
                  <p className="font-bold">{version.prescriptionDate} · {version.editedByName}{version.versionNumber === rx.currentVersion ? ' · Current' : ''}</p>
                  <ul className="mt-1 list-disc pl-5">{version.medicines.map((medicine, index) => <li key={index}>{medicine.name} — {medicine.dose}, {medicine.frequency}, {medicine.duration}. {medicine.instructions}</li>)}</ul>
                </div>
              ))}
            </article>
          ))}
        </section>
      )}

      {tab === 'Clinical remarks' && (
        <VoiceDocumentation
          submissionId={id}
          canEdit={Boolean(capabilities.canAddClinicalRemarks || capabilities.canEditClinical)}
          canDelete={Boolean(capabilities.canDeleteClinicalRemarks)}
          recordings={record.voiceRecordings || []}
          remarks={record.remarks || []}
          onChanged={() => {}}
          onLocalChange={updateRecordData}
        />
      )}
    </div>
  );
}
