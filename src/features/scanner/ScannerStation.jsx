import { Download, RotateCw, ScanLine, Trash2, Upload } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Button, Field, SelectInput, useToast } from '../../components/common/ui.jsx';
import { departmentLabel } from '../../utils/departments.js';
import { base64ToBlob, listScanners, scanFromDevice } from './deviceBridge.js';
import { processPageBlob, renderPdfFromPages } from './scanProcessing.js';

const ScannerStation = forwardRef(function ScannerStation({ departmentCode, onPagesChange, hidePdfActions = false }, ref) {
  const toast = useToast();
  const prefix = departmentCode === 'SKIN' ? 'SKN' : 'DNT';
  const fileInput = useRef(null);
  const [pages, setPages] = useState([]);
  const [pdfBlob, setPdfBlob] = useState(null);
  const [pdfUrl, setPdfUrl] = useState('');
  const [scanners, setScanners] = useState([]);
  const [scannerId, setScannerId] = useState('');
  const [busy, setBusy] = useState('');

  function revokePages(list) {
    list.forEach((page) => { if (page.previewUrl) URL.revokeObjectURL(page.previewUrl); });
  }

  useEffect(() => {
    listScanners().then((items) => {
      setScanners(items || []);
      setScannerId(items?.[0]?.id || '');
    }).catch(() => setScanners([]));
    return () => {
      revokePages(pages);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [departmentCode]);

  useEffect(() => {
    onPagesChange?.(pages);
  }, [pages, onPagesChange]);

  async function addProcessed(blob, source) {
    const processed = await processPageBlob(blob, { autoDetect: true, autoRotate: true });
    setPages((current) => [...current, { id: crypto.randomUUID(), source, ...processed }]);
    setPdfBlob(null);
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl('');
  }

  async function scanDevice() {
    if (!scannerId) {
      toast.error('No USB or network scanner is connected. Use Upload PDF or image.');
      fileInput.current?.click();
      return;
    }
    setBusy('scan');
    try {
      const scanned = await scanFromDevice({ deviceId: scannerId, color: true, feeder: true, dpi: 300 });
      for (const page of scanned) {
        await addProcessed(base64ToBlob(page.data, page.mimeType), 'SCANNER');
      }
      toast.success(scanned.length === 1 ? 'Page scanned' : `${scanned.length} pages scanned`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy('');
    }
  }

  async function uploadFiles(fileList) {
    const files = [...(fileList || [])];
    for (const file of files) await addProcessed(file, 'UPLOAD');
    if (fileInput.current) fileInput.current.value = '';
    if (files.length) toast.success(files.length === 1 ? 'Page added' : `${files.length} pages added`);
  }

  function movePage(index, direction) {
    setPages((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setPdfBlob(null);
  }

  async function rotatePage(index) {
    const page = pages[index];
    if (!page || page.pdf) return;
    const processed = await processPageBlob(page.blob, { autoDetect: false, autoRotate: false, rotation: 90 });
    if (page.previewUrl) URL.revokeObjectURL(page.previewUrl);
    setPages((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...processed } : item)));
    setPdfBlob(null);
  }

  function deletePage(index) {
    setPages((current) => {
      const next = current.filter((_, itemIndex) => itemIndex !== index);
      if (current[index]?.previewUrl) URL.revokeObjectURL(current[index].previewUrl);
      return next;
    });
    setPdfBlob(null);
  }

  async function generatePdf() {
    if (!pages.length) {
      toast.error('Scan or upload at least one page');
      return null;
    }
    setBusy('pdf');
    try {
      const blob = await renderPdfFromPages(pages, { orientation: 'portrait' });
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      const url = URL.createObjectURL(blob);
      setPdfBlob(blob);
      setPdfUrl(url);
      toast.success('PDF generated');
      return { blob, pages };
    } catch (error) {
      toast.error(error.message || 'The PDF could not be generated');
      return null;
    } finally {
      setBusy('');
    }
  }

  function downloadPdf() {
    if (!pdfBlob) return;
    const link = document.createElement('a');
    link.href = pdfUrl;
    link.download = `${prefix}-form.pdf`;
    link.click();
  }

  useImperativeHandle(ref, () => ({
    pages,
    pdfBlob,
    generatePdf,
    hasPages: pages.length > 0,
  }), [pages, pdfBlob]);

  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="text-xl font-bold text-ink-900">{departmentLabel(departmentCode)} scanner</h2>
        <p className="text-base font-bold text-slate-600">Scan or upload the {prefix} paper form. This scanner stays in the {departmentLabel(departmentCode)} department.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Connected scanner">
          <SelectInput value={scannerId} onChange={(event) => setScannerId(event.target.value)}>
            <option value="">{scanners.length ? 'Choose a scanner' : 'No USB or network scanner found'}</option>
            {scanners.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.driver}</option>)}
          </SelectInput>
        </Field>
        <div className="flex flex-wrap items-end gap-2">
          <Button disabled={busy === 'scan'} onClick={scanDevice}><ScanLine size={18} /> Scan page</Button>
          <Button variant="secondary" onClick={() => fileInput.current?.click()}><Upload size={18} /> Upload PDF or image</Button>
          <input ref={fileInput} className="hidden" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,image/*" onChange={(event) => uploadFiles(event.target.files)} />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {pages.map((page, index) => (
          <article key={page.id} className="overflow-hidden rounded-2xl border border-slate-200">
            {page.pdf ? (
              <iframe title={`Page ${index + 1}`} src={page.previewUrl} className="h-56 w-full bg-slate-50" />
            ) : (
              <img src={page.previewUrl} alt={`Page ${index + 1}`} className="h-56 w-full bg-slate-50 object-contain" />
            )}
            <div className="flex flex-wrap gap-2 p-3">
              <Button size="sm" variant="secondary" onClick={() => movePage(index, -1)}>Up</Button>
              <Button size="sm" variant="secondary" onClick={() => movePage(index, 1)}>Down</Button>
              <Button size="sm" variant="secondary" onClick={() => rotatePage(index)}><RotateCw size={16} /> Rotate</Button>
              <Button size="sm" variant="danger" onClick={() => deletePage(index)}><Trash2 size={16} /> Delete</Button>
            </div>
          </article>
        ))}
      </div>
      {!pages.length && (
        <p className="rounded-2xl bg-slate-50 px-4 py-8 text-center text-base font-bold text-slate-500">
          Scan the paper form, or upload a PDF or photo of the filled {prefix} form.
        </p>
      )}
      {pdfUrl && <iframe title="Generated PDF" src={pdfUrl} className="h-[420px] w-full rounded-2xl border border-slate-200" />}
      {!hidePdfActions && (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy === 'pdf'} onClick={generatePdf}>Generate PDF</Button>
          {pdfBlob && <Button variant="secondary" onClick={downloadPdf}><Download size={18} /> Download PDF</Button>}
        </div>
      )}
    </section>
  );
});

export default ScannerStation;
