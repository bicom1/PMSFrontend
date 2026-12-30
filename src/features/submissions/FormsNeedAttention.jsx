import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { formatWhen } from '../../utils/format.js';
import { Badge, PageHeader, RecordState } from '../../components/common/ui.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import { prefetchSubmission, refetchWhenVisible, useApiQuery, useQueryError } from '../../services/query.js';
import { uniqueNotifications } from '../../services/live.js';

export default function FormsNeedAttention() {
  const navigate = useNavigate();
  const role = useSelector((state) => state.auth.user?.role);
  const basePath = role === 'ADMIN' ? '/admin/submissions' : '/manager/submissions';
  const inbox = useApiQuery(['alerts', role], '/inbox', undefined, {
    enabled: Boolean(role),
    staleTime: 0,
    refetchInterval: refetchWhenVisible(60_000),
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
  });
  useQueryError(inbox.error);
  const items = uniqueNotifications(inbox.data?.data?.items || []);
  const unread = inbox.data?.data?.unread || 0;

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
          onRowHover={(row) => prefetchSubmission(row.submissionId || row.id, role)}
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
            { key: 'referredBy', header: 'Referred by', render: (row) => row.referredBy || '—' },
            { key: 'formDate', header: 'Form date', render: (row) => row.formDate || '—' },
            { key: 'createdAt', header: 'Submitted', render: (row) => formatWhen(row.createdAt) },
          ]}
        />
      </div>
    </div>
  );
}
