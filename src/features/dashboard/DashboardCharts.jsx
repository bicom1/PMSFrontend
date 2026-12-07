import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, BarChart, Bar } from 'recharts';

export default function DashboardCharts({ analytics }) {
  if (!analytics) return null;
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <div className="card min-w-0 p-4">
        <h2 className="mb-3 text-xl font-bold">Submissions per day</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={analytics.submissionsPerDay}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Area dataKey="count" stroke="#0f766e" fill="#99f6e4" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="card min-w-0 overflow-hidden p-4">
        <h2 className="mb-3 text-xl font-bold">Bookings per doctor</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.bookingsPerDoctor}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="doctor" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="booked" fill="#0f766e" radius={6} />
              <Bar dataKey="notBooked" fill="#f59e0b" radius={6} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
