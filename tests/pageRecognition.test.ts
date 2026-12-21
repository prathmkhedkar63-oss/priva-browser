import { describe, expect, it } from 'vitest';
import {
  classifyDocumentAndSuggestName,
  computeHomography,
  detectDocumentCorners,
  orderQuadCorners,
} from '../src/shared/pageRecognition';

describe('pageRecognition (on-device ML/CV)', () => {
  it('orders arbitrary 2D points into [TL, TR, BR, BL]', () => {
    const ordered = orderQuadCorners([
      { x: 90, y: 120 },
      { x: 10, y: 12 },
      { x: 12, y: 118 },
      { x: 95, y: 10 },
    ]);
    expect(ordered).toEqual([
      { x: 10, y: 12 },
      { x: 95, y: 10 },
      { x: 90, y: 120 },
      { x: 12, y: 118 },
    ]);
  });

  it('detects outer bright document boundary against a dark background', () => {
    const w = 100;
    const h = 100;
    const rgba = new Uint8ClampedArray(w * h * 4);
    // Dark background (15) with bright white document rectangle [20..80, 15..85]
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const inside = x >= 20 && x <= 80 && y >= 15 && y <= 85;
        const val = inside ? 245 : 15;
        const off = (y * w + x) * 4;
        rgba[off] = rgba[off + 1] = rgba[off + 2] = val;
        rgba[off + 3] = 255;
      }
    }
    const [tl, tr, br, bl] = detectDocumentCorners(rgba, w, h);
    expect(tl.x).toBeGreaterThanOrEqual(18);
    expect(tl.x).toBeLessThanOrEqual(23);
    expect(tr.x).toBeGreaterThanOrEqual(77);
    expect(br.y).toBeGreaterThanOrEqual(82);
    expect(bl.y).toBeGreaterThanOrEqual(82);
  });

  it('computes an accurate planar homography matrix', () => {
    const quad: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }] = [
      { x: 10, y: 20 },
      { x: 110, y: 20 },
      { x: 110, y: 220 },
      { x: 10, y: 220 },
    ];
    const H = computeHomography(quad, [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 200 },
      { x: 0, y: 200 },
    ]);
    // Mapping (100, 200) -> (110, 220)
    const denom = H[6] * 100 + H[7] * 200 + H[8];
    const sx = (H[0] * 100 + H[1] * 200 + H[2]) / denom;
    const sy = (H[3] * 100 + H[4] * 200 + H[5]) / denom;
    expect(sx).toBeCloseTo(110, 3);
    expect(sy).toBeCloseTo(220, 3);
  });

  it('classifies OCR text and suggests clean document filenames', () => {
    expect(classifyDocumentAndSuggestName('TAX INVOICE #1024 Amount Due $50', 800, 1100, '2026-12-21')).toEqual({
      docType: 'Invoice',
      suggestedFilename: 'invoice-2026-12-21.pdf',
    });
    expect(classifyDocumentAndSuggestName('Republic Passport Identity Card', 900, 600, '2026-12-21')).toEqual({
      docType: 'ID Card',
      suggestedFilename: 'id-card-2026-12-21.pdf',
    });
  });
});
