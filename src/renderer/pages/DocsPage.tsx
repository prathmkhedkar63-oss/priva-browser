import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  EyeOff,
  FileImage,
  FileText,
  Layers,
  Lock,
  Minimize2,
  PenTool,
  Printer,
  RotateCw,
  ScanLine,
  Scissors,
  Share2,
  ShieldCheck,
  Sparkles,
  Stamp,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { isPrivaNativeAvailable, PrivaNativeBrowser } from '../../mobile/privaNativeBrowser';
import { decryptPrivaPayload, encryptPrivaPayload } from '../../shared/cryptoBackup';
import {
  classifyDocumentAndSuggestName,
  detectDocumentCorners,
  dewarpPerspective,
  type Point2D,
  type ScanEnhancement,
} from '../../shared/pageRecognition';
import {
  buildSearchablePdf,
  compressPdfBytes,
  recognizeBatchOffline,
  renderPdfThumbnails,
  type CompressionPreset,
  type PdfThumbnailItem,
} from '../utils/pdfClientTools';
import {
  extractPdfPages,
  imagesToPdfBytes,
  inspectPdfMetadata,
  mergePdfBytes,
  rotateAndFilterPdf,
  scrubPdfMetadata,
  stampPdfWatermarkAndNumbers,
  stampSignatureOnPdf,
  type PdfMetadataInfo,
} from '../../shared/pdfTools';

export type DocsToolId =
  | 'scan'
  | 'scrub'
  | 'merge'
  | 'split'
  | 'organize'
  | 'img2pdf'
  | 'compress'
  | 'sign'
  | 'watermark'
  | 'protect'
  | 'reader';

export interface DocsPageProps {
  initialTool?: DocsToolId;
  activeUrl?: string;
}

interface QueuedPdf {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}

interface QueuedImage {
  id: string;
  name: string;
  bytes: Uint8Array;
  isPng: boolean;
  previewUrl: string;
  ocrText?: string;
}

