import {
  AlertTriangle, ClipboardList, FileText, History, LayoutDashboard, LogOut, ScrollText, Settings, Stethoscope,
  UserRound, Users, Building2, ListTree, Database, Shield, BarChart3, UserPlus, ScanLine,
} from 'lucide-react';

export const managerNav = [
  { to: '/manager', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/manager/patients/new', label: 'New Patient Form', icon: UserPlus },
  { to: '/manager/scanner', label: 'Form Scanner', icon: ScanLine },
  { to: '/manager/attention', label: 'Forms Need Attention', icon: AlertTriangle },
  { to: '/manager/submissions', label: 'Submitted Forms', icon: ClipboardList },
  { to: '/manager/patients', label: 'Patients', icon: Users, end: true },
  { to: '/manager/procedures', label: 'Procedures', icon: ListTree },
  { to: '/manager/form-management', label: 'Form Management', icon: Database },
  { to: '/manager/policy', label: 'Policy Management', icon: ScrollText },
  { to: '/manager/reports', label: 'Reports', icon: BarChart3 },
  { to: '/manager/profile', label: 'Profile', icon: UserRound },
  { label: 'Logout', icon: LogOut, action: 'logout' },
];

export const doctorNav = [
  { to: '/doctor', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/doctor/consultations', label: 'Consultations', icon: Stethoscope },
  { to: '/doctor/profile', label: 'Profile', icon: UserRound },
  { label: 'Logout', icon: LogOut, action: 'logout' },
];

export const adminNav = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/patients/new', label: 'New Patient Form', icon: UserPlus },
  { to: '/admin/scanner', label: 'Form Scanner', icon: ScanLine },
  { to: '/admin/attention', label: 'Forms Need Attention', icon: AlertTriangle },
  { to: '/admin/patients', label: 'Patients', icon: Users, end: true },
  { to: '/admin/submissions', label: 'All Submissions', icon: ClipboardList },
  { to: '/admin/doctors', label: 'Doctors', icon: Stethoscope },
  { to: '/admin/managers', label: 'Clinic Managers', icon: UserRound },
  { to: '/admin/receptionists', label: 'Add receptionist', icon: UserPlus },
  { to: '/admin/sales-agents', label: 'Add sales agent', icon: BarChart3 },
  { to: '/admin/users', label: 'Users & Roles', icon: Shield },
  { to: '/admin/departments', label: 'Departments', icon: Building2 },
  { to: '/admin/procedures', label: 'Procedures', icon: ListTree },
  { to: '/admin/form-management', label: 'Form Management', icon: Database },
  { to: '/admin/policy', label: 'Policy Management', icon: ScrollText },
  { to: '/admin/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/admin/audit', label: 'Audit Logs', icon: History },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
  { to: '/admin/profile', label: 'Profile', icon: FileText },
  { label: 'Logout', icon: LogOut, action: 'logout' },
];

export const receptionistNav = [
  { to: '/reception', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/reception/patients/new', label: 'New Patient Form', icon: UserPlus },
  { to: '/reception/scanner', label: 'Form Scanner', icon: ScanLine },
  { label: 'Logout', icon: LogOut, action: 'logout' },
];

export const salesAgentNav = [
  { to: '/sales/reports', label: 'Reports', icon: BarChart3 },
  { to: '/sales/audit', label: 'Audit Logs', icon: History },
  { to: '/sales/profile', label: 'Profile', icon: UserRound },
  { label: 'Logout', icon: LogOut, action: 'logout' },
];
