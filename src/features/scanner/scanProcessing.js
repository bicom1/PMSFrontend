function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The page image could not be read'));
    image.src = src;
  });
}

export async function blobToCanvas(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = await loadImageElement(url);
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth || image.width;
    canvas.height = image.naturalHeight || image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function canvasToBlob(canvas, type = 'image/jpeg', quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('The page could not be encoded'));
      else resolve(blob);
    }, type, quality);
  });
}

export function rotateCanvas(source, degrees) {
  const turns = ((degrees % 360) + 360) % 360;
  if (!turns) return source;
  const canvas = document.createElement('canvas');
  const swap = turns === 90 || turns === 270;
  canvas.width = swap ? source.height : source.width;
  canvas.height = swap ? source.width : source.height;
  const context = canvas.getContext('2d');
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((turns * Math.PI) / 180);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

function luminance(data, index) {
  return (data[index] * 0.299) + (data[index + 1] * 0.587) + (data[index + 2] * 0.114);
}

export function detectDocumentBounds(canvas) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const { width, height } = canvas;
  const image = context.getImageData(0, 0, width, height);
  const step = Math.max(2, Math.round(Math.min(width, height) / 400));
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let found = 0;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const value = luminance(image.data, ((y * width) + x) * 4);
      if (value > 168) {
        found += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const coverage = found / Math.max(1, (width / step) * (height / step));
  if (coverage < 0.12 || coverage > 0.97) {
    return { x: 0, y: 0, width, height, detected: false };
  }
  const pad = Math.round(Math.min(width, height) * 0.012);
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  return {
    x,
    y,
    width: Math.min(width - x, (maxX - minX) + (pad * 2)),
    height: Math.min(height - y, (maxY - minY) + (pad * 2)),
    detected: true,
  };
}

export function cropCanvas(source, bounds) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, bounds.width);
  canvas.height = Math.max(1, bounds.height);
  canvas.getContext('2d').drawImage(source, bounds.x, bounds.y, bounds.width, bounds.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function enhanceCanvas(source, { grayscale = false, contrast = 1.18, brightness = 8 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];
    r = ((r - 128) * contrast) + 128 + brightness;
    g = ((g - 128) * contrast) + 128 + brightness;
    b = ((b - 128) * contrast) + 128 + brightness;
    if (grayscale) {
      const y = (r * 0.299) + (g * 0.587) + (b * 0.114);
      r = y; g = y; b = y;
    }
    data[i] = Math.max(0, Math.min(255, r));
    data[i + 1] = Math.max(0, Math.min(255, g));
    data[i + 2] = Math.max(0, Math.min(255, b));
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

export async function processPageBlob(blob, options = {}) {
  if (blob.type === 'application/pdf') {
    return { blob, previewUrl: URL.createObjectURL(blob), width: 0, height: 0, pdf: true };
  }
  let canvas = await blobToCanvas(blob);
  if (options.autoDetect !== false) {
    const bounds = detectDocumentBounds(canvas);
    if (bounds.detected) canvas = cropCanvas(canvas, bounds);
  }
  if (canvas.width > canvas.height && options.autoRotate !== false) {
    canvas = rotateCanvas(canvas, 90);
  }
  if (options.rotation) canvas = rotateCanvas(canvas, options.rotation);
  canvas = enhanceCanvas(canvas, { grayscale: Boolean(options.grayscale) });
  const processed = await canvasToBlob(canvas, 'image/jpeg', 0.92);
  return {
    blob: processed,
    previewUrl: URL.createObjectURL(processed),
    width: canvas.width,
    height: canvas.height,
    pdf: false,
  };
}

export async function renderPdfFromPages(pages, { orientation = 'portrait' } = {}) {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const landscape = orientation === 'landscape';
  const pageWidth = landscape ? 841.89 : 595.28;
  const pageHeight = landscape ? 595.28 : 841.89;
  for (const page of pages) {
    if (page.blob.type === 'application/pdf') {
      const source = await PDFDocument.load(await page.blob.arrayBuffer());
      const copied = await pdf.copyPages(source, source.getPageIndices());
      copied.forEach((item) => pdf.addPage(item));
      continue;
    }
    let blob = page.blob;
    if (blob.type !== 'image/png' && blob.type !== 'image/jpeg') {
      const processed = await processPageBlob(blob, { autoDetect: false, autoRotate: false });
      blob = processed.blob;
      if (processed.previewUrl) URL.revokeObjectURL(processed.previewUrl);
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const image = blob.type === 'image/png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    const pdfPage = pdf.addPage([pageWidth, pageHeight]);
    const margin = 18;
    const maxWidth = pageWidth - (margin * 2);
    const maxHeight = pageHeight - (margin * 2);
    const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    pdfPage.drawImage(image, {
      x: (pageWidth - width) / 2,
      y: (pageHeight - height) / 2,
      width,
      height,
    });
  }
  const output = await pdf.save();
  return new Blob([output], { type: 'application/pdf' });
}