interface PendingCrop {
  name: string;
  canvas: HTMLCanvasElement;
  corners: [Point2D, Point2D, Point2D, Point2D];
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function saveExportedBytes(bytes: Uint8Array, rawName: string, mime = 'application/pdf'): Promise<boolean> {
  const filename = (rawName.trim() || 'document.pdf').replace(/[\\/:*?"<>|]/g, '_');
  const finalName =
    filename.toLowerCase().endsWith('.pdf') || mime !== 'application/pdf'
      ? filename
      : `${filename}.pdf`;
  if (isPrivaNativeAvailable()) {
    const res = await PrivaNativeBrowser.saveFileWithPicker({
      filename: finalName,
      mimeType: mime,
      base64Data: uint8ToBase64(bytes),
    });
    return res.saved;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = finalName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

const MAX_IMAGE_DIM = 2400;
const SHRINK_ABOVE_BYTES = 1_500_000;

async function fileToImagePayload(file: File): Promise<{ bytes: Uint8Array; isPng: boolean }> {
  const mime = file.type.toLowerCase();
  const isPng = mime === 'image/png';
  const isJpeg = mime === 'image/jpeg' || mime === 'image/jpg';
  // Small PNG/JPEG: embed as-is (no re-encode, no quality loss).
  if ((isPng || isJpeg) && file.size <= SHRINK_ABOVE_BYTES) {
    return { bytes: new Uint8Array(await file.arrayBuffer()), isPng };
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    if (isPng || isJpeg) return { bytes: new Uint8Array(await file.arrayBuffer()), isPng };
    throw new Error('Unsupported image format');
  }
  try {
    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(bitmap.width, bitmap.height, 1));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(bitmap, 0, 0, w, h);
    const keepPng = isPng && scale < 1;
    const blob = await new Promise<Blob | null>((res) =>
      canvas.toBlob(res, keepPng ? 'image/png' : 'image/jpeg', 0.86)
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) throw new Error('Failed to convert image');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), isPng: keepPng };
  } finally {
    bitmap.close();
  }
}

async function loadScaledCanvas(file: File, maxDim = 1400): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unsupported image format'));
      el.src = url;
    });
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 600) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const DocsPage: React.FC<DocsPageProps> = ({ initialTool, activeUrl }) => {
  const resolvedInitial = useMemo<DocsToolId>(() => {
    if (initialTool) return initialTool;
    const raw = activeUrl ?? (typeof window !== 'undefined' ? window.location.href : '');
    const match = /[?&]tool=(scan|scrub|merge|split|organize|img2pdf|compress|sign|watermark|reader)/.exec(raw);
    if (match) return match[1] as DocsToolId;
    return 'scan';
  }, [initialTool, activeUrl]);

  const [tool, setTool] = useState<DocsToolId>(resolvedInitial);
  useEffect(() => {
    setTool(resolvedInitial);
  }, [resolvedInitial]);

  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [lastExport, setLastExport] = useState<{ name: string; bytes: Uint8Array; mime: string } | null>(null);
  const [protectPass, setProtectPass] = useState('');

  // Single-PDF state (scrub, split, organize, compress, watermark)
  const [singleName, setSingleName] = useState('');
  const [singleBytes, setSingleBytes] = useState<Uint8Array | null>(null);
  const [meta, setMeta] = useState<PdfMetadataInfo | null>(null);
  const [thumbs, setThumbs] = useState<PdfThumbnailItem[]>([]);
  const [rangeSpec, setRangeSpec] = useState('1-2');
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [deletedPages, setDeletedPages] = useState<Set<number>>(new Set());
  const [compressionPreset, setCompressionPreset] = useState<CompressionPreset>('balanced');
  const [compressionResult, setCompressionResult] = useState<string | null>(null);
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [addPageNums, setAddPageNums] = useState(true);
  const [signPageNum, setSignPageNum] = useState(1);
  const [signPlacement, setSignPlacement] = useState<'bottom-right' | 'bottom-left' | 'center'>('bottom-right');
  const [isDrawingSig, setIsDrawingSig] = useState(false);
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Merge, Images, Scanner & OCR state
  const [mergeList, setMergeList] = useState<QueuedPdf[]>([]);
  const [imageList, setImageList] = useState<QueuedImage[]>([]);
  const [scanList, setScanList] = useState<QueuedImage[]>([]);
  const [scanFilter, setScanFilter] = useState<ScanEnhancement>('bw');
  const [pendingCrop, setPendingCrop] = useState<PendingCrop | null>(null);
  const [draggingCorner, setDraggingCorner] = useState<number | null>(null);
  const [detectedDocType, setDetectedDocType] = useState<string | null>(null);
  const [ocrTextPreview, setOcrTextPreview] = useState('');
  const [outputName, setOutputName] = useState('priva-document.pdf');
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Doc reader state
  const [docName, setDocName] = useState('');
  const [docText, setDocText] = useState('');

  const tools: Array<{ id: DocsToolId; label: string; icon: React.ReactNode }> = [
    { id: 'scan', label: 'PDF Scanner', icon: <ScanLine className="w-3.5 h-3.5" /> },
    { id: 'scrub', label: 'Scrub Metadata', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'merge', label: 'Merge PDFs', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'split', label: 'Split / Extract', icon: <Scissors className="w-3.5 h-3.5" /> },
    { id: 'organize', label: 'Rotate & Edit', icon: <RotateCw className="w-3.5 h-3.5" /> },
    { id: 'img2pdf', label: 'Images → PDF', icon: <FileImage className="w-3.5 h-3.5" /> },
    { id: 'compress', label: 'Compress PDF', icon: <Minimize2 className="w-3.5 h-3.5" /> },
    { id: 'sign', label: 'Sign PDF', icon: <PenTool className="w-3.5 h-3.5" /> },
    { id: 'watermark', label: 'Watermark', icon: <Stamp className="w-3.5 h-3.5" /> },
    { id: 'protect', label: 'Lock / Unlock', icon: <Lock className="w-3.5 h-3.5" /> },
    { id: 'reader', label: 'Doc Reader', icon: <FileText className="w-3.5 h-3.5" /> },
  ];

  const notifyOk = (text: string) => setStatus({ kind: 'ok', text });
  const notifyErr = (err: unknown) =>
    setStatus({ kind: 'err', text: err instanceof Error ? err.message : 'Operation failed' });

  const imageListRef = useRef(imageList);
  imageListRef.current = imageList;
  const scanListRef = useRef(scanList);
  scanListRef.current = scanList;

  useEffect(() => {
    return () => {
      imageListRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      scanListRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  // Draw interactive edge-detection overlay onto cropCanvasRef
  useEffect(() => {
    if (!pendingCrop || !cropCanvasRef.current) return;
    const target = cropCanvasRef.current;
    const src = pendingCrop.canvas;
    target.width = src.width;
    target.height = src.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(src, 0, 0);

    const pts = pendingCrop.corners;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--priva-accent').trim() || '#E65562';
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(3, Math.round(src.width / 180));
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.globalAlpha = 0.16;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();

    const r = Math.max(10, Math.round(src.width / 55));
    pts.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#FAFAFA';
      ctx.stroke();
    });
    ctx.restore();
  }, [pendingCrop]);

  const handleLoadSinglePdf = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setStatus(null);
    setCompressionResult(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const info = await inspectPdfMetadata(bytes);
      setSingleName(file.name);
      setSingleBytes(bytes);
      setMeta(info);
      setRotations({});
      setDeletedPages(new Set());
      setRangeSpec(info.pageCount > 1 ? `1-${Math.min(2, info.pageCount)}` : '1');
      setOutputName(file.name.replace(/\.pdf$/i, '') + '-priva.pdf');
      notifyOk(`Loaded ${file.name} (${info.pageCount} pages) locally.`);
      void renderPdfThumbnails(bytes, 24, 0.3)
        .then(setThumbs)
        .catch(() => setThumbs([]));
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleScrub = async () => {
    if (!singleBytes) return;
    setBusy(true);
    try {
      const cleaned = await scrubPdfMetadata(singleBytes);
      const saved = await saveExportedBytes(cleaned, outputName);
      setMeta(await inspectPdfMetadata(cleaned));
      if (saved) notifyOk(`Metadata scrubbed & saved ${outputName}.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleAddMergeFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      const added: QueuedPdf[] = [];
      for (const f of Array.from(files)) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const info = await inspectPdfMetadata(bytes);
        added.push({
          id: `${Date.now()}-${Math.random()}`,
          name: f.name,
          bytes,
          pageCount: info.pageCount,
        });
      }
      setMergeList((prev) => [...prev, ...added]);
      notifyOk(`Added ${added.length} PDF(s) to merge queue.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleMergeExport = async () => {
    if (mergeList.length < 2) {
      notifyErr(new Error('Add at least 2 PDF files to merge.'));
      return;
    }
    setBusy(true);
    try {
      const merged = await mergePdfBytes(mergeList.map((m) => m.bytes));
      const saved = await saveExportedBytes(merged, outputName);
      if (saved) notifyOk(`Merged PDF saved as ${outputName}.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleSplitExport = async () => {
    if (!singleBytes) return;
    setBusy(true);
    try {
      const out = await extractPdfPages(singleBytes, rangeSpec);
      const saved = await saveExportedBytes(out, outputName);
      if (saved) notifyOk(`Extracted pages (${rangeSpec}) to ${outputName}.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleOrganizeExport = async () => {
    if (!singleBytes) return;
    setBusy(true);
    try {
      const out = await rotateAndFilterPdf(singleBytes, rotations, deletedPages);
      const saved = await saveExportedBytes(out, outputName);
      if (saved) notifyOk(`Saved edited PDF as ${outputName}.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleCompressExport = async () => {
    if (!singleBytes) return;
    setBusy(true);
    try {
      const raw = await compressPdfBytes(singleBytes, compressionPreset);
      const res =
        raw.compressedSize >= raw.originalSize
          ? { bytes: singleBytes, originalSize: raw.originalSize, compressedSize: raw.originalSize }
          : raw;
      const savedPct = Math.max(
        0,
        Math.round(((res.originalSize - res.compressedSize) / Math.max(1, res.originalSize)) * 100)
      );
      setCompressionResult(
        savedPct === 0
          ? `${formatBytes(res.originalSize)}: already optimized, kept original`
          : `${formatBytes(res.originalSize)} → ${formatBytes(res.compressedSize)} (${savedPct}% smaller)`
      );
      const saved = await saveExportedBytes(res.bytes, outputName);
      if (saved) notifyOk(`Compressed PDF saved (${savedPct}% smaller).`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleAddImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      const added: QueuedImage[] = [];
      for (const f of Array.from(files)) {
        const payload = await fileToImagePayload(f);
        const previewBlob = new Blob([payload.bytes as BlobPart], {
          type: payload.isPng ? 'image/png' : 'image/jpeg',
        });
        added.push({
          id: `${Date.now()}-${Math.random()}`,
          name: f.name,
          bytes: payload.bytes,
          isPng: payload.isPng,
          previewUrl: URL.createObjectURL(previewBlob),
        });
      }
      setImageList((prev) => [...prev, ...added]);
      notifyOk(`Ready to convert ${added.length} image(s) to PDF.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleImagesToPdfExport = async () => {
    setBusy(true);
    try {
      const out = await imagesToPdfBytes(imageList.map((i) => ({ bytes: i.bytes, isPng: i.isPng })));
      const saved = await saveExportedBytes(out, outputName);
      if (saved) notifyOk(`Images converted & saved as ${outputName}.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  // ML/CV Document Edge Detection entry
  const handlePickScanFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setStatus(null);
    try {
      const first = files[0];
      const canvas = await loadScaledCanvas(first, 1400);
      // Downscale copy for fast edge detection
      const detW = Math.min(240, canvas.width);
      const detH = Math.max(1, Math.round((canvas.height / canvas.width) * detW));
      const detCanvas = document.createElement('canvas');
      detCanvas.width = detW;
      detCanvas.height = detH;
      const dCtx = detCanvas.getContext('2d');
      if (!dCtx) throw new Error('Canvas unavailable');
      dCtx.drawImage(canvas, 0, 0, detW, detH);
      const rawCorners = detectDocumentCorners(
        dCtx.getImageData(0, 0, detW, detH).data,
        detW,
        detH
      );
      const sx = canvas.width / detW;
      const sy = canvas.height / detH;
      const scaledCorners: [Point2D, Point2D, Point2D, Point2D] = [
        { x: Math.round(rawCorners[0].x * sx), y: Math.round(rawCorners[0].y * sy) },
        { x: Math.round(rawCorners[1].x * sx), y: Math.round(rawCorners[1].y * sy) },
        { x: Math.round(rawCorners[2].x * sx), y: Math.round(rawCorners[2].y * sy) },
        { x: Math.round(rawCorners[3].x * sx), y: Math.round(rawCorners[3].y * sy) },
      ];
      setPendingCrop({ name: first.name, canvas, corners: scaledCorners });
      notifyOk('Page edges detected. Adjust corners if needed, then tap Dewarp & Add Page.');
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDewarp = async () => {
    if (!pendingCrop) return;
    setBusy(true);
    try {
      const warped = dewarpPerspective(pendingCrop.canvas, pendingCrop.corners, scanFilter);
      const blob = await new Promise<Blob | null>((res) => warped.toBlob(res, 'image/jpeg', 0.88));
      if (!blob) throw new Error('Failed to encode dewarped page');
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const previewUrl = URL.createObjectURL(blob);
      const newPage: QueuedImage = {
        id: `${Date.now()}-${Math.random()}`,
        name: pendingCrop.name,
        bytes,
        isPng: false,
        previewUrl,
      };
      setScanList((prev) => [...prev, newPage]);
      const cls = classifyDocumentAndSuggestName('', warped.width, warped.height);
      setDetectedDocType(cls.docType);
      setOutputName(cls.suggestedFilename);
      setPendingCrop(null);
      notifyOk('Page flattened & added to scan queue.');
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleRunOfflineOcr = async () => {
    if (scanList.length === 0) return;
    setBusy(true);
    try {
      const ocrResults = await recognizeBatchOffline(
        scanList.map((s) => s.previewUrl),
        (i, total) => notifyOk(`Running offline OCR on page ${i + 1}/${total}...`)
      );
      const updated = scanList.map((item, idx) => ({
        ...item,
        ocrText: ocrResults[idx] ?? '',
      }));
      const texts = ocrResults.filter(Boolean);
      setScanList(updated);
      const combined = texts.join('\n\n');
      setOcrTextPreview(combined);
      const cls = classifyDocumentAndSuggestName(combined, 1000, 1400);
      setDetectedDocType(cls.docType);
      setOutputName(cls.suggestedFilename);
      notifyOk(`Offline OCR complete — classified as ${cls.docType}.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleScanExport = async () => {
    setBusy(true);
    try {
      const out = await buildSearchablePdf(
        scanList.map((s) => ({ bytes: s.bytes, isPng: s.isPng, ocrText: s.ocrText }))
      );
      const saved = await saveExportedBytes(out, outputName);
      if (saved) notifyOk(`Saved scanned PDF as ${outputName}.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleWatermarkExport = async () => {
    if (!singleBytes) return;
    setBusy(true);
    try {
      const out = await stampPdfWatermarkAndNumbers(singleBytes, watermarkText, addPageNums);
      const saved = await saveExportedBytes(out, outputName);
      if (saved) notifyOk(`Stamped & saved ${outputName}.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleSignatureDraw = (clientX: number, clientY: number, move: boolean) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#18181B';
    if (!move) {
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  const handleClearSignature = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleSignExport = async () => {
    if (!singleBytes || !sigCanvasRef.current) return;
    setBusy(true);
    try {
      const blob = await new Promise<Blob | null>((res) =>
        sigCanvasRef.current?.toBlob(res, 'image/png')
      );
      if (!blob) throw new Error('Draw a signature first.');
      const sigBytes = new Uint8Array(await blob.arrayBuffer());
      const out = await stampSignatureOnPdf(singleBytes, sigBytes, signPageNum, signPlacement);
      const saved = await saveExportedBytes(out, outputName);
      if (saved) notifyOk(`Signed PDF saved as ${outputName}.`);
    } catch (e) {
      notifyErr(e);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadDocument = async (file: File | undefined) => {
    if (!file) return;
    setDocName(file.name);
    setDocText(await file.text());
    notifyOk(`Loaded ${file.name} in offline reader.`);
  };

  const updateCornerPointer = (clientX: number, clientY: number, isStart: boolean) => {
    if (!pendingCrop || !cropCanvasRef.current) return;
    const rect = cropCanvasRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(pendingCrop.canvas.width, ((clientX - rect.left) / rect.width) * pendingCrop.canvas.width));
    const y = Math.max(0, Math.min(pendingCrop.canvas.height, ((clientY - rect.top) / rect.height) * pendingCrop.canvas.height));
    if (isStart) {
      let best = 0;
      let bestDist = Infinity;
      pendingCrop.corners.forEach((c, idx) => {
        const d = Math.hypot(c.x - x, c.y - y);
        if (d < bestDist) {
          bestDist = d;
          best = idx;
        }
      });
      setDraggingCorner(best);
      return;
    }
    if (draggingCorner === null) return;
    setPendingCrop((prev) => {
      if (!prev) return null;
      const next = [...prev.corners] as [Point2D, Point2D, Point2D, Point2D];
      next[draggingCorner] = { x: Math.round(x), y: Math.round(y) };
      return { ...prev, corners: next };
    });
  };

  const renderOutputNameField = () => (
    <div className="flex items-center gap-2">
      <label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--priva-text-muted)] shrink-0">
        Save As
      </label>
      <input
        type="text"
        value={outputName}
        onChange={(e) => setOutputName(e.target.value)}
        placeholder="document.pdf"
        className="flex-1 min-w-0 px-3 py-1.5 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
      />
    </div>
  );

  const renderSinglePdfPicker = () => (
    <label className="priva-glass-card flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-dashed border-2 border-purple-500/35 hover:border-purple-400/70 cursor-pointer transition-colors text-center">
      <Upload className="w-6 h-6 text-purple-400" />
      <span className="text-xs font-semibold">
        {singleName ? `Selected: ${singleName} (${meta?.pageCount ?? 0} pages)` : 'Choose a PDF file (processed 100% locally)'}
      </span>
      <span className="text-[11px] text-[var(--priva-text-muted)]">
        Files never leave your device
      </span>
      <input
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => void handleLoadSinglePdf(e.target.files?.[0])}
      />
    </label>
  );

  return (
    <div className="h-full w-full overflow-y-auto bg-[var(--priva-bg)] text-[var(--priva-text)] p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-600/20 border border-purple-500/35 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold">PRIVA Docs &amp; PDF Studio</h1>
              <p className="text-xs text-[var(--priva-text-muted)]">
                On-device ML page recognition, offline OCR &amp; PDF tools
              </p>
            </div>
          </div>

          <span className="priva-glass inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium text-emerald-400">
            <EyeOff className="w-3 h-3" />
            100% Offline
          </span>
        </div>

        {/* Floating Obsidian Glass Tool Pill Bar */}
        <div className="priva-glass-pill flex items-center gap-1 p-1.5 rounded-2xl overflow-x-auto no-scrollbar">
          {tools.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTool(item.id);
                setStatus(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
                tool === item.id
                  ? 'bg-[#0A84FF] text-white shadow-sm'
                  : 'text-[var(--priva-text-muted)] hover:text-[var(--priva-text)]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {status && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl text-xs border ${
              status.kind === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{status.text}</span>
            </div>
            {lastExport && status.kind === 'ok' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const copy = new Uint8Array(lastExport.bytes.byteLength);
                    copy.set(lastExport.bytes);
                    const file = new File([copy.buffer], lastExport.name, { type: lastExport.mime });
                    if (navigator.share) {
                      void navigator.share({ title: lastExport.name, files: [file] }).catch(() => {});
                    } else {
                      void saveExportedBytes(lastExport.bytes, lastExport.name, lastExport.mime);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600/30 border border-purple-500/40 text-purple-200 text-[11px] font-semibold"
                >
                  <Share2 className="w-3 h-3" />
                  Share
                </button>
                <button
                  type="button"
                  onClick={() => void saveExportedBytes(lastExport.bytes, lastExport.name, lastExport.mime)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--priva-surface)] border border-[var(--priva-border)] text-[11px] font-medium"
                >
                  <Download className="w-3 h-3" />
                  Save Copy
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tool 0: ML PDF Scanner (Edge Detection + Perspective Dewarp + Offline OCR) */}
        {tool === 'scan' && (
          <div className="space-y-4">
            <div className="priva-glass-card p-4 rounded-2xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold">Scan Enhancement Filter</span>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'bw', label: 'Crisp B&W' },
                      { id: 'contrast', label: 'High Contrast' },
                      { id: 'color', label: 'Original Color' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setScanFilter(f.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                        scanFilter === f.id
                          ? 'bg-[#0A84FF] text-white'
                          : 'bg-[var(--priva-bg)] border border-[var(--priva-border)] text-[var(--priva-text-muted)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-purple-500/40 hover:border-purple-400 cursor-pointer text-xs font-semibold">
                  <ScanLine className="w-4 h-4 text-purple-400" />
                  <span>Scan with Camera (Auto-Edge)</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => void handlePickScanFile(e.target.files)}
                  />
                </label>
                <label className="flex items-center justify-center gap-2 p-4 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60 hover:border-purple-400/50 cursor-pointer text-xs font-semibold">
                  <Upload className="w-4 h-4 text-purple-400" />
                  <span>Pick Photo for Edge Detection</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handlePickScanFile(e.target.files)}
                  />
                </label>
              </div>
            </div>

            {/* Interactive 4-Corner Perspective Cropper */}
            {pendingCrop && (
              <div className="priva-glass-card p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">Drag corners to adjust page boundary</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingCrop(null)}
                      className="px-3 py-1.5 rounded-xl text-xs border border-[var(--priva-border)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirmDewarp()}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#0A84FF] text-white"
                    >
                      Dewarp &amp; Add Page
                    </button>
                  </div>
                </div>
                <canvas
                  ref={cropCanvasRef}
                  onPointerDown={(e) => updateCornerPointer(e.clientX, e.clientY, true)}
                  onPointerMove={(e) => updateCornerPointer(e.clientX, e.clientY, false)}
                  onPointerUp={() => setDraggingCorner(null)}
                  onPointerLeave={() => setDraggingCorner(null)}
                  className="w-full max-h-[52vh] object-contain rounded-xl border border-[var(--priva-border)] touch-none cursor-crosshair"
                />
              </div>
            )}

            {scanList.length > 0 && (
              <div className="priva-glass-card p-4 rounded-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold">{scanList.length} Scanned Page(s)</span>
                    {detectedDocType && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-600/20 text-purple-300 border border-purple-500/30">
                        {detectedDocType}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRunOfflineOcr()}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-purple-600/20 text-purple-300 border border-purple-500/35 disabled:opacity-50"
                  >
                    Run Offline OCR &amp; Smart Name
                  </button>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {scanList.map((page, idx) => (
                    <div key={page.id} className="relative rounded-xl overflow-hidden border border-[var(--priva-border)] aspect-[3/4] bg-black/30">
                      <img src={page.previewUrl} alt={`Page ${idx + 1}`} className="w-full h-full object-cover" />
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-white">
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          URL.revokeObjectURL(page.previewUrl);
                          setScanList((prev) => prev.filter((x) => x.id !== page.id));
                        }}
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setScanList((prev) => {
                              const next = [...prev];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              return next;
                            })
                          }
                          aria-label="Move page earlier"
                          className="absolute bottom-1 right-7 p-1 rounded-full bg-black/70 text-white"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                      )}
                      {idx < scanList.length - 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setScanList((prev) => {
                              const next = [...prev];
                              [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                              return next;
                            })
                          }
                          aria-label="Move page later"
                          className="absolute bottom-1 right-1 p-1 rounded-full bg-black/70 text-white"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {ocrTextPreview && (
                  <div className="p-3 rounded-xl bg-[var(--priva-bg)]/80 border border-[var(--priva-border)] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-purple-300">Extracted OCR Text (Searchable Layer Embedded)</span>
                      <button
                        type="button"
                        onClick={() => void navigator.clipboard?.writeText(ocrTextPreview)}
                        className="inline-flex items-center gap-1 text-[11px] text-[var(--priva-text-muted)] hover:text-[var(--priva-text)]"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    </div>
                    <p className="text-[11px] whitespace-pre-wrap max-h-28 overflow-y-auto text-[var(--priva-text-muted)]">
                      {ocrTextPreview}
                    </p>
                  </div>
                )}

                {renderOutputNameField()}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleScanExport()}
                  className="w-full py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save {scanList.length}-Page Searchable PDF
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tool 1: PDF Privacy Scrubber */}
        {tool === 'scrub' && (
          <div className="space-y-4">
            {renderSinglePdfPicker()}
            {meta && (
              <div className="priva-glass-card p-4 rounded-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold">Embedded Metadata</h2>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleScrub()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Scrub &amp; Save Clean PDF
                  </button>
                </div>
                {renderOutputNameField()}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {(
                    [
                      ['Title', meta.title],
                      ['Author', meta.author],
                      ['Creator App', meta.creator],
                      ['PDF Producer', meta.producer],
                      ['Subject', meta.subject],
                      ['Keywords', meta.keywords],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="p-2.5 rounded-xl bg-[var(--priva-bg)]/70 border border-[var(--priva-border)]">
                      <span className="text-[10px] uppercase tracking-wider text-[var(--priva-text-muted)] block">{k}</span>
                      <span className="font-medium truncate block">{v || '— Clean / Empty —'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tool 2: Merge PDFs */}
        {tool === 'merge' && (
          <div className="space-y-4">
            <label className="priva-glass-card flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-dashed border-2 border-purple-500/35 hover:border-purple-400/70 cursor-pointer text-center">
              <Upload className="w-6 h-6 text-purple-400" />
              <span className="text-xs font-semibold">Add multiple PDFs to merge</span>
              <input
                type="file"
                multiple
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => void handleAddMergeFiles(e.target.files)}
              />
            </label>

            {mergeList.length > 0 && (
              <div className="priva-glass-card p-4 rounded-2xl space-y-2.5">
                {mergeList.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--priva-bg)]/70 border border-[var(--priva-border)]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{item.name}</p>
                      <p className="text-[11px] text-[var(--priva-text-muted)]">{item.pageCount} pages</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          setMergeList((prev) => {
                            const next = [...prev];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            return next;
                          })
                        }
                        className="p-1.5 rounded-lg hover:bg-[var(--priva-surface)] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === mergeList.length - 1}
                        onClick={() =>
                          setMergeList((prev) => {
                            const next = [...prev];
                            [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                            return next;
                          })
                        }
                        className="p-1.5 rounded-lg hover:bg-[var(--priva-surface)] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMergeList((prev) => prev.filter((x) => x.id !== item.id))}
                        className="p-1.5 rounded-lg text-[var(--priva-text-muted)] hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {renderOutputNameField()}
                <button
                  type="button"
                  disabled={busy || mergeList.length < 2}
                  onClick={() => void handleMergeExport()}
                  className="w-full py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Merge {mergeList.length} PDFs &amp; Save
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tool 3: Split / Extract Pages (with live page thumbnails) */}
        {tool === 'split' && (
          <div className="space-y-4">
            {renderSinglePdfPicker()}
            {meta && (
              <div className="priva-glass-card p-4 rounded-2xl space-y-3">
                <label className="block text-xs font-semibold">
                  Pages to extract (1–{meta.pageCount}, e.g. <code className="text-purple-400">1-3, 5</code>)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={rangeSpec}
                    onChange={(e) => setRangeSpec(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSplitExport()}
                    className="px-4 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    Extract PDF
                  </button>
                </div>
                {renderOutputNameField()}
                {thumbs.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                    {thumbs.map((th) => (
                      <div key={th.pageIndex} className="rounded-xl overflow-hidden border border-[var(--priva-border)] bg-white/5 text-center">
                        <img src={th.dataUrl} alt={`Page ${th.pageIndex + 1}`} className="w-full aspect-[3/4] object-cover" />
                        <span className="block py-0.5 text-[10px] text-[var(--priva-text-muted)]">
                          Page {th.pageIndex + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tool 4: Rotate & Remove Pages (with live page thumbnails) */}
        {tool === 'organize' && (
          <div className="space-y-4">
            {renderSinglePdfPicker()}
            {meta && (
              <div className="priva-glass-card p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">{meta.pageCount} pages</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleOrganizeExport()}
                    className="px-3.5 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save Edited PDF
                  </button>
                </div>
                {renderOutputNameField()}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {Array.from({ length: meta.pageCount }, (_, idx) => {
                    const deg = rotations[idx] ?? 0;
                    const isDeleted = deletedPages.has(idx);
                    const thumb = thumbs.find((t) => t.pageIndex === idx);
                    return (
                      <div
                        key={idx}
                        className={`p-2.5 rounded-xl border text-center space-y-2 ${
                          isDeleted
                            ? 'border-red-500/40 bg-red-500/10 opacity-60'
                            : 'border-[var(--priva-border)] bg-[var(--priva-bg)]/70'
                        }`}
                      >
                        {thumb && (
                          <img
                            src={thumb.dataUrl}
                            alt={`Page ${idx + 1}`}
                            style={{ transform: `rotate(${deg}deg)` }}
                            className="w-full aspect-[3/4] object-cover rounded-lg transition-transform"
                          />
                        )}
                        <p className="text-xs font-bold">Page {idx + 1}</p>
                        <p className="text-[10px] text-purple-400">Rotated {deg}°</p>
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setRotations((prev) => ({
                                ...prev,
                                [idx]: ((prev[idx] ?? 0) + 90) % 360,
                              }))
                            }
                            className="px-2 py-1 rounded-lg bg-[var(--priva-surface)] text-[11px]"
                          >
                            +90°
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeletedPages((prev) => {
                                const next = new Set(prev);
                                if (next.has(idx)) next.delete(idx);
                                else next.add(idx);
                                return next;
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-[var(--priva-surface)] text-[11px] text-red-400"
                          >
                            {isDeleted ? 'Restore' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tool 5: Images -> PDF */}
        {tool === 'img2pdf' && (
          <div className="space-y-4">
            <label className="priva-glass-card flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-dashed border-2 border-purple-500/35 hover:border-purple-400/70 cursor-pointer text-center">
              <FileImage className="w-6 h-6 text-purple-400" />
              <span className="text-xs font-semibold">Select PNG, JPG, or WebP images</span>
              <input
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleAddImages(e.target.files)}
              />
            </label>

            {imageList.length > 0 && (
              <div className="priva-glass-card p-4 rounded-2xl space-y-3">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {imageList.map((img, idx) => (
                    <div key={img.id} className="relative rounded-xl overflow-hidden border border-[var(--priva-border)] aspect-square bg-black/30">
                      <img src={img.previewUrl} alt={img.name} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => {
                          URL.revokeObjectURL(img.previewUrl);
                          setImageList((prev) => prev.filter((x) => x.id !== img.id));
                        }}
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setImageList((prev) => {
                              const next = [...prev];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              return next;
                            })
                          }
                          aria-label="Move image earlier"
                          className="absolute bottom-1 right-7 p-1 rounded-full bg-black/70 text-white"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                      )}
                      {idx < imageList.length - 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setImageList((prev) => {
                              const next = [...prev];
                              [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                              return next;
                            })
                          }
                          aria-label="Move image later"
                          className="absolute bottom-1 right-1 p-1 rounded-full bg-black/70 text-white"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {renderOutputNameField()}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleImagesToPdfExport()}
                  className="w-full py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Convert {imageList.length} Image(s) to PDF
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tool 6: Local PDF Compressor */}
        {tool === 'compress' && (
          <div className="space-y-4">
            {renderSinglePdfPicker()}
            {meta && (
              <div className="priva-glass-card p-4 rounded-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold">
                    Original Size: {singleBytes ? formatBytes(singleBytes.byteLength) : '0 B'}
                  </span>
                  {compressionResult && (
                    <span className="text-xs font-semibold text-emerald-400">{compressionResult}</span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'high', label: 'High Quality' },
                      { id: 'balanced', label: 'Balanced' },
                      { id: 'compact', label: 'Compact Size' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCompressionPreset(p.id)}
                      className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        compressionPreset === p.id
                          ? 'bg-[#0A84FF] border-purple-400 text-white'
                          : 'bg-[var(--priva-bg)] border-[var(--priva-border)] text-[var(--priva-text-muted)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                {renderOutputNameField()}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCompressExport()}
                  className="w-full py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  Compress &amp; Save PDF
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tool 6.5: Offline Signature Pad */}
        {tool === 'sign' && (
          <div className="space-y-4">
            {renderSinglePdfPicker()}
            {meta && (
              <div className="priva-glass-card p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">Draw Your Signature (100% Offline)</span>
                  <button
                    type="button"
                    onClick={handleClearSignature}
                    className="px-2.5 py-1 rounded-lg border border-[var(--priva-border)] text-xs"
                  >
                    Clear Pad
                  </button>
                </div>
                <canvas
                  ref={sigCanvasRef}
                  width={560}
                  height={160}
                  onPointerDown={(e) => {
                    setIsDrawingSig(true);
                    handleSignatureDraw(e.clientX, e.clientY, false);
                  }}
                  onPointerMove={(e) => {
                    if (isDrawingSig) handleSignatureDraw(e.clientX, e.clientY, true);
                  }}
                  onPointerUp={() => setIsDrawingSig(false)}
                  onPointerLeave={() => setIsDrawingSig(false)}
                  className="w-full h-36 rounded-xl bg-white border border-[var(--priva-border)] touch-none cursor-crosshair"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Target Page (1–{meta.pageCount})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={meta.pageCount}
                      value={signPageNum}
                      onChange={(e) => setSignPageNum(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Placement</label>
                    <select
                      value={signPlacement}
                      onChange={(e) =>
                        setSignPlacement(e.target.value as 'bottom-right' | 'bottom-left' | 'center')
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                    >
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-left">Bottom Left</option>
                      <option value="center">Center</option>
                    </select>
                  </div>
                </div>
                {renderOutputNameField()}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSignExport()}
                  className="w-full py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Sign &amp; Save PDF
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tool 7: Watermark & Page Numbers */}
        {tool === 'watermark' && (
          <div className="space-y-4">
            {renderSinglePdfPicker()}
            {meta && (
              <div className="priva-glass-card p-4 rounded-2xl space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Watermark Text</label>
                    <input
                      type="text"
                      value={watermarkText}
                      onChange={(e) => setWatermarkText(e.target.value)}
                      placeholder="e.g. CONFIDENTIAL"
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-medium pt-4">
                    <input
                      type="checkbox"
                      checked={addPageNums}
                      onChange={(e) => setAddPageNums(e.target.checked)}
                      className="accent-[#0A84FF]"
                    />
                    Stamp &ldquo;Page X of Y&rdquo; footer numbers
                  </label>
                </div>
                {renderOutputNameField()}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleWatermarkExport()}
                  className="px-4 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Stamp className="w-3.5 h-3.5" />
                  Stamp &amp; Save PDF
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tool 9: Encrypt / Unlock (.priva AES-GCM) */}
        {tool === 'protect' && (
          <div className="priva-glass-card p-4 rounded-2xl space-y-3">
            <h2 className="text-sm font-bold">AES-256 Lock &amp; Unlock (.priva)</h2>
            <p className="text-xs text-[var(--priva-text-muted)]">
              Lock any PDF with a passphrase using local WebCrypto AES-256-GCM, or unlock a `.priva` file back to PDF.
            </p>
            <input
              type="password"
              value={protectPass}
              onChange={(e) => setProtectPass(e.target.value)}
              placeholder="Enter encryption / decryption passphrase..."
              className="w-full px-3 py-2 rounded-xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-xs focus:outline-none focus:border-purple-500"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex items-center justify-center gap-2 p-3.5 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold cursor-pointer">
                <Lock className="w-4 h-4" />
                <span>Lock PDF → .priva</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    if (!protectPass) return notifyErr(new Error('Enter a passphrase first.'));
                    setBusy(true);
                    try {
                      const raw = new Uint8Array(await file.arrayBuffer());
                      const enc = await encryptPrivaPayload(raw, protectPass);
                      const outName = `${file.name}.priva`;
                      setLastExport({ name: outName, bytes: enc, mime: 'application/octet-stream' });
                      const saved = await saveExportedBytes(enc, outName, 'application/octet-stream');
                      if (saved) notifyOk(`Locked ${file.name} as ${outName}.`);
                    } catch (err) {
                      notifyErr(err);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </label>
              <label className="flex items-center justify-center gap-2 p-3.5 rounded-xl border border-purple-500/40 bg-purple-600/15 text-purple-300 text-xs font-semibold cursor-pointer">
                <Unlock className="w-4 h-4" />
                <span>Unlock .priva → PDF</span>
                <input
                  type="file"
                  accept=".priva,application/octet-stream"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    if (!protectPass) return notifyErr(new Error('Enter the passphrase first.'));
                    setBusy(true);
                    try {
                      const packed = new Uint8Array(await file.arrayBuffer());
                      const plain = await decryptPrivaPayload(packed, protectPass);
                      const outName = file.name.replace(/\.priva$/i, '') || 'unlocked.pdf';
                      setLastExport({ name: outName, bytes: plain, mime: 'application/pdf' });
                      const saved = await saveExportedBytes(plain, outName, 'application/pdf');
                      if (saved) notifyOk(`Unlocked ${outName}.`);
                    } catch (err) {
                      notifyErr(err);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* Tool 8: Document Reader -> Print / Save as PDF */}
        {tool === 'reader' && (
          <div className="space-y-4">
            <label className="priva-glass-card flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-dashed border-2 border-purple-500/35 hover:border-purple-400/70 cursor-pointer text-center">
              <FileText className="w-6 h-6 text-purple-400" />
              <span className="text-xs font-semibold">
                {docName ? `Opened: ${docName}` : 'Open .md, .txt, .json, or .csv document'}
              </span>
              <input
                type="file"
                accept=".md,.txt,.json,.csv,.log,.xml,.html,text/*"
                className="hidden"
                onChange={(e) => void handleLoadDocument(e.target.files?.[0])}
              />
            </label>

            {docText && (
              <div className="priva-glass-card p-5 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold truncate">{docName}</span>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print / Save PDF
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-[var(--priva-bg)]/80 border border-[var(--priva-border)] text-xs whitespace-pre-wrap break-words max-h-[55vh] overflow-y-auto font-mono">
                  {docText}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default DocsPage;
