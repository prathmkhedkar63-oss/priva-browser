import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts } from 'pdf-lib';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export type CompressionPreset = 'high' | 'balanced' | 'compact';

export interface PdfThumbnailItem {
  pageIndex: number;
  dataUrl: string;
}

export async function renderPdfThumbnails(
  bytes: Uint8Array,
  maxPages = 24,
  scale = 0.32
): Promise<PdfThumbnailItem[]> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const total = Math.min(pdf.numPages, maxPages);
  const items: PdfThumbnailItem[] = [];

  try {
    for (let i = 1; i <= total; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        items.push({ pageIndex: i - 1, dataUrl: canvas.toDataURL('image/jpeg', 0.72) });
      }
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
    return items;
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

export async function compressPdfBytes(
  bytes: Uint8Array,
  preset: CompressionPreset
): Promise<{ bytes: Uint8Array; originalSize: number; compressedSize: number }> {
  const config =
    preset === 'compact'
      ? { scale: 1.0, quality: 0.55 }
      : preset === 'balanced'
      ? { scale: 1.35, quality: 0.72 }
      : { scale: 1.75, quality: 0.85 };

  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const out = await PDFDocument.create();

  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const baseVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: config.scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        page.cleanup();
        continue;
      }

      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      const blob = await new Promise<Blob | null>((res) =>
        canvas.toBlob(res, 'image/jpeg', config.quality)
      );
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
      if (!blob) continue;
      const jpgBytes = new Uint8Array(await blob.arrayBuffer());
      const embedded = await out.embedJpg(jpgBytes);
      const outPage = out.addPage([baseVp.width, baseVp.height]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseVp.width,
        height: baseVp.height,
      });
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }

    const saved = await out.save();
    return {
      bytes: saved,
      originalSize: bytes.byteLength,
      compressedSize: saved.byteLength,
    };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

export async function recognizeBatchOffline(
  imageUrls: string[],
  onProgress?: (pageIndex: number, total: number) => void
): Promise<string[]> {
  if (imageUrls.length === 0) return [];
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  const results: string[] = [];
  try {
    for (let i = 0; i < imageUrls.length; i++) {
      onProgress?.(i, imageUrls.length);
      const {
        data: { text },
      } = await worker.recognize(imageUrls[i]);
      results.push(text.trim());
    }
    return results;
  } finally {
    await worker.terminate();
  }
}

export async function recognizeTextOffline(imageUrl: string): Promise<string> {
  const [text] = await recognizeBatchOffline([imageUrl]);
  return text ?? '';
}

export async function buildSearchablePdf(
  pages: Array<{ bytes: Uint8Array; isPng: boolean; ocrText?: string }>
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const item of pages) {
    const embedded = item.isPng
      ? await doc.embedPng(item.bytes)
      : await doc.embedJpg(item.bytes);
    const page = doc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: embedded.width,
      height: embedded.height,
    });

    const text = (item.ocrText ?? '').trim();
    if (text) {
      const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 60);
      const step = Math.max(12, Math.floor((embedded.height - 40) / Math.max(1, lines.length)));
      lines.forEach((line, idx) => {
        const cleanLine = line.replace(/[^\x20-\x7E]/g, ' ').trim();
        if (!cleanLine) return;
        page.drawText(cleanLine.slice(0, 120), {
          x: 20,
          y: Math.max(16, embedded.height - 28 - idx * step),
          size: 9,
          font,
          opacity: 0,
        });
      });
    }
  }
  return doc.save();
}
