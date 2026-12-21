import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ScanFace, Smile } from 'lucide-react';
import { PageHeader } from '../../components/common/ui.jsx';

function publicPath(departmentCode) {
  return `/q/${String(departmentCode).toLowerCase()}`;
}

function publicUrl(departmentCode) {
  return `${window.location.origin}${publicPath(departmentCode)}`;
}

function QrCard({ code, title, prefix, icon: Icon }) {
  const [dataUrl, setDataUrl] = useState('');
  const path = useMemo(() => publicPath(code), [code]);
  const url = useMemo(() => publicUrl(code), [code]);

  useEffect(() => {
    let active = true;
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(url, { width: 280, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } }))
      .then((value) => { if (active) setDataUrl(value); })
      .catch(() => { if (active) setDataUrl(''); });
    return () => { active = false; };
  }, [url]);

  return (
    <div className="card flex flex-col items-center gap-4 p-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-brand-700"><Icon size={28} /></span>
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-teal-700">{prefix}</p>
        <h2 className="mt-1 text-2xl font-bold text-ink-900">{title}</h2>
        <p className="mt-2 text-sm font-bold text-slate-600">Patients scan this code to open the live {title.toLowerCase()} form.</p>
      </div>
      {dataUrl
        ? <img src={dataUrl} alt={`${title} QR code`} className="h-56 w-56 rounded-xl border border-slate-200 bg-white p-2" />
        : <div className="h-56 w-56 rounded-xl border border-slate-200 bg-white" />}
      <a href={url} className="break-all text-sm font-bold text-brand-700 underline" target="_blank" rel="noreferrer">{url}</a>
      <Link to={path} className="text-sm font-bold text-slate-600">Open form</Link>
    </div>
  );
}

export default function QrIntakeScreen() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="QR intake"
        text="Print or display these codes so patients can open Skin or Dental registration on their phone. Forms stay in sync with Form Management."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <QrCard code="SKIN" title="Skin Department" prefix="SKN" icon={ScanFace} />
        <QrCard code="DENTAL" title="Dental Department" prefix="DNT" icon={Smile} />
      </div>
    </div>
  );
}
