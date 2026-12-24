import { Link } from 'react-router-dom';
import { departmentLabel } from '../../utils/departments.js';
import { PageHeader } from '../../components/common/ui.jsx';
import FormQrCard from '../qr/FormQrCard.jsx';
import { useScanOrigin } from '../qr/scanOrigin.js';

export default function FormScanner({ departmentCode, formPath, homePath }) {
  const origin = useScanOrigin();
  const isSkin = departmentCode === 'SKIN';
  const prefix = isSkin ? 'SKN' : 'DNT';
  const path = isSkin ? '/q/skin' : '/q/dental';

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${departmentLabel(departmentCode)} form scanner`}
        text={`This is the ${prefix} scan code. Patients scan it on a phone or tablet to open only the ${departmentLabel(departmentCode)} form.`}
        actions={<Link to={homePath} className="inline-flex h-12 items-center justify-center rounded-xl bg-white px-4 font-bold text-ink-900">Both scanners</Link>}
      />
      <FormQrCard
        title={`${departmentLabel(departmentCode)} form scanner`}
        prefix={prefix}
        text={`Scan this code to open only the ${departmentLabel(departmentCode)} form.`}
        path={path}
        origin={origin}
        formPath={formPath}
        departmentCode={departmentCode}
      />
    </div>
  );
}
