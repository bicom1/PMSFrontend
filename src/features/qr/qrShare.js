import QRCode from 'qrcode';

export function publicShareOrigin(scanOrigin) {
  const configured = String(import.meta.env.VITE_PUBLIC_APP_URL || '').replace(/\/$/, '');
  if (configured) return configured;
  return scanOrigin;
}

export async function buildScannerImage({ title, prefix, url }) {
  const qr = await QRCode.toDataURL(url, {
    width: 640,
    margin: 1,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
  const canvas = document.createElement('canvas');
  canvas.width = 840;
  canvas.height = 1120;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#07111f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ENFIELD ROYAL CLINICS', 420, 78);
  ctx.fillStyle = '#99f6e4';
  ctx.font = '700 22px sans-serif';
  ctx.fillText(`${prefix} SCAN CODE`, 420, 124);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 36px sans-serif';
  ctx.fillText(title, 420, 176);

  const image = await loadImage(qr);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 100, 220, 640, 640, 28);
  ctx.fill();
  ctx.drawImage(image, 140, 260, 560, 560);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 22px sans-serif';
  wrapText(ctx, 'Scan this code with a phone camera to open the patient form.', 420, 910, 700, 30);
  ctx.fillStyle = '#5eead4';
  ctx.font = '700 20px sans-serif';
  wrapText(ctx, url, 420, 990, 720, 28);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const filename = `${prefix.toLowerCase()}-form-scanner.png`;
  return { blob, filename, dataUrl: canvas.toDataURL('image/png') };
}

export function downloadBlob(blob, filename) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
}

export async function shareOnWhatsApp({ title, text, files = [] }) {
  const shareFiles = files.filter(Boolean);
  if (shareFiles.length && navigator.canShare?.({ files: shareFiles })) {
    await navigator.share({ title, text, files: shareFiles });
    return 'shared';
  }
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  return 'whatsapp';
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(/\s+/);
  let line = '';
  let offset = y;
  words.forEach((word, index) => {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, offset);
      line = word;
      offset += lineHeight;
    } else {
      line = next;
    }
    if (index === words.length - 1) ctx.fillText(line, x, offset);
  });
}
