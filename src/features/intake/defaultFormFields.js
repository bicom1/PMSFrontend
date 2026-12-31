function field(departmentCode, partial) {
  return {
    departmentCode,
    required: false,
    isActive: true,
    allowCustom: false,
    placeholder: '',
    optionsSource: '',
    ...partial,
  };
}

const shared = (departmentCode) => [
  field(departmentCode, { key: 'contactNumber', label: 'Contact number', section: 'identification', fieldType: 'tel', required: true, placeholder: '0300 1234567', sortOrder: 10 }),
  field(departmentCode, { key: 'fullName', label: departmentCode === 'SKIN' ? 'Pateint Name' : 'Patient name', section: 'identification', fieldType: 'text', required: true, placeholder: 'Full name', sortOrder: 20 }),
  field(departmentCode, { key: 'cnic', label: 'CNIC / Passport (optional)', section: 'identification', fieldType: 'text', required: false, placeholder: '12345-1234567-1', sortOrder: 30 }),
  field(departmentCode, { key: 'dateOfBirth', label: 'Date of birth', section: 'personal', fieldType: 'date', required: true, sortOrder: 10 }),
  field(departmentCode, { key: 'age', label: 'Age', section: 'personal', fieldType: 'age', sortOrder: 20 }),
  field(departmentCode, { key: 'gender', label: 'Gender', section: 'personal', fieldType: 'select', optionsSource: 'GENDER', required: true, sortOrder: 30 }),
  field(departmentCode, { key: 'nationality', label: 'Nationality', section: 'personal', fieldType: 'select', optionsSource: 'NATIONALITY', required: true, allowCustom: true, sortOrder: 40 }),
  field(departmentCode, { key: 'occupation', label: 'Occupation', section: 'personal', fieldType: 'select', optionsSource: 'OCCUPATION', required: true, allowCustom: true, sortOrder: 50 }),
  field(departmentCode, { key: 'weightKg', label: 'Weight (kg)', section: 'personal', fieldType: 'select', optionsSource: 'WEIGHT', required: true, allowCustom: true, sortOrder: 60 }),
  field(departmentCode, { key: 'heightCm', label: 'Height', section: 'personal', fieldType: 'select', optionsSource: 'HEIGHT', required: true, allowCustom: true, sortOrder: 70, placeholder: 'Select height' }),
  field(departmentCode, { key: 'city', label: 'City', section: 'personal', fieldType: 'select', optionsSource: 'CITY', required: true, allowCustom: true, sortOrder: 80 }),
  field(departmentCode, { key: 'address', label: 'Address', section: 'personal', fieldType: 'text', required: true, sortOrder: 90 }),
  field(departmentCode, {
    key: 'procedureId',
    label: departmentCode === 'SKIN' ? 'Treatment' : 'Procedure',
    section: 'visit',
    fieldType: 'procedure',
    sortOrder: 20,
    placeholder: departmentCode === 'SKIN' ? 'Select treatment' : 'Select procedure',
  }),
  field(departmentCode, { key: 'referredBy', label: 'Referred by', section: 'visit', fieldType: 'select', optionsSource: 'REFERRAL_SOURCE', allowCustom: true, sortOrder: 30, placeholder: 'Select referral source' }),
  field(departmentCode, { key: 'formDate', label: 'Form date', section: 'visit', fieldType: 'date', sortOrder: 40, placeholder: 'Visit date' }),
];

export const RETIRED_DENTAL_DETAIL_KEYS = [
  'anesthesiaType',
  'diet',
  'bloodTestStatus',
  'locationOfSurgery',
  'mri',
  'surgeryCost',
  'followUpSessions',
  'anyOther',
];

const RETIRED_DENTAL_DETAIL_KEY_SET = new Set(RETIRED_DENTAL_DETAIL_KEYS);

export function isRetiredDentalDetailField(field) {
  return RETIRED_DENTAL_DETAIL_KEY_SET.has(field?.key);
}

export function defaultFormFields(departmentCode) {
  const code = String(departmentCode || '').toUpperCase() === 'SKIN' ? 'SKIN' : 'DENTAL';
  return shared(code);
}
