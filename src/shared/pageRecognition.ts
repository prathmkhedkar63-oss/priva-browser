export interface Point2D {
  x: number;
  y: number;
}

export type ScanEnhancement = 'bw' | 'contrast' | 'color';

/**
 * Orders 4 arbitrary 2D points into [topLeft, topRight, bottomRight, bottomLeft].
 */
export function orderQuadCorners(points: Point2D[]): [Point2D, Point2D, Point2D, Point2D] {
  if (points.length !== 4) {
    throw new Error('Exactly 4 corner points are required.');
  }
  const sortedBySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
  const tl = sortedBySum[0];
  const br = sortedBySum[3];
  const sortedByDiff = [...points].sort((a, b) => a.y - a.x - (b.y - b.x));
  const tr = sortedByDiff[0];
  const bl = sortedByDiff[3];
  return [tl, tr, br, bl];
}

/**
 * Lightweight on-device computer-vision corner detector.
 * Downscales to <= 240px, computes Sobel gradient magnitude, and extracts the outer
 * 4-corner document boundary across quadrants with a clean inset fallback.
 */
export function detectDocumentCorners(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): [Point2D, Point2D, Point2D, Point2D] {
  const fallback: [Point2D, Point2D, Point2D, Point2D] = [
    { x: Math.round(width * 0.06), y: Math.round(height * 0.06) },
    { x: Math.round(width * 0.94), y: Math.round(height * 0.06) },
    { x: Math.round(width * 0.94), y: Math.round(height * 0.94) },
    { x: Math.round(width * 0.06), y: Math.round(height * 0.94) },
  ];
  if (width < 16 || height < 16) return fallback;

  const gray = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const off = i * 4;
    gray[i] = 0.299 * rgba[off] + 0.587 * rgba[off + 1] + 0.114 * rgba[off + 2];
  }

  const grad = new Float32Array(width * height);
  let sumGrad = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const gx =
        -gray[idx - width - 1] +
        gray[idx - width + 1] -
        2 * gray[idx - 1] +
        2 * gray[idx + 1] -
        gray[idx + width - 1] +
        gray[idx + width + 1];
      const gy =
        -gray[idx - width - 1] -
        2 * gray[idx - width] -
        gray[idx - width + 1] +
        gray[idx + width - 1] +
        2 * gray[idx + width] +
        gray[idx + width + 1];
      const mag = Math.hypot(gx, gy);
      grad[idx] = mag;
      sumGrad += mag;
      count += 1;
    }
  }

  const mean = count > 0 ? sumGrad / count : 0;
  const thresh = Math.max(42, mean * 2.1);

  let tl: Point2D | null = null;
  let tlScore = Infinity;
  let tr: Point2D | null = null;
  let trScore = Infinity;
  let br: Point2D | null = null;
  let brScore = Infinity;
  let bl: Point2D | null = null;
  let blScore = Infinity;

  const marginX = Math.max(2, Math.floor(width * 0.02));
  const marginY = Math.max(2, Math.floor(height * 0.02));

  for (let y = marginY; y < height - marginY; y++) {
    for (let x = marginX; x < width - marginX; x++) {
      if (grad[y * width + x] < thresh) continue;
      // Distance to each image corner
      const dTL = x + y;
      const dTR = width - 1 - x + y;
      const dBR = width - 1 - x + (height - 1 - y);
      const dBL = x + (height - 1 - y);
      if (dTL < tlScore) {
        tlScore = dTL;
        tl = { x, y };
      }
      if (dTR < trScore) {
        trScore = dTR;
        tr = { x, y };
      }
      if (dBR < brScore) {
        brScore = dBR;
        br = { x, y };
      }
      if (dBL < blScore) {
        blScore = dBL;
        bl = { x, y };
      }
    }
  }

  if (!tl || !tr || !br || !bl) return fallback;
  const area =
    0.5 *
    Math.abs(
      tl.x * tr.y -
        tr.x * tl.y +
        (tr.x * br.y - br.x * tr.y) +
        (br.x * bl.y - bl.x * br.y) +
        (bl.x * tl.y - tl.x * bl.y)
    );
  if (area < width * height * 0.12) return fallback;

  return orderQuadCorners([tl, tr, br, bl]);
}

/**
 * Solves a 3x3 planar homography mapping dst -> src (for inverse bilinear sampling).
 */
