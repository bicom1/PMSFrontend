import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { Button, Field, Modal, SelectInput, TextInput, useToast } from '../../components/common/ui.jsx';
import { blobToBase64, listPrinters, printWithBridge } from './deviceBridge.js';

export default function PrintDialog({ open, title = 'Print form', pdfBlob, pageBlobs = [], onClose, onPrinted }) {
  const toast = useToast();
  const [printers, setPrinters] = useState([]);
  const [printer, setPrinter] = useState('');
  const [orientation, setOrientation] = useState('portrait');
  const [colorMode, setColorMode] = useState('color');
  const [copies, setCopies] = useState(1);
  const [pages, setPages] = useState('all');
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [bridgeError, setBridgeError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    let url = '';
    if (pdfBlob) {
      url = URL.createObjectURL(pdfBlob);
      setPreviewUrl(url);
    }
    listPrinters()
      .then((items) => {
        setPrinters(items || []);
        setPrinter(items?.find((item) => item.available)?.name || items?.[0]?.name || '');
        setBridgeError('');
      })
      .catch((error) => {
        setPrinters([]);
        setBridgeError(error.message);
      });
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [open, pdfBlob]);

  function selectedPageBlobs() {
    if (pages === 'all' || !pageBlobs.length) return pageBlobs;
    const wanted = new Set();
    String(pages).split(',').forEach((part) => {
      const [start, end] = part.split('-').map((value) => Number(value.trim()));
      if (!start) return;
      for (let i = start; i <= (end || start); i += 1) wanted.add(i);
    });
    return pageBlobs.filter((_, index) => wanted.has(index + 1));
  }

  async function printNow() {
    setBusy(true);
    try {
      if (printer) {
        const selected = selectedPageBlobs();
        if (selected.length && selected.every((blob) => blob.type.startsWith('image/'))) {
          for (const blob of selected) {
            await printWithBridge({
              printer,
              mimeType: blob.type,
              data: await blobToBase64(blob),
              orientation,
              grayscale: colorMode === 'grayscale',
              copies: Number(copies) || 1,
            });
          }
        } else if (pdfBlob) {
          await printWithBridge({
            printer,
            mimeType: 'application/pdf',
            data: await blobToBase64(pdfBlob),
            orientation,
            grayscale: colorMode === 'grayscale',
            copies: Number(copies) || 1,
            pages,
          });
        } else {
          throw new Error('Nothing is ready to print');
        }
        toast.success(`Sent to ${printer}`);
        onPrinted?.({ printer, copies: Number(copies) || 1 });
        onClose();
        return;
      }
      if (!pdfBlob) throw new Error(bridgeError || 'Printer unavailable');
      const frame = document.createElement('iframe');
      frame.style.position = 'fixed';
      frame.style.right = '0';
      frame.style.bottom = '0';
      frame.style.width = '0';
      frame.style.height = '0';
      frame.src = previewUrl;
      document.body.appendChild(frame);
      frame.onload = () => {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        setTimeout(() => frame.remove(), 1500);
      };
      toast.info('Choose the printer in the Windows print dialog');
      onPrinted?.({ printer: 'browser-dialog', copies: Number(copies) || 1 });
    } catch (error) {
      toast.error(error.message || 'Printing failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={title} onClose={onClose}>
      <div className="space-y-3">
        {bridgeError && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-800">{bridgeError} Browser print remains available.</p>}
        <Field label="Printer">
          <SelectInput value={printer} onChange={(event) => setPrinter(event.target.value)}>
            <option value="">Windows print dialog</option>
            {printers.map((item) => (
              <option key={item.name} value={item.name} disabled={item.available === false}>
                {item.name}{item.network ? ' · Network' : ' · USB/Local'}{item.available === false ? ' · Unavailable' : ''}
              </option>
            ))}
          </SelectInput>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Paper">
            <SelectInput value="A4" disabled><option>A4</option></SelectInput>
          </Field>
          <Field label="Orientation">
            <SelectInput value={orientation} onChange={(event) => setOrientation(event.target.value)}>
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </SelectInput>
          </Field>
          <Field label="Colour">
            <SelectInput value={colorMode} onChange={(event) => setColorMode(event.target.value)}>
              <option value="color">Color</option>
              <option value="grayscale">Grayscale</option>
            </SelectInput>
          </Field>
          <Field label="Copies">
            <TextInput type="number" min="1" max="20" value={copies} onChange={(event) => setCopies(event.target.value)} />
          </Field>
        </div>
        <Field label="Pages">
          <TextInput value={pages} onChange={(event) => setPages(event.target.value)} placeholder="all or 1-2,4" />
        </Field>
        {previewUrl && (
          <iframe title="Print preview" src={previewUrl} className="h-64 w-full rounded-xl border border-slate-200 bg-slate-50" />
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={printNow}><Printer size={18} /> Print</Button>
        </div>
      </div>
    </Modal>
  );
}
