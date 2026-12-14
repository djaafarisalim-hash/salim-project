import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  FlipHorizontal,
  Loader2,
  RotateCcw,
  Smartphone,
  Sparkles,
  Upload,
  Zap,
  ZapOff,
} from 'lucide-react';
import type { FocusMode, VitaAnalysisResult } from '../types';
import { captureVideoFrame, compressImageFile, type ProcessedImage } from '../utils/imageUtils';

interface CameraCaptureViewProps {
  onResult: (result: VitaAnalysisResult) => void;
  onSwitchToUpload: () => void;
}

const FOCUS_MODES: { id: FocusMode; label: string }[] = [
  { id: 'auto', label: 'تلقائي ذكي' },
  { id: 'medicine', label: 'دواء وصيدلة' },
  { id: 'nutrition', label: 'أكل وتغذية' },
  { id: 'fashion', label: 'ملابس وأزياء' },
  { id: 'skincare', label: 'عناية وبشرة' },
];

async function acquireCameraStream(facing: 'environment' | 'user'): Promise<MediaStream> {
  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: facing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    },
    {
      video: { facingMode: facing },
      audio: false,
    },
    {
      video: true,
      audio: false,
    },
  ];

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
      if (
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'SecurityError' || err.name === 'NotReadableError')
      ) {
        throw err;
      }
    }
  }
  throw lastError;
}

