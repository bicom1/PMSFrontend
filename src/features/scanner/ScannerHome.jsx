import { PageHeader } from '../../components/common/ui.jsx';
import FormQrCard from '../qr/FormQrCard.jsx';
import { useScanOrigin } from '../qr/scanOrigin.js';

export default function ScannerHome({ base }) {
  const origin = useScanOrigin();
  const formBase = base.replace('/scanner', '/patients/new');

  return (
    <div className="space-y-5">
      <PageHeader
        title="Form scanners"
        text="Two scan codes only. Patients scan Skin or Dental on a phone or tablet. Each code opens that form only."
      />
      <div className="grid gap-4 md:grid-cols-2">
        <FormQrCard
          title="Skin form scanner"
          prefix="SKN"
          text="Scan this code to open only the Skin form."
          path="/q/skin"
          origin={origin}
          formPath={`${formBase}/skin`}
          departmentCode="SKIN"
        />
        <FormQrCard
          title="Dental form scanner"
          prefix="DNT"
          text="Scan this code to open only the Dental form."
          path="/q/dental"
          origin={origin}
          formPath={`${formBase}/dental`}
          departmentCode="DENTAL"
        />
      </div>
    </div>
  );
}
