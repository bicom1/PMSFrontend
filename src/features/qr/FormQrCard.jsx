import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, MessageCircle } from 'lucide-react';
import { Button, useToast } from '../../components/common/ui.jsx';
import PendingQrScans from './PendingQrScans.jsx';
import { buildScannerImage, downloadBlob, publicShareOrigin, shareOnWhatsApp } from './qrShare.js';

export default function FormQrCard({ title, prefix, text, path, origin, formPath, departmentCode }) {
  const toast = useToast();
  const [dataUrl, setDataUrl] = useState('');
  const [busy, setBusy] = useState('');
  const url = `${origin}${path}`;
  const shareUrl = `${publicShareOrigin(origin)}${path}`;

  useEffect(() => {
    let active = true;
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(url, { width: 280, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } }))
      .then((value) => { if (active) setDataUrl(value); })
      .catch(() => { if (active) setDataUrl(''); });
    return () => { active = false; };
  }, [url]);

  async function saveImage() {
    setBusy('save');
    try {
      const image = await buildScannerImage({ title, prefix, url: shareUrl });
      downloadBlob(image.blob, image.filename);
      toast.success('Scanner image saved');
    } catch {
      toast.error('Could not save the scanner image');
    } finally {
      setBusy('');
    }
  }

  async function shareWhatsApp() {
    setBusy('share');
    try {
      const image = await buildScannerImage({ title, prefix, url: shareUrl });
      const file = new File([image.blob], image.filename, { type: 'image/png' });
      const result = await shareOnWhatsApp({
        title,
        text: `${title}\nScan this code to open the ${prefix} patient form:\n${shareUrl}`,
        files: [file],
      });
      if (result === 'whatsapp') {
        downloadBlob(image.blob, image.filename);
        toast.success('WhatsApp opened. Attach the saved scanner image if it is not already there.');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') toast.error('Could not share the scanner');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="card flex w-full min-w-0 flex-col items-center gap-4 p-4 text-center sm:p-6">
      <div className="w-full min-w-0">
        <p className="text-sm font-bold uppercase tracking-wide text-teal-700">{prefix} scan code</p>
        <h2 className="mt-1 break-words text-2xl font-bold text-ink-900">{title}</h2>
        <p className="mt-2 text-sm font-bold text-slate-600">{text}</p>
      </div>
      {dataUrl
        ? <img src={dataUrl} alt={`${title} scan code`} className="h-48 w-48 rounded-xl border border-slate-200 bg-white p-2 sm:h-56 sm:w-56" />
        : <div className="h-48 w-48 rounded-xl border border-slate-200 bg-white sm:h-56 sm:w-56" />}
      <a href={url} className="break-all text-sm font-bold text-brand-700 underline" target="_blank" rel="noreferrer">{url}</a>
      <div className="grid w-full gap-2 sm:grid-cols-2">
        <Button type="button" variant="secondary" className="w-full" disabled={Boolean(busy)} onClick={saveImage}>
          <Download size={18} /> Save as image
        </Button>
        <Button type="button" className="w-full" disabled={Boolean(busy)} onClick={shareWhatsApp}>
          <MessageCircle size={18} /> Share on WhatsApp
        </Button>
      </div>
      <Link to={path} className="text-sm font-bold text-slate-600">Open patient form</Link>
      {formPath && <Link to={formPath} className="text-sm font-bold text-brand-700">Fill this form at the desk</Link>}
      {departmentCode && <PendingQrScans departmentCode={departmentCode} />}
    </div>
  );
}
