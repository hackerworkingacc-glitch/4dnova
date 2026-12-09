export async function generateQrDataUrl(text: string): Promise<string> {
  const QRCode = await import('qrcode');
  return QRCode.toDataURL(text, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F1218',
      light: '#FFFFFF'
    }
  });
}

async function loadFileAsImageSource(file: File): Promise<{
  width: number;
  height: number;
  drawToCanvas: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(file);
    return {
      width: bmp.width,
      height: bmp.height,
      drawToCanvas: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h),
      cleanup: () => bmp.close()
    };
  }

  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image'));
    el.src = url;
  });

  return {
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    drawToCanvas: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
    cleanup: () => URL.revokeObjectURL(url)
  };
}

export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  let source: Awaited<ReturnType<typeof loadFileAsImageSource>>;
  let jsQR: (typeof import('jsqr'))['default'];
  try {
    const [jsqrMod, loadedSource] = await Promise.all([
      import('jsqr'),
      loadFileAsImageSource(file)
    ]);
    jsQR = jsqrMod.default;
    source = loadedSource;
  } catch {
    return null;
  }

  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    for (const maxDim of [1200, 1800]) {
      const scale = Math.min(1, maxDim / Math.max(source.width, source.height));
      const w = Math.max(1, Math.round(source.width * scale));
      const h = Math.max(1, Math.round(source.height * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      source.drawToCanvas(ctx, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const decoded = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (decoded?.data) return decoded.data;
    }

    return null;
  } finally {
    source.cleanup();
  }
}
