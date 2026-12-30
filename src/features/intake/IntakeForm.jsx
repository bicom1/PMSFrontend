import { ChevronRight, FolderPlus, ScanLine, Send, UserPlus, UserRound } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api.js';
import { readSessionCache, writeSessionCache } from '../../services/query.js';
import { announceLiveChange } from '../../services/live.js';
import { calculateAge, clinicToday, errorMessage, heightOptions } from '../../utils/format.js';
import { cnicError, formatCnicInput, formatPhoneInput, nameError, phoneError } from '../../utils/identity.js';
import { Button, Field, Modal, PageHeader, TextArea, TextInput, useToast } from '../../components/common/ui.jsx';
import { departmentLabel, isDentalDepartment, normalizeDepartmentCode } from '../../utils/departments.js';
import { defaultFormFields } from './defaultFormFields.js';
import SearchableSelect from '../../components/common/SearchableSelect.jsx';
import ProcedureMultiSelect from '../../components/common/ProcedureMultiSelect.jsx';

function optionsOf(items) {
  return (items || []).map((item) => ({
    value: String(item.value || item._id || item.id),
    label: item.label || item.name || item.fullName,
    allowOther: item.allowOther,
  }));
}

const weights = Array.from({ length: 151 }, (_, index) => {
  const kg = 30 + index;
  return { value: String(kg), label: `${kg} kg` };
});
const heights = heightOptions(36, 96);
const followUpOptions = Array.from({ length: 13 }, (_, index) => ({ value: String(index), label: `${index} session${index === 1 ? '' : 's'}` }));
const genders = [
  { value: 'Male', label: 'Male' },
  { value: 'Female', label: 'Female' },
  { value: 'Other', label: 'Other' },
];

function buildSchema(fields) {
  const shape = {
    policyAcknowledged: z.literal(true, { errorMap: () => ({ message: 'Policy acknowledgement is required' }) }),
    occupationOther: z.string().optional(),
    referredByOther: z.string().optional(),
  };
  const byKey = new Map((fields || []).map((field) => [field.key, field]));
  const optionalString = z.string().optional().or(z.literal(''));

  const active = (key) => byKey.has(key);
  const required = (key) => active(key) && byKey.get(key)?.required;

  shape.fullName = required('fullName')
    ? z.string().trim().superRefine((value, ctx) => {
      const message = nameError(value);
      if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    })
    : optionalString;
  shape.contactNumber = z.string().trim().superRefine((value, ctx) => {
    const message = phoneError(value);
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  });
  shape.cnic = z.string().trim().optional().or(z.literal('')).superRefine((value, ctx) => {
    const message = cnicError(value);
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  });

  shape.dateOfBirth = required('dateOfBirth')
    ? z.string().min(10, 'Date of birth is required').refine((value) => value <= clinicToday(), 'Date of birth cannot be in the future')
    : optionalString;
  shape.gender = required('gender') ? z.string().min(1, 'Select a gender') : optionalString;
  shape.nationality = required('nationality') ? z.string().min(1, 'Nationality is required') : optionalString;
  shape.occupation = required('occupation') ? z.string().min(1, 'Occupation is required') : optionalString;
  shape.city = required('city') ? z.string().min(1, 'City is required') : optionalString;
  shape.address = required('address') ? z.string().trim().min(3, 'Address is required') : optionalString;

  shape.weightKg = required('weightKg')
    ? z.coerce.number({ invalid_type_error: 'Enter weight in kg' }).gt(0).max(400)
    : z.union([z.coerce.number().gt(0).max(400), z.literal(''), z.nan()]).optional();
  shape.heightCm = required('heightCm')
    ? z.coerce.number({ invalid_type_error: 'Select height' }).min(36).max(96)
    : z.union([z.coerce.number().min(36).max(96), z.literal(''), z.nan()]).optional();

  shape.referredBy = required('referredBy') ? z.string().min(1, 'Referral source is required') : optionalString;
  shape.procedureIds = required('procedureId')
    ? z.array(z.string()).min(1, 'Select at least one procedure')
    : z.array(z.string()).optional();
  shape.doctorIds = required('doctorId')
    ? z.array(z.string()).min(1, 'Select at least one doctor')
    : z.array(z.string()).optional();
  shape.formDate = required('formDate')
    ? z.string().min(10, 'Form date is required').refine((value) => value <= clinicToday(), 'Form date cannot be in the future')
    : optionalString;
  shape.anesthesiaType = optionalString;
  shape.diet = optionalString;
  shape.bloodTestStatus = optionalString;
  shape.surgeryCost = optionalString;
  shape.followUpSessions = optionalString;
  shape.locationOfSurgery = optionalString;
  shape.mri = optionalString;
  shape.anyOther = optionalString;
  return z.object(shape);
}

const SECTION_TITLE = {
  identification: 'Identification',
  personal: 'Personal details',
  visit: 'Visit',
  details: 'Department details',
};

function catalogFromLists({ occupations, nationalities, cities, referrals, surgery }) {
  return {
    occupations: occupations || [],
    nationalities: nationalities || [],
    cities: cities || [],
    referrals: referrals || [],
    surgery: surgery || {},
    GENDER: genders,
    WEIGHT: weights,
    HEIGHT: heights,
    FOLLOW_UP: followUpOptions,
    NATIONALITY: nationalities || [],
    OCCUPATION: occupations || [],
    CITY: cities || [],
    REFERRAL_SOURCE: referrals || [],
    ANESTHESIA_TYPE: surgery?.anesthesia || surgery?.ANESTHESIA_TYPE || [],
    DIET: surgery?.diet || surgery?.DIET || [],
    BLOOD_TEST_STATUS: surgery?.blood || surgery?.BLOOD_TEST_STATUS || [],
    SURGERY_LOCATION: surgery?.location || surgery?.SURGERY_LOCATION || [],
    MRI_STATUS: surgery?.mri || surgery?.MRI_STATUS || [],
  };
}

