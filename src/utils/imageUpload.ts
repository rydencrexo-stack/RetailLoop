import { authFetch } from '../lib/firebase';

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_RAW_BYTES = 5 * 1024 * 1024; // 5MB input cap before resize

export async function processAndValidateLogo(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP logo image.');
  }
  if (file.size > MAX_RAW_BYTES) {
    throw new Error('Logo file is too large (max 5 MB).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  // Resize cleanly to max 320x320 so it fits well inside Firestore security bounds (<120KB)
  const compressedDataUrl = await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 256;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable for image processing.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      let out = canvas.toDataURL('image/webp', 0.85);
      if (out.length > 110000) {
        out = canvas.toDataURL('image/jpeg', 0.78);
      }
      if (out.length > 115000) {
        reject(new Error('Compressed logo still exceeds maximum allowed storage size.'));
        return;
      }
      resolve(out);
    };
    img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
    img.src = rawDataUrl;
  });

  // Server-side validation & MIME/size verification
  const res = await authFetch('/api/validate-logo', {
    method: 'POST',
    body: JSON.stringify({ dataUrl: compressedDataUrl }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    dataUrl?: string;
    error?: string;
  };
  if (!res.ok || !payload.dataUrl) {
    throw new Error(payload.error || 'Server rejected logo upload.');
  }
  return payload.dataUrl;
}
