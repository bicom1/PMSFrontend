import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PendingQrScans from './PendingQrScans.jsx';

export default function FormQrCard({ title, prefix, text, path, origin, formPath, departmentCode }) {
  const [dataUrl, setDataUrl] = useState('');
  const url = `${origin}${path}`;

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
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-teal-700">{prefix} scan code</p>
        <h2 className="mt-1 text-2xl font-bold text-ink-900">{title}</h2>
        <p className="mt-2 text-sm font-bold text-slate-600">{text}</p>
      </div>
      {dataUrl
        ? <img src={dataUrl} alt={`${title} scan code`} className="h-56 w-56 rounded-xl border border-slate-200 bg-white p-2" />
        : <div className="h-56 w-56 rounded-xl border border-slate-200 bg-white" />}
      <a href={url} className="break-all text-sm font-bold text-brand-700 underline" target="_blank" rel="noreferrer">{url}</a>
      <Link to={path} className="text-sm font-bold text-slate-600">Open patient form</Link>
      {formPath && <Link to={formPath} className="text-sm font-bold text-brand-700">Fill this form at the desk</Link>}
      {departmentCode && <PendingQrScans departmentCode={departmentCode} />}
    </div>
  );
}
