import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Camera, Check, Copy, Download, QrCode, Upload, X } from 'lucide-react';

export interface QrShareModalProps {
  open: boolean;
  url: string;
  title?: string;
  onClose: () => void;
  onNavigate?: (target: string) => void;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

export const QrShareModal: React.FC<QrShareModalProps> = ({
  open,
  url,
  title,
  onClose,
  onNavigate,
}) => {
  const [mode, setMode] = useState<'share' | 'scan'>('share');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [scanResult, setScanResult] = useState('');
  const [scanError, setScanError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!open || !url) return;
    void QRCode.toDataURL(url, {
      width: 280,
      margin: 2,
      color: { dark: '#09090B', light: '#FAFAFA' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [open, url]);

  useEffect(() => {
    if (!open || mode !== 'scan') return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer = 0;

    const startCamera = async () => {
      setScanError('');
      setScanResult('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setScanError('Camera unavailable here — upload a QR image below.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const DetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
          }
        ).BarcodeDetector;
        if (!DetectorCtor) {
          setScanError('Live QR detection unsupported on this WebView — upload a QR image below.');
          return;
        }
        const detector = new DetectorCtor({ formats: ['qr_code'] });
        timer = window.setInterval(() => {
          if (cancelled || !videoRef.current || videoRef.current.readyState < 2) return;
          void detector
            .detect(videoRef.current)
            .then((codes) => {
              const raw = codes[0]?.rawValue?.trim();
              if (raw && !cancelled) {
                setScanResult(raw);
                window.clearInterval(timer);
              }
            })
            .catch(() => {});
        }, 350);
      } catch {
        if (!cancelled) {
          setScanError('Camera permission denied or unavailable.');
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, mode]);

  if (!open) return null;

  const handleImageScan = async (file: File | undefined) => {
    if (!file) return;
    setScanError('');
    const DetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
      }
    ).BarcodeDetector;
    if (!DetectorCtor) {
      setScanError('QR image decoding is unsupported on this runtime.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const codes = await detector.detect(bitmap);
      const raw = codes[0]?.rawValue?.trim();
      if (raw) setScanResult(raw);
      else setScanError('No QR code found in image.');
    } catch {
      setScanError('Unable to decode QR image.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl border border-purple-500/30 bg-[var(--priva-surface)] p-5 shadow-2xl space-y-4 text-[var(--priva-text)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-purple-400" />
            <h2 className="text-sm font-bold">Private QR Share</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR dialog"
            className="p-1.5 rounded-xl text-[var(--priva-text-muted)] hover:text-[var(--priva-text)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)]">
          <button
            type="button"
            onClick={() => setMode('share')}
            className={`py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              mode === 'share' ? 'bg-[#7C3AED] text-white' : 'text-[var(--priva-text-muted)]'
            }`}
          >
            Share Link
          </button>
          <button
            type="button"
            onClick={() => setMode('scan')}
            className={`py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              mode === 'scan' ? 'bg-[#7C3AED] text-white' : 'text-[var(--priva-text-muted)]'
            }`}
          >
            Scan QR
          </button>
        </div>

        {mode === 'share' ? (
          <div className="space-y-3 text-center">
            {qrDataUrl && (
              <div className="inline-block p-3 rounded-2xl bg-white">
                <img src={qrDataUrl} alt="Page QR code" className="w-48 h-48 mx-auto" />
              </div>
            )}
            <p className="text-xs font-semibold truncate">{title || url}</p>
            <p className="text-[11px] text-[var(--priva-text-muted)] truncate">{url}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(url);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                }}
                className="flex-1 py-2 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy URL'}</span>
              </button>
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download="priva-qr.png"
                  className="flex-1 py-2 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save PNG</span>
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative rounded-2xl overflow-hidden bg-black aspect-square flex items-center justify-center border border-[var(--priva-border)]">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <Camera className="w-7 h-7 text-white/30 absolute pointer-events-none" />
            </div>

            {scanError && <p className="text-[11px] text-amber-400 text-center">{scanError}</p>}

            {scanResult && (
              <div className="p-3 rounded-xl bg-[var(--priva-bg)] border border-purple-500/35 space-y-2">
                <p className="text-xs font-mono break-all">{scanResult}</p>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(scanResult);
                      onClose();
                    }}
                    className="w-full py-2 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold"
                  >
                    Open in PRIVA
                  </button>
                )}
              </div>
            )}

            <label className="flex items-center justify-center gap-2 py-2 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)] text-xs font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-purple-400" />
              <span>Decode QR from Image</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleImageScan(e.target.files?.[0])}
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};

export default QrShareModal;
