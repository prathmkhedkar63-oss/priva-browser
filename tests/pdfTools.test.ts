import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  extractPdfPages,
  inspectPdfMetadata,
  mergePdfBytes,
  parsePageRanges,
  rotateAndFilterPdf,
  scrubPdfMetadata,
  stampPdfWatermarkAndNumbers,
} from '../src/shared/pdfTools';

async function createSamplePdf(pageCount: number, author = ''): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  if (author) {
    doc.setAuthor(author);
    doc.setTitle('Secret Draft');
    doc.setCreator('Test App');
  }
  for (let i = 0; i < pageCount; i++) {
    doc.addPage([400, 600]);
  }
  return doc.save();
}

describe('pdfTools', () => {
  it('parses 1-based page ranges safely into sorted 0-based indices', () => {
    expect(parsePageRanges('1-3, 5, 2', 6)).toEqual([0, 1, 2, 4]);
    expect(parsePageRanges('4-2, 99', 5)).toEqual([1, 2, 3]);
    expect(parsePageRanges('', 3)).toEqual([0, 1, 2]);
  });

  it('inspects and scrubs embedded PDF metadata', async () => {
    const raw = await createSamplePdf(2, 'Prathm');
    const before = await inspectPdfMetadata(raw);
    expect(before.pageCount).toBe(2);
    expect(before.author).toBe('Prathm');
    expect(before.title).toBe('Secret Draft');

    const scrubbed = await scrubPdfMetadata(raw);
    const after = await inspectPdfMetadata(scrubbed);
    expect(after.pageCount).toBe(2);
    expect(after.author).toBe('');
    expect(after.title).toBe('');
    expect(after.creator).toBe('');
  });

  it('merges, extracts, rotates, deletes, and stamps PDFs locally', async () => {
    const p1 = await createSamplePdf(2);
    const p2 = await createSamplePdf(3);

    const merged = await mergePdfBytes([p1, p2]);
    expect((await inspectPdfMetadata(merged)).pageCount).toBe(5);

    const extracted = await extractPdfPages(merged, '2-4');
    expect((await inspectPdfMetadata(extracted)).pageCount).toBe(3);

    const edited = await rotateAndFilterPdf(extracted, { 0: 90 }, new Set([2]));
    expect((await inspectPdfMetadata(edited)).pageCount).toBe(2);

    const stamped = await stampPdfWatermarkAndNumbers(edited, 'PRIVA', true);
    expect((await inspectPdfMetadata(stamped)).pageCount).toBe(2);
  });
});
