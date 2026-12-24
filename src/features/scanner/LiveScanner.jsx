import { Camera, ScanLine } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/common/ui.jsx';

export default function LiveScanner({ busy = false, onCapture }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setReady(false);
  }

  async function startCamera() {
    stopCamera();
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser cannot open the scanner camera.');
      return;
    }
    const attempts = [
      { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
      { video: true, audio: false },
    ];
    let lastError = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setReady(true);
        return;
      } catch (err) {
        lastError = err;
      }
    }
    const denied = lastError?.name === 'NotAllowedError' || lastError?.name === 'PermissionDeniedError';
    setError(denied ? 'Allow the camera, then the live scanner will appear.' : 'The scanner camera is unavailable on this computer.');
  }

  useEffect(() => {
    startCamera();
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ready && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [ready]);

  async function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (blob) await onCapture(blob);
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl bg-slate-950 p-3">
        <video ref={videoRef} autoPlay playsInline muted className="h-[min(68vh,560px)] min-h-[320px] w-full rounded-xl bg-black object-contain" />
        {!ready && (
          <p className="px-3 py-6 text-center text-base font-bold text-slate-300">
            {error || 'Opening the live scanner…'}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!ready || busy} onClick={capture}><ScanLine size={18} /> Capture form</Button>
        {!ready && <Button type="button" variant="secondary" onClick={startCamera}><Camera size={18} /> Open scanner</Button>}
      </div>
    </div>
  );
}
