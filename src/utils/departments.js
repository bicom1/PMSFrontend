export function normalizeDepartmentCode(code) {
  const value = String(code || '').trim().toUpperCase();
  if (value === 'SURGERY') return 'DENTAL';
  return value;
}

export function isDentalDepartment(code) {
  return normalizeDepartmentCode(code) === 'DENTAL';
}

export function departmentLabel(code) {
  const value = normalizeDepartmentCode(code);
  if (value === 'SKIN') return 'Skin';
  if (value === 'DENTAL') return 'Dental';
  return value || '—';
}
