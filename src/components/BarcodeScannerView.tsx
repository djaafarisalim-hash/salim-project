import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserCodeReader, BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import {
  Camera,
  ImagePlus,
  Loader2,
  QrCode,
  Search,
  Smartphone,
  Sparkles,
  SwitchCamera,
} from 'lucide-react';
import type { VitaAnalysisResult } from '../types';

interface BarcodeScannerViewProps {
  onResult: (result: VitaAnalysisResult) => void;
  onSwitchToCamera: () => void;
}

const SAMPLE_BARCODES = [
  { code: '3017620422003', label: 'نوتيلا (عالمي)' },
  { code: '3400930001509', label: 'نموذج دواء CIP' },
  { code: '3337875545792', label: 'منتج عناية بالبشرة' },
];

export const BarcodeScannerView: React.FC<BarcodeScannerViewProps> = ({
  onResult,
  onSwitchToCamera,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const lastScannedRef = useRef<string>('');
  const mountedRef = useRef(true);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [detectedCode, setDetectedCode] = useState<string | null>(null);
  const [detectedFormat, setDetectedFormat] = useState<string | undefined>(undefined);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopScanner = useCallback(() => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // Ignore stop error
      }
      controlsRef.current = null;
    }
    try {
      BrowserCodeReader.releaseAllStreams();
    } catch {
      // Ignore release error
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);

  const analyzeBarcode = useCallback(
    async (code: string, format?: string) => {
      const trimmed = code.trim();
      if (!trimmed) return;
      setLoadingAnalysis(true);
      setError(null);
      setDetectedCode(trimmed);
      setDetectedFormat(format);

      try {
        const res = await fetch('/api/barcode/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: trimmed, format }),
        });

        const data = (await res.json()) as {
          result?: Omit<VitaAnalysisResult, 'id' | 'source' | 'focusMode' | 'createdAt'>;
          error?: string;
        };

        if (!res.ok || !data.result) {
          throw new Error(data.error || 'تعذر قراءة بيانات الباركود.');
        }

        onResult({
          ...data.result,
          id: crypto.randomUUID(),
          source: 'barcode',
          focusMode: 'auto',
          createdAt: new Date().toISOString(),
          barcode: trimmed,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'حدث خطأ أثناء فحص الباركود.');
      } finally {
        setLoadingAnalysis(false);
      }
    },
    [onResult]
  );

  const startScanner = useCallback(async () => {
    stopScanner();
    setCameraError(null);
    lastScannedRef.current = '';

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('البث المباشر غير متاح هنا. يمكنك تصوير الباركود بكاميرا الهاتف أو إدخاله يدوياً.');
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;
    videoEl.setAttribute('playsinline', 'true');
    videoEl.muted = true;

    const reader = new BrowserMultiFormatReader();
    const constraintList: MediaStreamConstraints[] = [
      {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      },
      {
        video: { facingMode },
        audio: false,
      },
      {
        video: true,
        audio: false,
      },
    ];

    setScanning(true);
    let lastErr: unknown;

    for (const constraints of constraintList) {
      if (!mountedRef.current) return;
      try {
        const controls = await reader.decodeFromConstraints(
          constraints,
          videoEl,
          (result) => {
            if (result) {
              const text = result.getText();
              const fmt = result.getBarcodeFormat()?.toString();
              if (text && text !== lastScannedRef.current) {
                lastScannedRef.current = text;
                if (typeof navigator.vibrate === 'function') {
                  navigator.vibrate(80);
                }
                stopScanner();
                analyzeBarcode(text, fmt);
              }
            }
          }
        );

        if (!mountedRef.current) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
        return;
      } catch (err) {
        lastErr = err;
        if (
          err instanceof DOMException &&
          (err.name === 'NotAllowedError' || err.name === 'SecurityError' || err.name === 'NotReadableError')
        ) {
          break;
        }
      }
    }

    if (!mountedRef.current) return;
    setScanning(false);
    let msg = 'تعذر تشغيل ماسح الكاميرا المباشر. جرب تصوير الباركود بكاميرا الهاتف أو إدخاله يدوياً.';
    if (lastErr instanceof DOMException) {
      if (lastErr.name === 'NotAllowedError' || lastErr.name === 'SecurityError') {
        msg = 'تم رفض إذن الكاميرا في المتصفح. يمكنك تصوير الباركود بكاميرا الهاتف أو إدخال الرقم يدوياً.';
      } else if (lastErr.name === 'NotReadableError') {
        msg = 'الكاميرا مستخدمة حالياً من تطبيق آخر. أغلقها ثم أعد المحاولة.';
      }
    }
    setCameraError(msg);
  }, [analyzeBarcode, facingMode, stopScanner]);

  useEffect(() => {
    mountedRef.current = true;
    const timer = window.setTimeout(() => {
      startScanner();
    }, 120);
    return () => {
      window.clearTimeout(timer);
      stopScanner();
    };
  }, [startScanner, stopScanner]);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
      stopScanner();
    };
  }, [stopScanner]);

  const decodeBarcodeFromFile = async (file: File) => {
    setError(null);
    const url = URL.createObjectURL(file);
    try {
      const reader = new BrowserMultiFormatReader();
      const result = await reader.decodeFromImageUrl(url);
      const text = result.getText();
      const fmt = result.getBarcodeFormat()?.toString();
      stopScanner();
      await analyzeBarcode(text, fmt);
    } catch {
      setError('لم يتم العثور على باركود واضح في الصورة. تأكد من تقريب العدسة على الخطوط أو استخدم الكاميرا الذكية.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleBarcodeImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await decodeBarcodeFromFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleNativeBarcodeCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await decodeBarcodeFromFile(file);
    if (nativeCameraInputRef.current) nativeCameraInputRef.current.value = '';
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    stopScanner();
    analyzeBarcode(manualCode.trim(), 'MANUAL');
  };

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleBarcodeImageUpload}
        className="hidden"
      />
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleNativeBarcodeCapture}
        className="hidden"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">ماسح الباركود المباشر</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            امسح رمز الباركود أو QR بكاميرا الهاتف أو ارفع لقطة شاشة للتحقق من المنتج أو الدواء.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => nativeCameraInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B3B2E] text-white text-xs font-semibold hover:bg-[#082D23] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Smartphone className="w-4 h-4" />
            <span>تصوير بكاميرا الهاتف</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <ImagePlus className="w-4 h-4 text-[#0B3B2E]" />
            <span>قراءة من صورة</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-[#0B0F0E] border border-slate-800 min-h-[340px] sm:min-h-[420px] flex flex-col justify-between">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover absolute inset-0 ${
              cameraError ? 'opacity-0' : 'opacity-100'
            }`}
          />

          {!cameraError && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <div className="w-72 h-44 sm:w-80 sm:h-48 relative flex items-center justify-center">
                <span className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-emerald-400 rounded-tr-xl" />
                <span className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-emerald-400 rounded-tl-xl" />
                <span className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-emerald-400 rounded-br-xl" />
                <span className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-emerald-400 rounded-bl-xl" />
                {scanning && !loadingAnalysis && (
                  <div className="w-[90%] h-0.5 bg-emerald-400 shadow-[0_0_12px_#34D399] animate-scan-beam" />
                )}
              </div>
            </div>
          )}

          {cameraError ? (
            <div className="relative z-10 m-auto max-w-sm p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-800 text-emerald-400 flex items-center justify-center mx-auto">
                <QrCode className="w-6 h-6" />
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">{cameraError}</p>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 transition-colors inline-flex items-center justify-center gap-2"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>تصوير الباركود بكاميرا الهاتف</span>
                </button>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={startScanner}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors"
                  >
                    إعادة تشغيل الماسح
                  </button>
                  <button
                    type="button"
                    onClick={onSwitchToCamera}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5"
                  >
                    <Camera className="w-4 h-4" />
                    <span>تصوير المنتج مباشرة</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex items-center justify-between p-4 bg-gradient-to-b from-black/75 to-transparent">
              <span className="text-xs font-medium text-slate-200">
                {loadingAnalysis
                  ? 'تمت القراءة — جاري جلب بيانات المنتج...'
                  : 'ضع الباركود داخل الإطار الأخضر'}
              </span>
              <button
                type="button"
                onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
                aria-label="تبديل الكاميرا"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-black/50 text-white hover:bg-black/75 transition-colors"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>
            </div>
          )}

          {loadingAnalysis && (
            <div className="relative z-20 m-auto bg-black/85 backdrop-blur-md text-white px-6 py-5 rounded-2xl border border-slate-700 text-center space-y-2">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-400 mx-auto" />
              <p className="text-sm font-medium">جاري فحص الباركود {detectedCode}</p>
              {detectedFormat && (
                <p className="text-xs text-slate-400 font-mono">{detectedFormat}</p>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <h3 className="text-base font-semibold text-slate-900">بحث يدوي برقم الباركود</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              يدعم الماسح رموز EAN-13 و EAN-8 و UPC و CIP13 للأدوية و QR. يمكنك أيضاً كتابة الأرقام أسفل الباركود مباشرة.
            </p>

            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="3017620422003"
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B3B2E]"
                />
                <button
                  type="submit"
                  disabled={!manualCode.trim() || loadingAnalysis}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0B3B2E] text-white text-xs font-semibold hover:bg-[#082D23] disabled:opacity-45 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Search className="w-4 h-4" />
                  <span>فحص</span>
                </button>
              </div>
            </form>

            <div className="pt-2">
              <p className="text-xs font-medium text-slate-500 mb-2">أمثلة سريعة للتجربة:</p>
              <div className="flex flex-wrap gap-2">
                {SAMPLE_BARCODES.map((sample) => (
                  <button
                    key={sample.code}
                    type="button"
                    disabled={loadingAnalysis}
                    onClick={() => {
                      setManualCode(sample.code);
                      analyzeBarcode(sample.code, 'EAN_13');
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 hover:bg-slate-100 transition-colors inline-flex items-center gap-2"
                  >
                    <span>{sample.label}</span>
                    <span className="font-mono text-[11px] text-slate-500">{sample.code}</span>
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                {error}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              المنتج غير مسجل بالباركود؟
            </span>
            <button
              type="button"
              onClick={onSwitchToCamera}
              className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#0B3B2E] hover:bg-emerald-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>صوّر المكونات مباشرة</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
