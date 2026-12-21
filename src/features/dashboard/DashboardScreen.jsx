import { lazy, Suspense } from 'react';
import { keepPreviousData } from '@tanstack/react-query';
import { CalendarCheck, CalendarX, ClipboardList, Clock, Stethoscope, UserCheck, UserPlus, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, RecordState, StatCard, statusTone } from '../../components/common/ui.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import { readSessionCache, refetchWhenVisible, useApiQuery, useQueryError, writeSessionCache } from '../../services/query.js';
import { useEffect } from 'react';
import { departmentLabel } from '../../utils/departments.js';

const DashboardCharts = lazy(() => import('./DashboardCharts.jsx'));

const EMPTY_DASHBOARD = {
  todayRegistrations: 0,
  totalSubmissions: 0,
  totalPatients: 0,
  booked: 0,
  notBooked: 0,
  myPatients: 0,
  unreadNotifications: 0,
  pendingConsultations: 0,
  totalBooked: 0,
  activeUsers: 0,
  doctors: 0,
  recent: [],
  departmentStats: [],
};

export default function DashboardScreen({ role }) {
  const navigate = useNavigate();
  const recordBase = role === 'ADMIN'
    ? '/admin/submissions'
    : role === 'DOCTOR'
      ? '/doctor/consultations'
      : role === 'RECEPTIONIST'
        ? '/reception/patients/new'
        : '/manager/submissions';
  const path = role === 'ADMIN'
    ? '/admin/dashboard'
    : role === 'DOCTOR'
      ? '/doctor/dashboard'
      : role === 'RECEPTIONIST'
        ? '/reception/dashboard'
        : '/manager/dashboard';
  const cachedDashboard = readSessionCache(`dashboard:${role}`);
  const dashboard = useApiQuery(['dashboard', role], path, undefined, {
    staleTime: 60_000,
    placeholderData: cachedDashboard ? { data: cachedDashboard } : keepPreviousData,
    refetchInterval: refetchWhenVisible(role === 'DOCTOR' ? 45_000 : 90_000),
    refetchOnWindowFocus: false,
  });
  useQueryError(dashboard.error);
  const data = dashboard.data?.data || cachedDashboard || EMPTY_DASHBOARD;
  useEffect(() => {
    if (dashboard.data?.data) writeSessionCache(`dashboard:${role}`, dashboard.data.data);
  }, [dashboard.data, role]);

  if (role === 'RECEPTIONIST') {
    return (
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard label="Today's registrations" value={data.todayRegistrations} icon={UserPlus} />
          <StatCard label="Total submissions" value={data.totalSubmissions} icon={ClipboardList} />
        </div>
        <Link to="/reception/patients/new" className="card block p-5 transition hover:border-brand-600 hover:bg-teal-50/40">
          <h2 className="text-xl font-bold text-ink-900">New patient form</h2>
          <p className="mt-2 text-base font-bold text-slate-600">Register Skin or Dental visits.</p>
        </Link>
        <div className="card p-4">
          <h2 className="mb-3 font-bold">Recent registrations</h2>
          <DataTable
            rows={data.recent || []}
            rowKey={(row) => row.id}
            emptyTitle="No submissions yet"
            emptyText="New registrations will show up here."
            columns={[
              { key: 'patientCode', header: 'Patient ID' },
              { key: 'patientName', header: 'Name' },
              { key: 'departmentCode', header: 'Department', render: (row) => departmentLabel(row.departmentCode) },
              { key: 'procedure', header: 'Procedure' },
            ]}
          />
        </div>
      </div>
    );
  }

  const stats = role === 'DOCTOR'
    ? [
      { label: 'Consultations', value: data.myPatients, icon: Stethoscope },
      { label: 'New assignments', value: data.unreadNotifications, icon: UserPlus },
      { label: 'Pending consultations', value: data.pendingConsultations, icon: Clock },
      { label: 'Booked', value: data.totalBooked, icon: CalendarCheck },
    ]
    : [
      { label: 'Total patients', value: data.totalPatients, icon: Users },
      { label: 'Total submissions', value: data.totalSubmissions, icon: ClipboardList },
      { label: 'Booked', value: data.booked, icon: CalendarCheck },
      { label: 'Not booked', value: data.notBooked, icon: CalendarX },
      { label: "Today's registrations", value: data.todayRegistrations, icon: UserPlus },
      ...(role === 'ADMIN' ? [
        { label: 'Active users', value: data.activeUsers, icon: UserCheck },
        { label: 'Doctors', value: data.doctors, icon: Stethoscope },
      ] : []),
    ];
  const gridClass = stats.length === 5
    ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-6'
    : stats.length > 5
      ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-12'
      : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4';
  function cardSpan(index) {
    if (stats.length === 5) return index < 3 ? 'lg:col-span-2' : 'lg:col-span-3';
    if (stats.length > 5) return index < 4 ? 'lg:col-span-3' : 'lg:col-span-4';
    return '';
  }
  return (
    <div className="space-y-5">
      <div className={gridClass}>
        {stats.map((item, index) => <StatCard key={item.label} {...item} className={cardSpan(index)} />)}
      </div>
      {data.analytics && (
        <Suspense fallback={null}>
          <DashboardCharts analytics={data.analytics} />
        </Suspense>
      )}
      {data.departmentStats && (
        <div className="grid gap-4 md:grid-cols-2">
          {data.departmentStats.map((item) => (
            <div key={item.department} className="card p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg">
              <h3 className="text-xl font-bold">{departmentLabel(item.department)}</h3>
              <p className="mt-2 text-base font-bold text-slate-600">{item.patients} patients · {item.booked} booked · {item.notBooked} not booked</p>
            </div>
          ))}
        </div>
      )}
      <div className="card p-4">
        <h2 className="mb-3 font-bold">Recent activity</h2>
        <DataTable
          rows={data.recent || []}
          rowKey={(row) => row.id}
          onRow={(row) => navigate(`${recordBase}/${row.id}`)}
          emptyTitle="No submissions yet"
          emptyText="New registrations will show up here."
          columns={[
            { key: 'unread', header: 'Record', render: (row) => <RecordState unread={row.unread} /> },
            { key: 'patientCode', header: 'Patient ID' },
            { key: 'patientName', header: 'Name' },
            { key: 'procedure', header: 'Procedure' },
            { key: 'bookingStatus', header: 'Booking', render: (row) => <Badge tone={statusTone(row.bookingStatus)}>{row.bookingStatus.replace('_', ' ')}</Badge> },
          ]}
        />
      </div>
    </div>
  );
}
