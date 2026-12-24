const BRIDGE = 'http://127.0.0.1:17890';

async function bridgeFetch(path, options = {}) {
  let response;
  try {
    response = await fetch(`${BRIDGE}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
  } catch {
    const error = new Error('The clinic scan bridge is not running on this computer. Start it with npm run scan-bridge.');
    error.code = 'BRIDGE_OFFLINE';
    throw error;
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    throw new Error(payload.message || 'The local scanner request failed');
  }
  return payload.data;
}

export function bridgeHealth() {
  return bridgeFetch('/health');
}

export function listScanners() {
  return bridgeFetch('/scanners');
}

export function scanFromDevice(body) {
  return bridgeFetch('/scan', { method: 'POST', body: JSON.stringify(body) });
}

export function listPrinters() {
  return bridgeFetch('/printers');
}

export function printWithBridge(body) {
  return bridgeFetch('/print', { method: 'POST', body: JSON.stringify(body) });
}

export function base64ToBlob(data, mimeType) {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType || 'image/jpeg' });
}

export async function blobToBase64(blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  bytes.forEach((value) => { binary += String.fromCharCode(value); });
  return btoa(binary);
}
