import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { formatWhen } from '../../utils/format.js';
import { Badge, PageHeader, RecordState } from '../../components/common/ui.jsx';
import PageSkeleton from '../../components/common/PageSkeleton.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import { useApiQuery, useQueryError } from '../../services/query.js';

export default function FormsNeedAttention() {
  const navigate = useNavigate();
  const role = useSelector((state) => state.auth.user?.role);
  const basePath = role === 'ADMIN' ? '/admin/submissions' : '/manager/submissions';
  const inbox = useApiQuery(['alerts', role, 'attention'], '/inbox', undefined, {
    enabled: Boolean(role),
    staleTime: 0,
    placeholderData: (previous) => previous,
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
  });
  useQueryError(inbox.error);
  const items = inbox.data?.data?.items || [];
  const unread = inbox.data?.data?.unread || 0;

  if (inbox.isPending && !inbox.data) return <PageSkeleton />;

  return (
    <div>
      <PageHeader
        title="Forms need attention"
        text="Newly submitted forms. Opening once as admin or clinic manager marks the form reviewed for both."
      />
      <div className="card mb-4 p-4">
        <p className="text-base font-bold text-slate-600">
          {unread > 0 ? `${unread} form${unread === 1 ? '' : 's'} waiting to be reviewed.` : 'All submitted forms have been opened.'}
        </p>
      </div>
      <div className="card p-4">
        <DataTable
          rows={items}
          rowKey={(row) => row.submissionId || row.id}
          onRow={(row) => navigate(`${basePath}/${row.submissionId || row.id}`)}
          emptyTitle="Nothing needs attention"
          emptyText="When a new patient form is submitted, it appears here until an admin or clinic manager opens it."
          columns={[
            { key: 'unread', header: 'Record', render: () => <RecordState unread /> },
            { key: 'patientCode', header: 'Patient ID' },
            { key: 'patientName', header: 'Name' },
            {
              key: 'departmentCode',
              header: 'Department',
              render: (row) => <Badge tone="teal">{row.departmentCode === 'SKIN' ? 'Skin' : 'Dental'}</Badge>,
            },
            { key: 'createdAt', header: 'Submitted', render: (row) => formatWhen(row.createdAt) },
          ]}
        />
      </div>
    </div>
  );
}
