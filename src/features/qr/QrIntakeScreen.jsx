import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, QrCode, ScanFace, Smile } from 'lucide-react';
import { Button, PageHeader, useToast } from '../../components/common/ui.jsx';
import { errorMessage } from '../../utils/format.js';

function publicPath(departmentCode) {
  return `/q/${String(departmentCode).toLowerCase()}`;
}

function publicUrl(departmentCode) {
  return `${window.location.origin}${publicPath(departmentCode)}`;
}

function resolveScanTarget(decoded) {
  const text = String(decoded || '').trim();
  if (!text) return '';
  const lower = text.toLowerCase();
  if (lower.includes('/q/skin') || lower.endsWith('/skin')) return '/q/skin';
  if (lower.includes('/q/dental') || lower.includes('/q/surgery') || lower.endsWith('/dental') || lower.endsWith('/surgery')) {
    return '/q/dental';
  }
  try {
    const url = new URL(text, window.location.origin);
    if (url.pathname.startsWith('/q/')) return `${url.pathname}${url.search}`;
  } catch {
    // ignore
  }
  if (text.startsWith('/q/')) return text;
  return '';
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
  const toast = useToast();
  const navigate = useNavigate();
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef(null);
  const regionId = 'qr-intake-scanner';

  useEffect(() => () => {
    if (scannerRef.current) {
      scannerRef.current.stop().catch(() => {});
      scannerRef.current.clear().catch(() => {});
      scannerRef.current = null;
    }
  }, []);

  async function startScanner() {
    try {
      setScanning(true);
      await new Promise((resolve) => requestAnimationFrame(() => resolve()));
      const { Html5Qrcode } = await import('html5-qrcode');
      const scanner = new Html5Qrcode(regionId);
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        async (decoded) => {
          const target = resolveScanTarget(decoded);
          if (!target) {
            toast.error('Unrecognized QR code');
            return;
          }
          try {
            await scanner.stop();
            await scanner.clear();
          } catch {
            // ignore
          }
          scannerRef.current = null;
          setScanning(false);
          navigate(target);
        },
        () => {},
      );
    } catch (error) {
      setScanning(false);
      toast.error(errorMessage(error) || 'Camera access is required to scan QR codes');
    }
  }

  async function stopScanner() {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {
        // ignore
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="QR intake"
        text="Print or display these codes so patients can open Skin or Dental registration on their phone. Forms stay in sync with Form Management."
        actions={(
          <Button variant="secondary" onClick={scanning ? stopScanner : startScanner}>
            {scanning ? <QrCode size={18} /> : <Camera size={18} />}
            {scanning ? 'Stop scanner' : 'Scan QR'}
          </Button>
        )}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <QrCard code="SKIN" title="Skin Department" prefix="SKN" icon={ScanFace} />
        <QrCard code="DENTAL" title="Dental Department" prefix="DNT" icon={Smile} />
      </div>
      <div className="card p-5">
        <h3 className="text-lg font-bold text-ink-900">In-clinic scanner</h3>
        <p className="mt-1 text-sm font-bold text-slate-600">Use the device camera to open a patient QR form instantly.</p>
        <div id={regionId} className={`mt-4 overflow-hidden rounded-2xl ${scanning ? 'min-h-64 bg-black' : 'hidden'}`} />
      </div>
    </div>
  );
}
