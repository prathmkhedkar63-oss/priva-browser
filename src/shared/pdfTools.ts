import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

export interface PdfMetadataInfo {
  pageCount: number;
  title: string;
  author: string;
  subject: string;
  creator: string;
  producer: string;
  keywords: string;
}

/**
 * Parses 1-based page range strings like "1-3, 5, 8-10" into sorted unique 0-based indices.
 */
export function parsePageRanges(spec: string, totalPages: number): number[] {
  if (totalPages <= 0) return [];
  const trimmed = spec.trim();
  if (!trimmed) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const indices = new Set<number>();
  for (const rawPart of trimmed.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (rangeMatch) {
      const a = Math.max(1, Math.min(totalPages, Number(rangeMatch[1])));
      const b = Math.max(1, Math.min(totalPages, Number(rangeMatch[2])));
      const [start, end] = a <= b ? [a, b] : [b, a];
      for (let p = start; p <= end; p++) indices.add(p - 1);
      continue;
    }
    if (/^\d+$/.test(part)) {
      const p = Number(part);
      if (p >= 1 && p <= totalPages) indices.add(p - 1);
    }
  }
  return Array.from(indices).sort((a, b) => a - b);
}

export async function inspectPdfMetadata(bytes: Uint8Array): Promise<PdfMetadataInfo> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return {
    pageCount: doc.getPageCount(),
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    keywords: doc.getKeywords() ?? '',
  };
}

export async function scrubPdfMetadata(bytes: Uint8Array): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const clean = await PDFDocument.create();
  const pages = await clean.copyPages(src, src.getPageIndices());
  pages.forEach((p) => clean.addPage(p));
  clean.setTitle('');
  clean.setAuthor('');
  clean.setSubject('');
  clean.setKeywords([]);
  clean.setCreator('');
  clean.setProducer('');
  const epoch = new Date(0);
  clean.setCreationDate(epoch);
  clean.setModificationDate(epoch);
  return clean.save();
}

export async function mergePdfBytes(files: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const fileBytes of files) {
    const src = await PDFDocument.load(fileBytes);
    const pages = await merged.copyPages(src, src.getPageIndices());
    pages.forEach((p) => merged.addPage(p));
  }
  return merged.save();
}

export async function extractPdfPages(bytes: Uint8Array, rangeSpec: string): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const indices = parsePageRanges(rangeSpec, src.getPageCount());
  if (indices.length === 0) {
    throw new Error('No valid pages matched that range.');
  }
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, indices);
  pages.forEach((p) => out.addPage(p));
  return out.save();
}

export async function rotateAndFilterPdf(
  bytes: Uint8Array,
  rotationsDegByIndex: Record<number, number>,
  deletedIndices: Set<number>
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const keepIndices = src.getPageIndices().filter((idx) => !deletedIndices.has(idx));
  if (keepIndices.length === 0) {
    throw new Error('Cannot remove all pages from a PDF.');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keepIndices);
  copied.forEach((page, pos) => {
    const origIdx = keepIndices[pos];
    const extraDeg = rotationsDegByIndex[origIdx] ?? 0;
    if (extraDeg !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + extraDeg) % 360));
    }
    out.addPage(page);
  });
  return out.save();
}

export async function imagesToPdfBytes(
  images: Array<{ bytes: Uint8Array; isPng: boolean }>
): Promise<Uint8Array> {
  if (images.length === 0) {
    throw new Error('Select at least one image.');
  }
  const doc = await PDFDocument.create();
  for (const item of images) {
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
  }
  return doc.save();
}

export async function stampPdfWatermarkAndNumbers(
  bytes: Uint8Array,
  watermarkText: string,
  addPageNumbers: boolean
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const total = pages.length;
  const cleanWm = watermarkText.trim();

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();
    if (cleanWm) {
      const fontSize = Math.max(20, Math.min(54, Math.round(width / 11)));
      const textWidth = font.widthOfTextAtSize(cleanWm, fontSize);
      page.drawText(cleanWm, {
        x: Math.max(24, (width - textWidth * 0.72) / 2),
        y: height / 2,
        size: fontSize,
        font,
        color: rgb(0.49, 0.23, 0.93),
        opacity: 0.22,
        rotate: degrees(35),
      });
    }
    if (addPageNumbers) {
      const label = `Page ${idx + 1} of ${total}`;
      const size = 10;
      const lw = font.widthOfTextAtSize(label, size);
      page.drawText(label, {
        x: (width - lw) / 2,
        y: 18,
        size,
        font,
        color: rgb(0.45, 0.45, 0.5),
      });
    }
  });

  return doc.save();
}

export async function stampSignatureOnPdf(
  bytes: Uint8Array,
  signaturePngBytes: Uint8Array,
  pageNumber1Based: number,
  placement: 'bottom-right' | 'bottom-left' | 'center' = 'bottom-right'
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  if (pages.length === 0) throw new Error('PDF has no pages.');
  const idx = Math.max(0, Math.min(pages.length - 1, Math.round(pageNumber1Based) - 1));
  const page = pages[idx];
  const sig = await doc.embedPng(signaturePngBytes);
  const { width, height } = page.getSize();
  const targetW = Math.min(180, width * 0.34);
  const targetH = targetW * (sig.height / Math.max(1, sig.width));

  let x = width - targetW - 36;
  let y = 36;
  if (placement === 'bottom-left') {
    x = 36;
    y = 36;
  } else if (placement === 'center') {
    x = (width - targetW) / 2;
    y = (height - targetH) / 2;
  }

  page.drawImage(sig, { x, y, width: targetW, height: targetH });
  return doc.save();
}