function intakeCacheKey(departmentCode, publicMode) {
  return publicMode ? `public-intake:v4:${departmentCode}` : `staff-intake:v4:${departmentCode}`;
}

function readIntakeSnapshot(departmentCode, publicMode) {
  const cached = readSessionCache(intakeCacheKey(departmentCode, publicMode));
  if (!cached) return null;
  if (publicMode) {
    const catalogData = cached.catalog || {};
    return {
      formFields: cached.formFields || [],
      policy: cached.policy || null,
      doctors: cached.doctors || [],
      procedures: cached.procedures || [],
      catalog: catalogFromLists({
        occupations: catalogData.occupations,
        nationalities: catalogData.nationalities,
        cities: catalogData.cities,
        referrals: catalogData.referrals,
        surgery: catalogData,
      }),
    };
  }
  return {
    formFields: cached.formFields || [],
    policy: cached.policyBody?.data || null,
    doctors: cached.doctorList || [],
    procedures: cached.procedureBody?.data || [],
    catalog: catalogFromLists({
      occupations: cached.occupationBody?.data,
      nationalities: cached.nationalityBody?.data,
      cities: cached.cityBody?.data,
      referrals: cached.referralBody?.data,
      surgery: cached.surgery,
    }),
  };
}

function initialsOf(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'P';
}

function IdentityChoice({ icon: Icon, title, text, onClick, tone = 'brand' }) {
  const tones = {
    brand: 'border-brand-100 bg-brand-50 hover:border-brand-600 hover:bg-brand-50',
    slate: 'border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50',
    amber: 'border-amber-200 bg-amber-50/80 hover:border-amber-400 hover:bg-amber-50',
  };
  const icons = {
    brand: 'bg-brand-600 text-white',
    slate: 'bg-slate-800 text-white',
    amber: 'bg-amber-500 text-white',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${tones[tone]}`}
    >
      <span className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${icons[tone]}`}>
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold text-ink-900">{title}</span>
        <span className="mt-0.5 block text-sm font-semibold text-slate-600">{text}</span>
      </span>
      <ChevronRight size={18} className="mt-2 shrink-0 text-slate-400" />
    </button>
  );
}

function ExistingPatientCard({ patient, departmentCode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
      <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
        {initialsOf(patient?.fullName)}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-base font-bold text-ink-900">{patient?.fullName}</span>
        <span className="mt-0.5 block text-sm font-semibold text-slate-600">
          {patient?.patientCode}
          {departmentCode ? ` · ${departmentLabel(departmentCode)}` : ''}
        </span>
      </span>
    </div>
  );
}

