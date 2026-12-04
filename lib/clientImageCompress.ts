/**
 * Client-side image resizer/compressor using the browser Canvas API.
 * Converts oversized images (> maxBytes) to JPEG with progressive dimension/quality
 * step-down so uploads stay under Vercel's 4.5MB request payload limit.
 */

interface DecodedSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageFile(file: File): Promise<DecodedSource | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to HTMLImageElement fallback
    }
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

function toJpegFileName(originalName: string): string {
  const withoutExt = originalName.replace(/\.[^/.]+$/, '');
  return `${withoutExt || 'photo'}.jpg`;
}

export async function compressImageToMaxBytes(file: File, maxBytes: number): Promise<File> {
  if (file.size <= maxBytes) {
    return file;
  }

  const decoded = await decodeImageFile(file);
  if (!decoded || decoded.width <= 0 || decoded.height <= 0) {
    return file;
  }

  const targetBytes = Math.floor(maxBytes * 0.95);
  const attempts: Array<{ maxDimension: number; quality: number }> = [
    { maxDimension: 2400, quality: 0.85 },
    { maxDimension: 2048, quality: 0.78 },
    { maxDimension: 1600, quality: 0.75 },
    { maxDimension: 1280, quality: 0.7 },
    { maxDimension: 1024, quality: 0.62 },
  ];

  const canvas = document.createElement('canvas');
  let bestBlob: Blob | null = null;

  try {
    for (const attempt of attempts) {
      let { width, height } = decoded;
      if (width > attempt.maxDimension || height > attempt.maxDimension) {
        if (width >= height) {
          height = Math.max(1, Math.round((height * attempt.maxDimension) / width));
          width = attempt.maxDimension;
        } else {
          width = Math.max(1, Math.round((width * attempt.maxDimension) / height));
          height = attempt.maxDimension;
        }
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) break;

      // Fill white background so transparent PNGs/WEBPs don't turn black when converted to JPEG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(decoded.source, 0, 0, width, height);

      const blob = await canvasToJpegBlob(canvas, attempt.quality);
      if (!blob) continue;

      if (!bestBlob || blob.size < bestBlob.size) {
        bestBlob = blob;
      }

      if (blob.size <= targetBytes) {
        break;
      }
    }
  } finally {
    decoded.cleanup();
  }

  if (bestBlob && bestBlob.size < file.size) {
    return new File([bestBlob], toJpegFileName(file.name), {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  }

  return file;
}
