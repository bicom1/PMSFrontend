import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { bootstrapAuth } from './store/authSlice.js';
import { homeFor } from './store/store.js';
import { prefetchApi, prefetchAppRoutes, prefetchIntake, startLiveKeepAlive } from './services/query.js';
import { useLiveUpdates } from './services/live.js';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import ManagerLayout from './layouts/ManagerLayout.jsx';
import DoctorLayout from './layouts/DoctorLayout.jsx';
import ReceptionLayout from './layouts/ReceptionLayout.jsx';
import SalesLayout from './layouts/SalesLayout.jsx';
import PublicIntakeLayout from './layouts/PublicIntakeLayout.jsx';
import Login from './pages/auth/Login.jsx';
import DashboardScreen from './features/dashboard/DashboardScreen.jsx';
import NewPatient from './pages/manager/NewPatient.jsx';
import IntakeForm from './features/intake/IntakeForm.jsx';

const SubmissionBrowser = lazy(() => import('./features/submissions/SubmissionBrowser.jsx'));
const SubmissionRecord = lazy(() => import('./features/submissions/SubmissionRecord.jsx'));
const PatientBrowser = lazy(() => import('./features/patients/PatientBrowser.jsx'));
const PatientProfilePage = lazy(() => import('./pages/shared/PatientProfilePage.jsx'));
const ReportScreen = lazy(() => import('./features/reports/ReportScreen.jsx'));
const ProfilePage = lazy(() => import('./pages/shared/ProfilePage.jsx'));
const UserAdmin = lazy(() => import('./features/admin/AdminScreens.jsx').then((module) => ({ default: module.UserAdmin })));
const DepartmentAdmin = lazy(() => import('./features/admin/AdminScreens.jsx').then((module) => ({ default: module.DepartmentAdmin })));
const ProcedureAdmin = lazy(() => import('./features/admin/AdminScreens.jsx').then((module) => ({ default: module.ProcedureAdmin })));
const FormManagementHome = lazy(() => import('./features/forms/FormManagementHome.jsx'));
const FormManagementScreen = lazy(() => import('./features/forms/FormManagementScreen.jsx'));
const PolicyAdmin = lazy(() => import('./features/admin/AdminScreens.jsx').then((module) => ({ default: module.PolicyAdmin })));
const FormsNeedAttention = lazy(() => import('./features/submissions/FormsNeedAttention.jsx'));
const AuditScreen = lazy(() => import('./features/admin/AdminScreens.jsx').then((module) => ({ default: module.AuditScreen })));
const SettingsScreen = lazy(() => import('./features/admin/AdminScreens.jsx').then((module) => ({ default: module.SettingsScreen })));
const ScannerHome = lazy(() => import('./features/scanner/ScannerHome.jsx'));
const FormScanner = lazy(() => import('./features/scanner/FormScanner.jsx'));
const QrIntakeScreen = lazy(() => import('./features/qr/QrIntakeScreen.jsx'));

function RecordPage() {
  const { id } = useParams();
  return <SubmissionRecord id={id} />;
}

function PublicIntakePage() {
  const { department } = useParams();
  const raw = String(department || '').toLowerCase();
  if (raw === 'skin') {
    return (
      <PublicIntakeLayout>
        <IntakeForm departmentCode="SKIN" publicMode />
      </PublicIntakeLayout>
    );
  }
  if (raw === 'dental' || raw === 'surgery') {
    return (
      <PublicIntakeLayout>
        <IntakeForm departmentCode="DENTAL" publicMode />
      </PublicIntakeLayout>
    );
  }
  return (
    <PublicIntakeLayout>
      <div className="card space-y-2 p-6">
        <h2 className="text-xl font-bold text-ink-900">Scan a clinic QR code</h2>
        <p className="text-base font-bold text-slate-600">Skin opens the Skin form. Dental opens only the Dental form.</p>
      </div>
    </PublicIntakeLayout>
  );
}