export default function IntakeForm({ departmentCode: rawDepartmentCode, publicMode = false }) {
  const departmentCode = normalizeDepartmentCode(rawDepartmentCode);
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const cachedSnapshot = readIntakeSnapshot(departmentCode, publicMode);
  const [loading, setLoading] = useState(!cachedSnapshot);
  const [formFields, setFormFields] = useState(cachedSnapshot?.formFields?.length ? cachedSnapshot.formFields : defaultFormFields(departmentCode));
  const [catalog, setCatalog] = useState(cachedSnapshot?.catalog || {});
  const [doctors, setDoctors] = useState(cachedSnapshot?.doctors || []);
  const [procedures, setProcedures] = useState(cachedSnapshot?.procedures || []);
  const [policy, setPolicy] = useState(cachedSnapshot?.policy || null);
  const [identity, setIdentity] = useState(null);
  const [mode, setMode] = useState('new');
  const [existingId, setExistingId] = useState('');
  const [ackConflict, setAckConflict] = useState(false);
  const [householdPatientId, setHouseholdPatientId] = useState('');
  const [existingChoice, setExistingChoice] = useState('');
  const applyingMatch = useRef(false);
  const [linkIdentity, setLinkIdentity] = useState(false);
  const [acceptPhone, setAcceptPhone] = useState(false);
  const [customValues, setCustomValues] = useState({});
  const [conflictOpen, setConflictOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedCode, setSubmittedCode] = useState('');
  const [qrOpenId, setQrOpenId] = useState('');
  const staffBase = location.pathname.startsWith('/admin/')
    ? '/admin'
    : location.pathname.startsWith('/reception/')
      ? '/reception'
      : '/manager';
  const scannerPath = `${staffBase}/scanner/${normalizeDepartmentCode(departmentCode) === 'SKIN' ? 'skin' : 'dental'}`;

  useEffect(() => {
    if (!publicMode) return undefined;
    let active = true;
    const storageKey = `qr-open:${departmentCode}`;
    const existingId = sessionStorage.getItem(storageKey) || '';
    api.post('/public/intake/open', { departmentCode, ...(existingId ? { openId: existingId } : {}) })
      .then((payload) => {
        if (!active) return;
        const id = payload.data?.id || '';
        setQrOpenId(id);
        if (id) sessionStorage.setItem(storageKey, id);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [departmentCode, publicMode]);

  async function markQrFilled(submissionId) {
    const openId = qrOpenId || sessionStorage.getItem(`qr-open:${departmentCode}`) || '';
    if (!publicMode || !openId || !submissionId) return;
    try {
      await api.post(`/public/intake/open/${openId}/fill`, { submissionId });
      sessionStorage.removeItem(`qr-open:${departmentCode}`);
    } catch {
      // The visit is already saved. Staff can still see the scan until it is marked filled.
    }
  }

  const activeFields = useMemo(() => (formFields || []).filter((field) => {
    if (field.isActive === false) return false;
    if (field.key === 'xyz' || String(field.label || '').trim().toLowerCase() === 'xyz') return false;
    return true;
  }), [formFields]);
  const schema = useMemo(() => buildSchema(activeFields), [activeFields]);

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      formDate: clinicToday(),
      gender: '',
      policyAcknowledged: false,
      nationality: '',
      occupation: '',
      city: '',
      referredBy: '',
      procedureIds: [],
      doctorIds: [],
      weightKg: '',
      heightCm: '',
      followUpSessions: '',
      dateOfBirth: '',
      address: '',
      fullName: '',
      contactNumber: '',
      cnic: '',
    },
  });
  const { register, handleSubmit, watch, setValue, formState: { errors } } = form;
  const dob = watch('dateOfBirth');
  const occupation = watch('occupation');
  const referredBy = watch('referredBy');
  const watchedName = watch('fullName');
  const watchedPhone = watch('contactNumber');
  const watchedCnic = watch('cnic');
  const age = useMemo(() => calculateAge(dob), [dob]);

  function applyPublicBundle(data) {
    setFormFields(data.formFields || []);
    setPolicy(data.policy);
    setDoctors(data.doctors || []);
    setProcedures(data.procedures || []);
    const catalogData = data.catalog || {};
    setCatalog({
      occupations: catalogData.occupations || [],
      nationalities: catalogData.nationalities || [],
      cities: catalogData.cities || [],
      referrals: catalogData.referrals || [],
      GENDER: genders,
      WEIGHT: weights,
      HEIGHT: heights,
      FOLLOW_UP: followUpOptions,
      NATIONALITY: catalogData.nationalities || [],
      OCCUPATION: catalogData.occupations || [],
      CITY: catalogData.cities || [],
      REFERRAL_SOURCE: catalogData.referrals || [],
      ANESTHESIA_TYPE: catalogData.ANESTHESIA_TYPE || [],
      DIET: catalogData.DIET || [],
      BLOOD_TEST_STATUS: catalogData.BLOOD_TEST_STATUS || [],
      SURGERY_LOCATION: catalogData.SURGERY_LOCATION || [],
      MRI_STATUS: catalogData.MRI_STATUS || [],
    });
    const pakistan = (catalogData.nationalities || []).find((item) => item.value === 'pakistan');
    if (pakistan) setValue('nationality', pakistan.value);
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (publicMode) {
          const cacheKey = intakeCacheKey(departmentCode, true);
          const cachedBundle = readSessionCache(cacheKey);
          if (cachedBundle) {
            applyPublicBundle(cachedBundle);
            if (active) setLoading(false);
          }
          const bundle = await api.get(`/public/intake/${departmentCode}`);
          if (!active) return;
          const data = bundle.data;
          writeSessionCache(cacheKey, data);
          applyPublicBundle(data);
          return;
        }
        const cacheKey = intakeCacheKey(departmentCode, false);
        const cachedBundle = readSessionCache(cacheKey);
        const applyStaffBundle = ({
          formFields: nextFields,
          policyBody,
          occupationBody,
          nationalityBody,
          cityBody,
          referralBody,
          procedureBody,
          doctorList,
          surgery,
        }) => {
          setFormFields(nextFields || []);
          setCatalog({
            occupations: occupationBody.data,
            nationalities: nationalityBody.data,
            cities: cityBody.data,
            referrals: referralBody.data,
            surgery,
            GENDER: genders,
            WEIGHT: weights,
            HEIGHT: heights,
            FOLLOW_UP: followUpOptions,
            NATIONALITY: nationalityBody.data,
            OCCUPATION: occupationBody.data,
            CITY: cityBody.data,
            REFERRAL_SOURCE: referralBody.data,
            ANESTHESIA_TYPE: surgery.anesthesia || [],
            DIET: surgery.diet || [],
            BLOOD_TEST_STATUS: surgery.blood || [],
            SURGERY_LOCATION: surgery.location || [],
            MRI_STATUS: surgery.mri || [],
          });
          setDoctors(doctorList);
          setProcedures(procedureBody.data);
          setPolicy(policyBody.data);
          const pakistan = (nationalityBody.data || []).find((item) => item.value === 'pakistan');
          if (pakistan) setValue('nationality', pakistan.value);
        };
        if (cachedBundle) {
          applyStaffBundle(cachedBundle);
          if (active) setLoading(false);
        }

        const cached = (key, url, params) => queryClient.fetchQuery({
          queryKey: key,
          queryFn: () => api.get(url, params),
          staleTime: 10 * 60_000,
        });
        const dentalTypes = isDentalDepartment(departmentCode)
          ? ['ANESTHESIA_TYPE', 'DIET', 'BLOOD_TEST_STATUS', 'SURGERY_LOCATION', 'MRI_STATUS']
          : [];
        const [departments, policyBody, fieldBody, occupationBody, nationalityBody, cityBody, referralBody, doctorBody, procedureBody, ...surgeryLists] = await Promise.all([
          cached(['departments', 'active'], '/departments', { active: 'true' }),
          cached(['policy', 'current', departmentCode], '/policy/current', { departmentCode }),
          cached(['form-fields', departmentCode, 'active'], '/form-fields', { departmentCode, active: 'true' }),
          cached(['master-data', 'OCCUPATION'], '/master-data', { type: 'OCCUPATION', active: 'true' }),
          cached(['master-data', 'NATIONALITY'], '/master-data', { type: 'NATIONALITY', active: 'true' }),
          cached(['master-data', 'CITY'], '/master-data', { type: 'CITY', active: 'true' }),
          cached(['master-data', 'REFERRAL_SOURCE'], '/master-data', { type: 'REFERRAL_SOURCE', active: 'true' }),
          cached(['directory-doctors', departmentCode], '/directory/doctors', { departmentCode, limit: '100' }),
          cached(['procedures', departmentCode], '/procedures', { departmentCode, active: 'true' }),
          ...dentalTypes.map((type) => cached(['master-data', type], '/master-data', { type, active: 'true' })),
        ]);
        const department = departments.data.find((item) => item.code === departmentCode);
        if (!department) throw new Error('Department was not found');
        const departmentId = String(department._id || department.id);
        if (!active) return;
        const belongsToDepartment = (doctor) => (doctor.departments || []).some((item) => (
          String(item.id || item._id) === departmentId
          || normalizeDepartmentCode(item.code) === normalizeDepartmentCode(departmentCode)
        ));
        let doctorList = (doctorBody.data || []).filter(belongsToDepartment);
        if (!doctorList.length) {
          const allDoctors = await cached(['directory-doctors', 'all'], '/directory/doctors', { limit: '100' });
          doctorList = (allDoctors.data || []).filter(belongsToDepartment);
        }
        const surgery = {};
        if (isDentalDepartment(departmentCode)) {
          ['anesthesia', 'diet', 'blood', 'location', 'mri'].forEach((key, index) => { surgery[key] = surgeryLists[index]?.data || []; });
        }
        const staffBundle = {
          formFields: fieldBody.data || [],
          policyBody,
          occupationBody,
          nationalityBody,
          cityBody,
          referralBody,
          procedureBody,
          doctorList,
          surgery,
        };
        writeSessionCache(cacheKey, staffBundle);
        applyStaffBundle(staffBundle);
      } catch (error) {
        toast.error(errorMessage(error));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [departmentCode, publicMode, queryClient, setValue, toast]);

  useEffect(() => {
    if (loading) return;
    setValue('formDate', form.getValues('formDate') || clinicToday());
  }, [loading, form, setValue]);

  function fillKnownDetails(record) {
    ['dateOfBirth', 'gender', 'nationality', 'occupation', 'occupationOther', 'city', 'address'].forEach((key) => {
      if (!form.getValues(key) && record?.[key]) setValue(key, record[key], { shouldValidate: true });
    });
  }

  async function checkIdentity() {
    const values = form.getValues();
    if (nameError(values.fullName) || phoneError(values.contactNumber) || cnicError(values.cnic)) return;
    try {
      const body = await api.post(publicMode ? '/public/intake/identify' : '/patients/identify', {
        departmentCode,
        fullName: values.fullName,
        contactNumber: values.contactNumber,
        cnic: values.cnic,
      });
      setIdentity(body.data);
      if (body.data.exactMatch) {
        setAcceptPhone(body.data.status !== 'EXACT_PHONE_CHANGE');
        if (existingChoice === 'attach') {
          applyMatch(body.data.exactMatch);
          setMode('attach');
          setExistingId(body.data.exactMatch.id);
        } else if (existingChoice === 'new') {
          setMode('new');
          setExistingId('');
        } else {
          setMode('new');
          setExistingId('');
          setConflictOpen(true);
        }
      } else if (body.data.status === 'CNIC_NAME_CONFLICT' && body.data.cnicConflict?.id) {
        // Same CNIC = same patient even if the name differs — attach without blocking submit.
        setMode('attach');
        setExistingId(body.data.cnicConflict.id);
        applyMatch({ ...body.data.cnicConflict, fullName: values.fullName });
      } else if (body.data.status === 'PHONE_CONFLICT') {
        setMode('new');
        setExistingId('');
        if (!ackConflict && !householdPatientId) setConflictOpen(true);
      } else {
        setMode('new');
        setExistingId('');
      }
      if (body.data.crossDepartmentCandidate) {
        // Same CNIC in Skin/Surgery = same person; link even when the name is different.
        setLinkIdentity(true);
        fillKnownDetails(body.data.crossDepartmentCandidate);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  useEffect(() => {
    if (applyingMatch.current) {
      applyingMatch.current = false;
      return;
    }
    setAckConflict(false);
    setHouseholdPatientId('');
    setExistingChoice('');
    setMode('new');
    setExistingId('');
  }, [watchedName, watchedPhone, watchedCnic]);

  useEffect(() => {
    if (loading) return;
    if (nameError(watchedName) || phoneError(watchedPhone) || (watchedCnic && cnicError(watchedCnic))) return undefined;
    const timer = setTimeout(() => { checkIdentity(); }, 350);
    return () => clearTimeout(timer);
  }, [watchedName, watchedPhone, watchedCnic, loading, departmentCode]);

  function applyMatch(match) {
    applyingMatch.current = true;
    ['fullName', 'contactNumber', 'cnic', 'dateOfBirth', 'gender', 'nationality', 'occupation', 'occupationOther', 'city', 'address'].forEach((key) => {
      if (match[key]) setValue(key, match[key]);
    });
    setTimeout(() => { applyingMatch.current = false; }, 0);
  }

  function fieldOptions(field) {
    if (field.fieldType === 'doctor') return optionsOf(doctors);
    if (field.fieldType === 'procedure') return optionsOf(procedures);
    if (field.optionsSource && catalog[field.optionsSource]) return optionsOf(catalog[field.optionsSource]);
    if (field.metadata?.options?.length) return field.metadata.options.map((item) => ({ value: String(item), label: String(item) }));
    return [];
  }

  async function onSubmit(values) {
    if (identity?.exactMatch && !existingChoice) {
      setConflictOpen(true);
      return;
    }
    if (identity?.status === 'PHONE_CONFLICT' && !ackConflict && !householdPatientId) {
      setConflictOpen(true);
      return;
    }
    const occupationItem = catalog.occupations?.find((item) => item.value === values.occupation);
    if (occupationItem?.allowOther && !values.occupationOther?.trim()) {
      toast.error('Specify the other occupation.');
      return;
    }
    const referralItem = catalog.referrals?.find((item) => item.value === values.referredBy);
    if (referralItem?.allowOther && !values.referredByOther?.trim()) {
      toast.error('Specify the other referral source.');
      return;
    }
    const customFields = activeFields.filter((field) => !field.isSystem);
    const attachExisting = existingChoice !== 'new' && (
      mode === 'attach'
      || existingChoice === 'attach'
      || identity?.status === 'CNIC_NAME_CONFLICT'
    );
    const matchedId = attachExisting
      ? (existingId || identity?.exactMatch?.id || identity?.cnicConflict?.id || '')
      : '';
    const payload = {
      departmentCode,
      mode: matchedId ? 'attach' : 'new',
      existingPatientId: matchedId || undefined,
      acknowledgePhoneConflict: ackConflict || Boolean(householdPatientId),
      acknowledgeExistingMatch: existingChoice === 'new',
      householdPatientId: householdPatientId || undefined,
      confirmIdentityLink: linkIdentity || Boolean(identity?.crossDepartmentCandidate),
      acceptPhoneUpdate: acceptPhone || identity?.status === 'EXACT_PHONE_CHANGE' || Boolean(identity?.exactMatch) || Boolean(identity?.cnicConflict),
      policyVersionId: policy.versionId,
      policyAcknowledged: true,
      patient: {
        fullName: values.fullName,
        contactNumber: values.contactNumber,
        cnic: values.cnic,
        dateOfBirth: values.dateOfBirth || '',
        gender: values.gender || '',
        nationality: values.nationality || '',
        occupation: values.occupation || '',
        occupationOther: values.occupationOther || '',
        city: values.city || '',
        address: values.address || '',
      },
      visit: {
        weightKg: values.weightKg === '' || values.weightKg == null || Number.isNaN(Number(values.weightKg)) ? null : Number(values.weightKg),
        heightCm: values.heightCm === '' || values.heightCm == null || Number.isNaN(Number(values.heightCm)) ? null : Number(values.heightCm),
        referredBy: values.referredBy || '',
        referredByOther: values.referredByOther || '',
        procedureIds: values.procedureIds || [],
        procedureId: values.procedureIds?.[0] || undefined,
        doctorIds: values.doctorIds || [],
        doctorId: values.doctorIds?.[0] || undefined,
        formDate: values.formDate || clinicToday(),
      },
    };
    const customPayload = customFields.map((field) => ({ key: field.key, value: customValues[field.key] || '' }));
    if (departmentCode === 'SKIN') {
      payload.skinDetails = { fields: customPayload };
    } else {
      payload.surgeryDetails = {
        anesthesiaType: values.anesthesiaType || '',
        diet: values.diet || '',
        bloodTestStatus: values.bloodTestStatus || '',
        locationOfSurgery: values.locationOfSurgery || '',
        mri: values.mri || '',
        anyOther: values.anyOther || '',
        surgeryCost: values.surgeryCost === '' || values.surgeryCost == null ? null : Number(values.surgeryCost),
        followUpSessions: values.followUpSessions === '' || values.followUpSessions == null ? null : Number(values.followUpSessions),
        fields: customPayload,
      };
    }
    setSubmitting(true);
    try {
      const body = await api.post(publicMode ? '/public/intake' : '/submissions', payload);
      toast.success(`Form submitted. ${body.data.patient.patientCode}`);
      markQrFilled(body.data.submission?.id);
      if (!publicMode) announceLiveChange();
      if (publicMode) {
        setSubmittedCode(body.data.patient.patientCode);
        return;
      }
      const chooser = location.pathname.startsWith('/admin/')
        ? '/admin/patients/new'
        : location.pathname.startsWith('/reception/')
          ? '/reception/patients/new'
          : '/manager/patients/new';
      navigate(chooser, { replace: true });
      return;
    } catch (error) {
      const details = error.response?.data?.errors;
      if ((details?.code === 'EXACT_MATCH' || details?.code === 'EXISTING_PATIENT') && details.exactMatch?.id) {
        setIdentity(details);
        setMode('new');
        setExistingId('');
        setExistingChoice('');
        setConflictOpen(true);
        toast.error(errorMessage(error));
      } else if (details?.code === 'CNIC_NAME_CONFLICT') {
        setIdentity(details);
        if (details.cnicConflict?.id) {
          setMode('attach');
          setExistingId(details.cnicConflict.id);
        }
        setConflictOpen(true);
      } else if (details?.code === 'PHONE_CONFLICT') {
        setIdentity(details);
        setConflictOpen(true);
      } else if (details?.code === 'PHONE_UPDATE_REQUIRED' && details.exactMatch?.id) {
        applyMatch(details.exactMatch);
        setMode('attach');
        setExistingId(details.exactMatch.id);
        setAcceptPhone(true);
        setConflictOpen(true);
        toast.error('Confirm the contact number update, then submit again.');
      } else if (details?.code === 'POLICY_CHANGED') {
        setPolicy(details.policy);
        toast.error(errorMessage(error));
      } else {
        toast.error(errorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function renderField(field) {
    if (field.key === 'contactNumber') {
      return (
        <Field key={field.key} label={field.label} error={errors.contactNumber?.message}>
          <TextInput inputMode="tel" autoComplete="tel" placeholder={field.placeholder || '0300 1234567'} value={watchedPhone || ''} onChange={(event) => setValue('contactNumber', formatPhoneInput(event.target.value), { shouldValidate: true })} />
        </Field>
      );
    }
    if (field.key === 'fullName') {
      return (
        <Field key={field.key} label={field.label} error={errors.fullName?.message}>
          <TextInput autoComplete="name" placeholder={field.placeholder || 'Full name'} value={watchedName || ''} onChange={(event) => setValue('fullName', event.target.value, { shouldValidate: true })} />
        </Field>
      );
    }
    if (field.key === 'cnic') {
      return (
        <Field key={field.key} label="CNIC / Passport (optional)" error={errors.cnic?.message}>
          <TextInput autoComplete="off" placeholder={field.placeholder || 'Optional'} value={watchedCnic || ''} onChange={(event) => setValue('cnic', formatCnicInput(event.target.value), { shouldValidate: true })} />
        </Field>
      );
    }
    if (field.fieldType === 'age') {
      return <Field key={field.key} label={field.label}><TextInput value={age} readOnly /></Field>;
    }
    if (!field.isSystem) {
      const inputType = field.fieldType || 'text';
      if (inputType === 'select') {
        return (
          <SearchableSelect
            key={field.key}
            label={field.label}
            allowCustom={Boolean(field.allowCustom)}
            options={fieldOptions(field)}
            value={customValues[field.key] || ''}
            onChange={(value) => setCustomValues((current) => ({ ...current, [field.key]: value }))}
            placeholder={field.placeholder || field.label}
          />
        );
      }
      if (inputType === 'textarea') {
        return (
          <Field key={field.key} label={field.label}>
            <TextArea value={customValues[field.key] || ''} onChange={(event) => setCustomValues((current) => ({ ...current, [field.key]: event.target.value }))} />
          </Field>
        );
      }
      return (
        <Field key={field.key} label={field.label}>
          <TextInput
            type={inputType === 'number' || inputType === 'date' || inputType === 'tel' ? inputType : 'text'}
            value={customValues[field.key] || ''}
            onChange={(event) => setCustomValues((current) => ({ ...current, [field.key]: event.target.value }))}
            placeholder={field.placeholder || field.label}
          />
        </Field>
      );
    }
    if (field.fieldType === 'doctor' || field.key === 'doctorId') {
      return (
        <ProcedureMultiSelect
          key={field.key}
          label={field.label || 'Doctors'}
          placeholder={field.placeholder || 'Select doctors'}
          options={optionsOf(doctors)}
          values={watch('doctorIds') || []}
          onChange={(next) => setValue('doctorIds', next, { shouldValidate: true })}
          error={errors.doctorIds?.message}
        />
      );
    }
    if (field.fieldType === 'procedure' || field.key === 'procedureId') {
      return (
        <ProcedureMultiSelect
          key={field.key}
          label={field.label || 'Procedure'}
          placeholder={field.placeholder || 'Select procedure'}
          options={fieldOptions(field)}
          values={watch('procedureIds') || []}
          onChange={(next) => setValue('procedureIds', next, { shouldValidate: true })}
          error={errors.procedureIds?.message}
        />
      );
    }
    if (field.fieldType === 'select' || field.fieldType === 'doctor') {
      return (
        <div key={field.key} className="space-y-1">
          <SearchableSelect
            label={field.label}
            allowCustom={Boolean(field.allowCustom)}
            customKind={field.optionsSource === 'WEIGHT' || field.optionsSource === 'HEIGHT' || field.optionsSource === 'FOLLOW_UP' ? 'number' : 'text'}
            customExclusiveMin={field.optionsSource === 'WEIGHT' ? 0 : undefined}
            customMin={field.optionsSource === 'HEIGHT' ? 36 : undefined}
            customMax={field.optionsSource === 'WEIGHT' ? 400 : field.optionsSource === 'HEIGHT' ? 96 : field.optionsSource === 'FOLLOW_UP' ? 500 : undefined}
            customInteger={field.optionsSource === 'HEIGHT' || field.optionsSource === 'FOLLOW_UP'}
            unit={field.optionsSource === 'HEIGHT' ? '' : (field.unit || '')}
            options={fieldOptions(field)}
            value={watch(field.key) ? String(watch(field.key)) : ''}
            onChange={(value) => setValue(field.key, value, { shouldValidate: true })}
            error={errors[field.key]?.message}
            placeholder={field.placeholder || (
              field.fieldType === 'doctor' ? 'Select doctor'
                : field.fieldType === 'procedure' ? 'Select procedure'
                  : field.key === 'referredBy' ? 'Select referral source'
                    : field.key === 'anesthesiaType' ? 'Select anesthesia type'
                      : field.key === 'diet' ? 'Select diet'
                        : field.key === 'bloodTestStatus' ? 'Select blood test status'
                          : field.key === 'locationOfSurgery' ? 'Select location of procedure'
                            : field.key === 'mri' ? 'Select MRI status'
                              : field.key === 'followUpSessions' ? 'Select follow-up sessions'
                                : `Select ${String(field.label || '').toLowerCase()}`
            )}
          />
          {field.key === 'occupation' && catalog.occupations?.find((item) => item.value === occupation)?.allowOther && (
            <Field label="Other occupation"><TextInput {...register('occupationOther')} /></Field>
          )}
          {field.key === 'referredBy' && catalog.referrals?.find((item) => item.value === referredBy)?.allowOther && (
            <Field label="Other referral"><TextInput {...register('referredByOther')} /></Field>
          )}
        </div>
      );
    }
    if (field.fieldType === 'textarea') {
      return <Field key={field.key} label={field.label} error={errors[field.key]?.message}><TextArea {...register(field.key)} /></Field>;
    }
    if (field.key === 'surgeryCost') {
      return (
        <div key={field.key}>
          <Field label={field.label} error={errors[field.key]?.message}>
            <TextInput
              type="number"
              min="0"
              step="any"
              {...register(field.key)}
              placeholder={field.placeholder || 'Enter any amount (not a payment)'}
            />
          </Field>
          <p className="mt-1 text-xs font-bold text-amber-800">Cost is not a payment — you can enter any amount.</p>
        </div>
      );
    }
    return (
      <Field key={field.key} label={field.label} error={errors[field.key]?.message}>
        <TextInput
          type={field.fieldType === 'number' || field.fieldType === 'date' || field.fieldType === 'tel' ? field.fieldType : 'text'}
          max={field.fieldType === 'date' ? clinicToday() : undefined}
          {...register(field.key)}
          placeholder={field.placeholder || ''}
        />
      </Field>
    );
  }

  const sections = ['identification', 'personal', 'visit', 'details']
    .filter((section) => activeFields.some((field) => field.section === section));

  if (publicMode && submittedCode) {
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <PageHeader title="Registration complete" text={`${departmentLabel(departmentCode)} patient form submitted.`} />
        <div className="card space-y-4 p-6 text-center">
          <p className="text-base font-bold text-slate-600">Patient ID</p>
          <p className="text-3xl font-bold text-ink-900">{submittedCode}</p>
          <p className="text-sm font-bold text-slate-600">Please keep this ID for the clinic desk.</p>
          <Button className="w-full" onClick={() => { setSubmittedCode(''); form.reset(); setIdentity(null); setMode('new'); setExistingId(''); setAckConflict(false); setHouseholdPatientId(''); setExistingChoice(''); setCustomValues({}); }}>Register another patient</Button>
        </div>
      </div>
    );
  }

  if (!activeFields.length) {
    if (loading) {
      return (
        <div className={`space-y-5 ${publicMode ? 'mx-auto max-w-4xl' : ''}`}>
          <PageHeader
            title={`${departmentLabel(departmentCode)} department form`}
            text={publicMode
              ? `This QR opened only the ${departmentLabel(departmentCode)} form. Fill your details and submit.`
              : 'Register a visit. The same name, CNIC, and mobile number stay one person, including a visit in the other department.'}
          />
        </div>
      );
    }
    return (
      <div className="card space-y-3 p-5">
        <p className="text-base font-bold text-slate-700">The form could not be loaded. Check your connection and try again.</p>
        <Button type="button" onClick={() => window.location.reload()}>Reload form</Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={`w-full min-w-0 space-y-5 ${publicMode ? 'mx-auto max-w-4xl' : ''}`}>
      <PageHeader
        title={`${departmentLabel(departmentCode)} department form`}
        text={publicMode
          ? `This QR opened only the ${departmentLabel(departmentCode)} form. Fill your details and submit.`
          : 'Register a visit. The same name, CNIC, and mobile number stay one person, including a visit in the other department.'}
        actions={publicMode ? null : (
          <Link
            to={scannerPath}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-4 font-bold text-ink-900"
          >
            <ScanLine size={18} /> Scan code
          </Link>
        )}
      />

      {sections.map((section) => (
        <section key={section} className={`card min-w-0 gap-4 p-4 sm:p-5 ${section === 'identification' || section === 'details' ? 'space-y-4' : 'grid grid-cols-1 sm:grid-cols-2'}`}>
          <h2 className={`text-xl font-bold text-ink-900 ${section === 'identification' || section === 'details' ? '' : 'sm:col-span-2'}`}>{SECTION_TITLE[section]}</h2>
          <div className={section === 'identification' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : section === 'details' ? 'grid gap-4 md:grid-cols-2' : 'contents'}>
            {activeFields.filter((field) => field.section === section).map((field) => renderField(field))}
          </div>
          {section === 'identification' && (
            <>
              <Button variant="secondary" className="w-full sm:w-auto" onClick={checkIdentity}>Check records</Button>
              {identity?.status === 'NEW' && !identity.crossDepartmentCandidate && (
                <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">No existing record in this department. Submitting will create a new patient ID.</div>
              )}
              {identity?.exactMatch && (
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
                  <p className="font-bold">Patient already exists: {identity.exactMatch.patientCode}</p>
                  {existingChoice === 'attach' ? (
                    <p className="mt-1">This form will be added to the existing patient record.</p>
                  ) : existingChoice === 'new' ? (
                    <p className="mt-1">This person will be registered as a new patient.</p>
                  ) : (
                    <p className="mt-1">Choose whether to add this form to the existing patient or register as a new patient.</p>
                  )}
                  <button type="button" className="mt-2 font-bold text-brand-700" onClick={() => setConflictOpen(true)}>
                    {existingChoice ? 'Change choice' : 'Choose how to register'}
                  </button>
                  {existingChoice === 'attach' && identity.status === 'EXACT_PHONE_CHANGE' && (
                    <label className="mt-2 flex items-center gap-2">
                      <input type="checkbox" checked={acceptPhone} onChange={(event) => setAcceptPhone(event.target.checked)} />
                      Update the saved contact number
                    </label>
                  )}
                </div>
              )}
              {identity?.status === 'PHONE_CONFLICT' && (
                <div className="rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                  {(identity.phoneConflicts || []).map((item) => (
                    <p key={item.id} className="font-bold">{item.fullName} is registered on this number ({item.patientCode}).</p>
                  ))}
                  {householdPatientId ? (
                    <p className="mt-1">
                      This person will be added to that record
                      {(identity.phoneConflicts || []).find((item) => item.id === householdPatientId)?.nextFamilyCode
                        ? ` as ${(identity.phoneConflicts || []).find((item) => item.id === householdPatientId).nextFamilyCode}.`
                        : '.'}
                    </p>
                  ) : ackConflict ? (
                    <p className="mt-1">This person will be registered separately with a new patient ID.</p>
                  ) : (
                    <p className="mt-1">Add this person to that record, or register them separately.</p>
                  )}
                  <button type="button" className="mt-2 font-bold text-brand-700" onClick={() => setConflictOpen(true)}>
                    {householdPatientId || ackConflict ? 'Change choice' : 'Choose how to register'}
                  </button>
                </div>
              )}
              {identity?.crossDepartmentCandidate && (
                <label className="flex items-start gap-2 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-950">
                  <input type="checkbox" className="mt-1" checked={linkIdentity} onChange={(event) => setLinkIdentity(event.target.checked)} />
                  <span>
                    Same person as {identity.crossDepartmentCandidate.departmentCode} patient {identity.crossDepartmentCandidate.patientCode}
                    {identity.crossDepartmentCandidate.fullName ? ` (${identity.crossDepartmentCandidate.fullName})` : ''}.
                    Both department IDs stay linked in medical history.
                  </span>
                </label>
              )}
            </>
          )}
        </section>
      ))}

      <section className="card space-y-3 p-5">
        <h2 className="text-xl font-bold text-ink-900">{policy?.title}</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          {policy?.items?.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" {...register('policyAcknowledged')} />
          <span>The patient has acknowledged this policy.</span>
        </label>
        {errors.policyAcknowledged && <p className="text-xs text-rose-600">{errors.policyAcknowledged.message}</p>}
      </section>

      <div className="flex sm:justify-end">
        <Button type="submit" className="w-full sm:w-auto" disabled={submitting || !policy}>
          <Send size={18} />Submit form
        </Button>
      </div>

      <Modal
        open={conflictOpen}
        wide
        title={identity?.exactMatch ? 'Patient already registered' : identity?.status === 'PHONE_CONFLICT' ? 'This number is already registered' : 'Verify this identity'}
        onClose={() => setConflictOpen(false)}
      >
        {identity?.exactMatch && (
          <div className="space-y-4">
            <ExistingPatientCard patient={identity.exactMatch} departmentCode={departmentCode} />
            <p className="text-sm font-semibold text-slate-600">This name and phone already belong to a patient in this department. Choose how to continue.</p>
            <div className="space-y-3">
              <IdentityChoice
                icon={FolderPlus}
                title="Add to existing patient"
                text={`Keep ${identity.exactMatch.patientCode} and attach this form to that record.`}
                onClick={() => {
                  applyMatch(identity.exactMatch);
                  setMode('attach');
                  setExistingId(identity.exactMatch.id);
                  setExistingChoice('attach');
                  setConflictOpen(false);
                }}
              />
              <IdentityChoice
                icon={UserPlus}
                tone="slate"
                title="Register as new patient"
                text="Create a new patient ID for this form."
                onClick={() => {
                  setMode('new');
                  setExistingId('');
                  setExistingChoice('new');
                  setConflictOpen(false);
                }}
              />
            </div>
            <Button variant="secondary" className="w-full" onClick={() => setConflictOpen(false)}>Cancel</Button>
          </div>
        )}
        {identity?.status === 'PHONE_CONFLICT' && (
          <div className="space-y-4">
            <p className="text-sm font-semibold text-slate-600">A different patient is already registered on this phone number. Choose how to continue.</p>
            {(identity.phoneConflicts || []).map((item) => (
              <div key={item.id} className="space-y-3">
                <ExistingPatientCard patient={item} departmentCode={departmentCode} />
                <IdentityChoice
                  icon={UserRound}
                  title={`This is ${item.fullName}`}
                  text={`Attach this form to ${item.patientCode}.`}
                  onClick={() => {
                    applyMatch(item);
                    setMode('attach');
                    setExistingId(item.id);
                    setHouseholdPatientId('');
                    setAckConflict(false);
                    setConflictOpen(false);
                  }}
                />
                <IdentityChoice
                  icon={FolderPlus}
                  tone="amber"
                  title="Add to this record"
                  text={item.nextFamilyCode ? `Create a related patient ID ${item.nextFamilyCode}.` : 'Create a related patient ID on this record.'}
                  onClick={() => {
                    setMode('new');
                    setExistingId('');
                    setHouseholdPatientId(item.id);
                    setAckConflict(true);
                    setConflictOpen(false);
                  }}
                />
              </div>
            ))}
            <IdentityChoice
              icon={UserPlus}
              tone="slate"
              title="Register separately"
              text="Create a new independent patient ID."
              onClick={() => {
                setMode('new');
                setExistingId('');
                setHouseholdPatientId('');
                setAckConflict(true);
                setConflictOpen(false);
              }}
            />
            <Button variant="secondary" className="w-full" onClick={() => setConflictOpen(false)}>Cancel</Button>
          </div>
        )}
        {identity?.status === 'CNIC_NAME_CONFLICT' && (
          <div className="space-y-3 text-sm">
            <p>This CNIC already belongs to an existing patient. The visit will be attached to that record — the name does not need to match.</p>
            <div className="flex justify-end gap-2">
              <Button onClick={() => { setMode('attach'); if (identity?.cnicConflict?.id) setExistingId(identity.cnicConflict.id); setConflictOpen(false); }}>Continue</Button>
            </div>
          </div>
        )}
        {identity?.status === 'PHONE_UPDATE_REQUIRED' && (
          <div className="space-y-3 text-sm">
            <p>The contact number differs from the saved patient record. Confirm the update to continue.</p>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={acceptPhone} onChange={(event) => setAcceptPhone(event.target.checked)} />
              Update the saved contact number
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConflictOpen(false)}>Close</Button>
              <Button disabled={!acceptPhone} onClick={() => setConflictOpen(false)}>Continue</Button>
            </div>
          </div>
        )}
      </Modal>
    </form>
  );
}
