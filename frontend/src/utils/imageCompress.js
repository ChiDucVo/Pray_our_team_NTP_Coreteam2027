const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];

export function estimateDataUrlKb(dataUrl) {
  const commaIdx = String(dataUrl).indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const bytes = Math.floor((base64.length * 3) / 4) - padding;
  return Math.max(1, Math.ceil(bytes / 1024));
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Tệp ảnh bị lỗi hoặc không đọc được.'));
    img.src = dataUrl;
  });
}

/**
 * Validate and compress static images (PNG/JPG/WEBP) client-side so they fit within maxKb.
 * Animated GIFs are preserved verbatim and strictly rejected if > maxKb.
 */
export async function prepareMediaWithinKbLimit(file, maxKb) {
  if (!file) throw new Error('Chưa chọn tệp hình ảnh.');
  const mime = String(file.type || '').toLowerCase();
  if (!ALLOWED_MIME_TYPES.includes(mime)) {
    throw new Error('Chỉ hỗ trợ ảnh định dạng PNG, JPG, WEBP hoặc GIF.');
  }

  const originalKb = Math.max(1, Math.ceil(file.size / 1024));
  const rawDataUrl = await readFileAsDataUrl(file);

  if (originalKb <= maxKb) {
    return {
      dataUrl: rawDataUrl,
      mimeType: mime,
      fileName: file.name || 'image',
      sizeKb: originalKb,
      originalKb,
      wasCompressed: false,
    };
  }

  if (mime === 'image/gif') {
    throw new Error(
      `Ảnh GIF động (${originalKb} KB) vượt quá giới hạn ${maxKb} KB. Vui lòng chọn GIF nhẹ hơn.`
    );
  }

  // Progressive Canvas compression for static images
  const img = await loadImage(rawDataUrl);
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  const maxDim = 1280;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error(`Ảnh (${originalKb} KB) vượt quá giới hạn ${maxKb} KB.`);
  }

  let bestUrl = '';
  let bestKb = Infinity;
  const scales = [1, 0.8, 0.65, 0.5];
  const qualities = [0.85, 0.72, 0.58, 0.45];

  for (const scale of scales) {
    const w = Math.max(120, Math.round(width * scale));
    const h = Math.max(120, Math.round(height * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    for (const q of qualities) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      const kb = estimateDataUrlKb(candidate);
      if (kb < bestKb) {
        bestKb = kb;
        bestUrl = candidate;
      }
      if (kb <= maxKb) {
        return {
          dataUrl: candidate,
          mimeType: 'image/jpeg',
          fileName: (file.name || 'image').replace(/\.[^.]+$/, '') + '.jpg',
          sizeKb: kb,
          originalKb,
          wasCompressed: true,
        };
      }
    }
  }

  throw new Error(
    `Ảnh quá nặng (sau khi nén vẫn còn ${bestKb} KB), vượt giới hạn tối đa ${maxKb} KB.`
  );
}