export function computeHomography(
  src: [Point2D, Point2D, Point2D, Point2D],
  dst: [Point2D, Point2D, Point2D, Point2D]
): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;
    A.push([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy]);
    b.push(sx);
    A.push([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy]);
    b.push(sy);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];

    const div = A[col][col] || 1e-9;
    for (let c = col; c < n; c++) A[col][c] /= div;
    b[col] /= div;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      for (let c = col; c < n; c++) A[r][c] -= factor * A[col][c];
      b[r] -= factor * b[col];
    }
  }

  return [...b, 1];
}

export function dewarpPerspective(
  srcCanvas: HTMLCanvasElement,
  corners: [Point2D, Point2D, Point2D, Point2D],
  enhancement: ScanEnhancement
): HTMLCanvasElement {
  const [tl, tr, br, bl] = orderQuadCorners(corners);
  const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
  const botW = Math.hypot(br.x - bl.x, br.y - bl.y);
  const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
  const rightH = Math.hypot(br.x - tr.x, br.y - tr.y);

  const outW = Math.max(120, Math.min(2000, Math.round(Math.max(topW, botW))));
  const outH = Math.max(120, Math.min(2400, Math.round(Math.max(leftH, rightH))));

  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) throw new Error('Source canvas unavailable');
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const srcData = srcCtx.getImageData(0, 0, sw, sh).data;

  const H = computeHomography([tl, tr, br, bl], [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 },
  ]);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('Output canvas unavailable');
  const outImg = outCtx.createImageData(outW, outH);
  const dst = outImg.data;

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const denom = H[6] * x + H[7] * y + H[8];
      const sx = (H[0] * x + H[1] * y + H[2]) / denom;
      const sy = (H[3] * x + H[4] * y + H[5]) / denom;
      const ix = Math.max(0, Math.min(sw - 1, Math.round(sx)));
      const iy = Math.max(0, Math.min(sh - 1, Math.round(sy)));
      const sOff = (iy * sw + ix) * 4;
      const dOff = (y * outW + x) * 4;

      const r = srcData[sOff];
      const g = srcData[sOff + 1];
      const b = srcData[sOff + 2];

      if (enhancement === 'bw') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const v = lum > 142 ? 255 : lum < 92 ? 0 : Math.min(255, Math.max(0, (lum - 92) * 5.1));
        dst[dOff] = dst[dOff + 1] = dst[dOff + 2] = v;
      } else if (enhancement === 'contrast') {
        dst[dOff] = Math.min(255, Math.max(0, Math.round((r - 128) * 1.28 + 132)));
        dst[dOff + 1] = Math.min(255, Math.max(0, Math.round((g - 128) * 1.28 + 132)));
        dst[dOff + 2] = Math.min(255, Math.max(0, Math.round((b - 128) * 1.28 + 132)));
      } else {
        dst[dOff] = r;
        dst[dOff + 1] = g;
        dst[dOff + 2] = b;
      }
      dst[dOff + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export function classifyDocumentAndSuggestName(
  ocrText: string,
  width: number,
  height: number,
  dateStr = new Date().toISOString().slice(0, 10)
): { docType: string; suggestedFilename: string } {
  const lower = ocrText.toLowerCase();
  if (/invoice|bill\s*to|amount\s*due|subtotal|gst|tax\s*invoice/.test(lower)) {
    return { docType: 'Invoice', suggestedFilename: `invoice-${dateStr}.pdf` };
  }
  if (/receipt|total\s*paid|thank\s*you\s*for\s*shopping|cashier|change\s*due/.test(lower)) {
    return { docType: 'Receipt', suggestedFilename: `receipt-${dateStr}.pdf` };
  }
  if (/passport|driver|license|identity|date\s*of\s*birth|national\s*id/.test(lower)) {
    return { docType: 'ID Card', suggestedFilename: `id-card-${dateStr}.pdf` };
  }
  if (/agreement|contract|hereby|signature|terms\s*and\s*conditions/.test(lower)) {
    return { docType: 'Contract', suggestedFilename: `contract-${dateStr}.pdf` };
  }
  if (width > height * 1.35 && height > 0) {
    return { docType: 'ID / Card', suggestedFilename: `card-scan-${dateStr}.pdf` };
  }
  if (ocrText.trim().length > 40) {
    return { docType: 'Document / Notes', suggestedFilename: `notes-${dateStr}.pdf` };
  }
  return { docType: 'Scanned Page', suggestedFilename: `scan-${dateStr}.pdf` };
}