export default function App() {
  const dispatch = useDispatch();
  const { status, user } = useSelector((state) => state.auth);
  useLiveUpdates(status === 'authenticated' ? user : null);
  useEffect(() => {
    if (window.location.pathname.startsWith('/q/')) return undefined;
    dispatch(bootstrapAuth());
    const timer = startLiveKeepAlive();
    return () => window.clearInterval(timer);
  }, [dispatch]);

  useEffect(() => {
    if (status !== 'authenticated' || !user?.role) return;
    const path = user.role === 'ADMIN' ? '/admin/dashboard'
      : user.role === 'DOCTOR' ? '/doctor/dashboard'
        : user.role === 'RECEPTIONIST' ? '/reception/dashboard'
          : user.role === 'SALES_AGENT' ? ''
            : '/manager/dashboard';
    if (path) prefetchApi(['dashboard', user.role], path);
    if (user.role !== 'DOCTOR' && user.role !== 'SALES_AGENT') {
      prefetchIntake('SKIN');
      prefetchIntake('DENTAL');
    }
    prefetchAppRoutes();
  }, [status, user]);

  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Navigate to="/login" replace />} />
        <Route path="/q/:department" element={<PublicIntakePage />} />
        <Route path="/" element={status === 'authenticated' ? <Navigate to={homeFor(user.role)} replace /> : <Navigate to="/login" replace />} />

        <Route path="/reception" element={<ProtectedRoute roles={['RECEPTIONIST']}><ReceptionLayout /></ProtectedRoute>}>
          <Route index element={<DashboardScreen role="RECEPTIONIST" />} />
          <Route path="patients/new" element={<NewPatient base="/reception/patients/new" />} />
          <Route path="patients/new/skin" element={<IntakeForm departmentCode="SKIN" />} />
          <Route path="patients/new/dental" element={<IntakeForm departmentCode="DENTAL" />} />
          <Route path="patients/new/surgery" element={<Navigate to="/reception/patients/new/dental" replace />} />
          <Route path="scanner" element={<ScannerHome base="/reception/scanner" />} />
          <Route path="scanner/skin" element={<FormScanner departmentCode="SKIN" formPath="/reception/patients/new/skin" homePath="/reception/scanner" />} />
          <Route path="scanner/dental" element={<FormScanner departmentCode="DENTAL" formPath="/reception/patients/new/dental" homePath="/reception/scanner" />} />
          <Route path="qr" element={<QrIntakeScreen />} />
        </Route>

        <Route path="/manager" element={<ProtectedRoute roles={['CLINIC_MANAGER', 'ADMIN']}><ManagerLayout /></ProtectedRoute>}>
          <Route index element={<DashboardScreen role="CLINIC_MANAGER" />} />
          <Route path="patients/new" element={<NewPatient />} />
          <Route path="patients/new/skin" element={<IntakeForm departmentCode="SKIN" />} />
          <Route path="patients/new/dental" element={<IntakeForm departmentCode="DENTAL" />} />
          <Route path="patients/new/surgery" element={<Navigate to="/manager/patients/new/dental" replace />} />
          <Route path="scanner" element={<ScannerHome base="/manager/scanner" />} />
          <Route path="scanner/skin" element={<FormScanner departmentCode="SKIN" formPath="/manager/patients/new/skin" homePath="/manager/scanner" />} />
          <Route path="scanner/dental" element={<FormScanner departmentCode="DENTAL" formPath="/manager/patients/new/dental" homePath="/manager/scanner" />} />
          <Route path="qr" element={<QrIntakeScreen />} />
          <Route path="attention" element={<FormsNeedAttention />} />
          <Route path="submissions" element={<SubmissionBrowser title="Submitted forms" endpoint="/submissions" basePath="/manager/submissions" />} />
          <Route path="submissions/:id" element={<RecordPage />} />
          <Route path="patients" element={<PatientBrowser basePath="/manager/patients" />} />
          <Route path="patients/:id" element={<PatientProfilePage submissionBase="/manager/submissions" />} />
          <Route path="procedures" element={<ProcedureAdmin />} />
          <Route path="form-management" element={<FormManagementHome />} />
          <Route path="form-management/skin" element={<FormManagementScreen departmentCode="SKIN" />} />
          <Route path="form-management/dental" element={<FormManagementScreen departmentCode="DENTAL" />} />
          <Route path="form-management/surgery" element={<Navigate to="/manager/form-management/dental" replace />} />
          <Route path="policy" element={<PolicyAdmin />} />
          <Route path="reports" element={<ReportScreen />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        <Route path="/doctor" element={<ProtectedRoute roles={['DOCTOR']}><DoctorLayout /></ProtectedRoute>}>
          <Route index element={<DashboardScreen role="DOCTOR" />} />
          <Route path="consultations" element={<SubmissionBrowser title="Consultations" endpoint="/doctor/patients" basePath="/doctor/consultations" doctorMode />} />
          <Route path="consultations/:id" element={<RecordPage />} />
          <Route path="patients" element={<Navigate to="/doctor/consultations" replace />} />
          <Route path="patients/:id" element={<RecordPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        <Route path="/admin" element={<ProtectedRoute roles={['ADMIN']}><AdminLayout /></ProtectedRoute>}>
          <Route index element={<DashboardScreen role="ADMIN" />} />
          <Route path="patients" element={<PatientBrowser basePath="/admin/patients" />} />
          <Route path="patients/new" element={<NewPatient base="/admin/patients/new" />} />
          <Route path="patients/new/skin" element={<IntakeForm departmentCode="SKIN" />} />
          <Route path="patients/new/dental" element={<IntakeForm departmentCode="DENTAL" />} />
          <Route path="patients/new/surgery" element={<Navigate to="/admin/patients/new/dental" replace />} />
          <Route path="scanner" element={<ScannerHome base="/admin/scanner" />} />
          <Route path="scanner/skin" element={<FormScanner departmentCode="SKIN" formPath="/admin/patients/new/skin" homePath="/admin/scanner" />} />
          <Route path="scanner/dental" element={<FormScanner departmentCode="DENTAL" formPath="/admin/patients/new/dental" homePath="/admin/scanner" />} />
          <Route path="qr" element={<QrIntakeScreen />} />
          <Route path="patients/:id" element={<PatientProfilePage submissionBase="/admin/submissions" />} />
          <Route path="attention" element={<FormsNeedAttention />} />
          <Route path="submissions" element={<SubmissionBrowser title="All submissions" endpoint="/submissions" basePath="/admin/submissions" />} />
          <Route path="submissions/:id" element={<RecordPage />} />
          <Route path="doctors" element={<UserAdmin key="doctors" role="DOCTOR" title="Doctors" />} />
          <Route path="managers" element={<UserAdmin key="managers" role="CLINIC_MANAGER" title="Clinic managers" />} />
          <Route path="receptionists" element={<UserAdmin key="receptionists" role="RECEPTIONIST" title="Add receptionist" />} />
          <Route path="sales-agents" element={<UserAdmin key="sales-agents" role="SALES_AGENT" title="Add sales agent" />} />
          <Route path="users" element={<UserAdmin title="Users and roles" />} />
          <Route path="departments" element={<DepartmentAdmin />} />
          <Route path="procedures" element={<ProcedureAdmin />} />
          <Route path="form-management" element={<FormManagementHome base="/admin/form-management" />} />
          <Route path="form-management/skin" element={<FormManagementScreen departmentCode="SKIN" base="/admin/form-management" />} />
          <Route path="form-management/dental" element={<FormManagementScreen departmentCode="DENTAL" base="/admin/form-management" />} />
          <Route path="form-management/surgery" element={<Navigate to="/admin/form-management/dental" replace />} />
          <Route path="master-data" element={<Navigate to="/admin/form-management" replace />} />
          <Route path="policy" element={<PolicyAdmin />} />
          <Route path="reports" element={<ReportScreen allowClinical />} />
          <Route path="audit" element={<AuditScreen />} />
          <Route path="settings" element={<SettingsScreen />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        <Route path="/sales" element={<ProtectedRoute roles={['SALES_AGENT']}><SalesLayout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/sales/reports" replace />} />
          <Route path="reports" element={<ReportScreen />} />
          <Route path="audit" element={<AuditScreen />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