export const CameraCaptureView: React.FC<CameraCaptureViewProps> = ({
  onResult,
  onSwitchToUpload,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [captured, setCaptured] = useState<ProcessedImage | null>(null);
  const [focusMode, setFocusMode] = useState<FocusMode>('auto');
  const [notes, setNotes] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'البث المباشر للكاميرا غير متاح في هذا المتصفح. يمكنك فتح كاميرا الهاتف الأصلية مباشرة عبر الزر بالأسفل.'
      );
      return;
    }

    let cancelled = false;
    try {
      const stream = await acquireCameraStream(facingMode);

      if (!mountedRef.current || cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.setAttribute('playsinline', 'true');
        videoEl.muted = true;
        videoEl.srcObject = stream;

        await new Promise<void>((resolve) => {
          if (videoEl.readyState >= 2) {
            resolve();
            return;
          }
          const onReady = () => {
            videoEl.removeEventListener('loadedmetadata', onReady);
            resolve();
          };
          videoEl.addEventListener('loadedmetadata', onReady);
          window.setTimeout(resolve, 1500);
        });

        await videoEl.play().catch(() => undefined);
      }

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
        const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
        setTorchSupported(Boolean(caps.torch));
      }

      if (mountedRef.current) {
        setCameraReady(true);
      }
    } catch (err) {
      cancelled = true;
      if (!mountedRef.current) return;

      let msg = 'تعذر تشغيل البث المباشر للكاميرا على هذا الجهاز.';
      if (err instanceof DOMException) {
        if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
          msg =
            'تم رفض إذن الكاميرا في المتصفح أو داخل الإطار الحالي. يمكنك استخدام كاميرا الهاتف الأصلية مباشرة عبر الزر أدناه.';
        } else if (err.name === 'NotFoundError') {
          msg = 'لم يتم العثور على كاميرا متصلة. استخدم كاميرا الهاتف أو رفع صورة.';
        } else if (err.name === 'NotReadableError') {
          msg = 'الكاميرا قيد الاستخدام من تطبيق أو نافذة أخرى. أغلقها ثم أعد المحاولة.';
        }
      }
      setCameraError(msg);
    }
  }, [facingMode, stopStream]);

  useEffect(() => {
    mountedRef.current = true;
    if (!captured) {
      const timer = window.setTimeout(() => {
        startCamera();
      }, 120);
      return () => {
        window.clearTimeout(timer);
        stopStream();
      };
    }
    return () => {
      stopStream();
    };
  }, [captured, startCamera, stopStream]);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
      stopStream();
    };
  }, [stopStream]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleCapture = () => {
    if (!videoRef.current || !cameraReady) return;
    try {
      const frame = captureVideoFrame(videoRef.current);
      setCaptured(frame);
      setAnalyzeError(null);
      stopStream();
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'تعذر التقاط الصورة.');
    }
  };

  const handleNativeCameraFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzeError(null);
    try {
      const processed = await compressImageFile(file);
      stopStream();
      setCaptured(processed);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'تعذر قراءة الصورة الملتقطة.');
    } finally {
      if (nativeCameraInputRef.current) nativeCameraInputRef.current.value = '';
    }
  };

  const handleRetake = () => {
    setCaptured(null);
    setAnalyzeError(null);
  };

  const handleAnalyze = async () => {
    if (!captured) return;
    setAnalyzing(true);
    setAnalyzeError(null);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: captured.base64,
          mimeType: captured.mimeType,
          focusMode,
          notes: notes.trim() || undefined,
        }),
      });

      const data = (await res.json()) as {
        result?: Omit<VitaAnalysisResult, 'id' | 'source' | 'focusMode' | 'createdAt'>;
        error?: string;
      };
      if (!res.ok || !data.result) {
        throw new Error(data.error || 'تعذر تحليل الصورة.');
      }

      onResult({
        ...data.result,
        id: crypto.randomUUID(),
        source: 'camera',
        focusMode,
        createdAt: new Date().toISOString(),
        thumbnailDataUrl: captured.thumbnailDataUrl,
      });
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء التحليل.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleNativeCameraFile}
        className="hidden"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">كاميرا التصوير الذكية</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            صوّر الدواء أو الأكل أو الملابس مباشرة لتحليل المكونات والجودة فوراً.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
          {FOCUS_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setFocusMode(mode.id)}
              className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                focusMode === mode.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-[#0B0F0E] border border-slate-800 min-h-[360px] sm:min-h-[440px] flex flex-col justify-between">
          {!captured ? (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`w-full h-full object-cover absolute inset-0 transition-opacity duration-200 ${
                  cameraReady && !cameraError ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {cameraReady && !cameraError && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-64 h-64 sm:w-72 sm:h-72 relative">
                    <span className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-emerald-400 rounded-tr-xl" />
                    <span className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-emerald-400 rounded-tl-xl" />
                    <span className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-emerald-400 rounded-br-xl" />
                    <span className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-emerald-400 rounded-bl-xl" />
                  </div>
                </div>
              )}

              {cameraError ? (
                <div className="relative z-10 m-auto max-w-sm p-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-slate-800 text-emerald-400 flex items-center justify-center mx-auto">
                    <Camera className="w-6 h-6" />
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">{cameraError}</p>
                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={() => nativeCameraInputRef.current?.click()}
                      className="min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>فتح كاميرا الهاتف الأصلية</span>
                    </button>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={startCamera}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors"
                      >
                        إعادة المحاولة
                      </button>
                      <button
                        type="button"
                        onClick={onSwitchToUpload}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-4 h-4" />
                        <span>رفع صورة من المعرض</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative z-10 flex items-center justify-between p-4 bg-gradient-to-b from-black/70 to-transparent">
                    <span className="text-xs font-medium text-slate-200">
                      {cameraReady ? 'الإطار جاهز للتصوير' : 'جاري تشغيل الكاميرا...'}
                    </span>
                    <div className="flex items-center gap-2">
                      {torchSupported && (
                        <button
                          type="button"
                          onClick={toggleTorch}
                          aria-label={torchOn ? 'إطفاء الفلاش' : 'تشغيل الفلاش'}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-black/50 text-white hover:bg-black/70 transition-colors"
                        >
                          {torchOn ? <Zap className="w-5 h-5 text-amber-400" /> : <ZapOff className="w-5 h-5" />}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
                        aria-label="تبديل الكاميرا"
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-black/50 text-white hover:bg-black/70 transition-colors"
                      >
                        <FlipHorizontal className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  <div className="relative z-10 p-5 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-center gap-6">
                    <button
                      type="button"
                      onClick={handleCapture}
                      disabled={!cameraReady}
                      aria-label="التقاط الصورة"
                      className="w-16 h-16 rounded-full bg-white p-1.5 shadow-lg disabled:opacity-40 active:scale-95 transition-transform flex items-center justify-center"
                    >
                      <span className="w-full h-full rounded-full border-2 border-[#0B3B2E] flex items-center justify-center text-[#0B3B2E]">
                        <Camera className="w-6 h-6" />
                      </span>
                    </button>
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="relative w-full h-full min-h-[360px] sm:min-h-[440px]">
              <img
                src={captured.dataUrl}
                alt="الصورة الملتقطة للتحليل"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain bg-black"
              />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleRetake}
                  disabled={analyzing}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-black/75 text-white text-xs font-medium hover:bg-black transition-colors inline-flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>إعادة التصوير</span>
                </button>
                <span className="text-xs font-medium text-white bg-black/75 px-3 py-2 rounded-xl inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-400" />
                  تم الالتقاط
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <h3 className="text-base font-semibold text-slate-900">إعدادات الكشف قبل التحليل</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              تلتقط الكاميرا الصورة بجودة محسنة لقراءة علب الأدوية، المكونات الغذائية، وتفاصيل الملابس والأقمشة.
            </p>

            <div>
              <label htmlFor="camera-note" className="block text-xs font-medium text-slate-700 mb-1.5">
                ملاحظة أو سؤال محدد (اختياري)
              </label>
              <textarea
                id="camera-note"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: ما هي المادة الفعالة لهذا الدواء؟ أو هل هذا القماش قطني؟"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B3B2E]"
              />
            </div>

            {analyzeError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                {analyzeError}
              </div>
            )}
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!captured || analyzing}
              className="w-full min-h-[48px] rounded-xl bg-[#0B3B2E] text-white text-sm font-semibold hover:bg-[#082D23] disabled:opacity-45 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري الفحص بالذكاء الاصطناعي...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{captured ? 'بدء التحليل الاحترافي' : 'التقط صورة أولاً للبدء'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => nativeCameraInputRef.current?.click()}
              disabled={analyzing}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs font-semibold hover:bg-slate-100 transition-colors inline-flex items-center justify-center gap-2"
            >
              <Smartphone className="w-4 h-4 text-[#0B3B2E]" />
              <span>التقاط بكاميرا الهاتف الأصلية</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
