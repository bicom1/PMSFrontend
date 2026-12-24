import { useState } from 'react';
import { Download, MessageCircle } from 'lucide-react';
import { Button, PageHeader, useToast } from '../../components/common/ui.jsx';
import FormQrCard from '../qr/FormQrCard.jsx';
import { useScanOrigin } from '../qr/scanOrigin.js';
import { buildScannerImage, downloadBlob, publicShareOrigin, shareOnWhatsApp } from '../qr/qrShare.js';

const scanners = [
  { title: 'Skin form scanner', prefix: 'SKN', path: '/q/skin', departmentCode: 'SKIN', text: 'Scan this code to open only the Skin form.' },
  { title: 'Dental form scanner', prefix: 'DNT', path: '/q/dental', departmentCode: 'DENTAL', text: 'Scan this code to open only the Dental form.' },
];

export default function ScannerHome({ base }) {
  const toast = useToast();
  const origin = useScanOrigin();
  const formBase = base.replace('/scanner', '/patients/new');
  const shareOrigin = publicShareOrigin(origin);
  const [busy, setBusy] = useState('');

  async function saveBoth() {
    setBusy('save');
    try {
      for (const scanner of scanners) {
        const image = await buildScannerImage({
          title: scanner.title,
          prefix: scanner.prefix,
          url: `${shareOrigin}${scanner.path}`,
        });
        downloadBlob(image.blob, image.filename);
      }
      toast.success('Skin and Dental scanner images saved');
    } catch {
      toast.error('Could not save the scanner images');
    } finally {
      setBusy('');
    }
  }

  async function shareBoth() {
    setBusy('share');
    try {
      const files = [];
      for (const scanner of scanners) {
        const image = await buildScannerImage({
          title: scanner.title,
          prefix: scanner.prefix,
          url: `${shareOrigin}${scanner.path}`,
        });
        files.push(new File([image.blob], image.filename, { type: 'image/png' }));
      }
      const text = [
        'Enfield Royal Clinics form scanners',
        `Skin: ${shareOrigin}/q/skin`,
        `Dental: ${shareOrigin}/q/dental`,
        'Scan either code to open that patient form.',
      ].join('\n');
      const result = await shareOnWhatsApp({ title: 'Clinic form scanners', text, files });
      if (result === 'whatsapp') {
        files.forEach((file) => downloadBlob(file, file.name));
        toast.success('WhatsApp opened. Attach both saved scanner images.');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') toast.error('Could not share the scanners');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Form scanners"
        text="Two scan codes only. Patients scan Skin or Dental on a phone or tablet. Each code opens that form only."
        actions={(
          <>
            <Button type="button" variant="secondary" disabled={Boolean(busy)} onClick={saveBoth}>
              <Download size={18} /> Save both as images
            </Button>
            <Button type="button" disabled={Boolean(busy)} onClick={shareBoth}>
              <MessageCircle size={18} /> Share both on WhatsApp
            </Button>
          </>
        )}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {scanners.map((scanner) => (
          <FormQrCard
            key={scanner.prefix}
            title={scanner.title}
            prefix={scanner.prefix}
            text={scanner.text}
            path={scanner.path}
            origin={origin}
            formPath={`${formBase}/${scanner.departmentCode === 'SKIN' ? 'skin' : 'dental'}`}
            departmentCode={scanner.departmentCode}
          />
        ))}
      </div>
    </div>
  );
}
