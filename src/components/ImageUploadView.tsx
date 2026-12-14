import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import type { FocusMode, VitaAnalysisResult } from '../types';
import { compressImageFile, type ProcessedImage } from '../utils/imageUtils';

interface ImageUploadViewProps {
  onResult: (result: VitaAnalysisResult) => void;
}

const FOCUS_OPTIONS: { id: FocusMode; title: string; desc: string }[] = [
  { id: 'auto', title: 'كشف تلقائي شامل', desc: 'يتعرف على الدواء أو الأكل أو الملابس تلقائياً' },
  { id: 'medicine', title: 'دواء وصيدلة', desc: 'المادة الفعالة، الاستخدام، والتنبيهات الطبية' },
  { id: 'nutrition', title: 'أكل وتغذية', desc: 'السعرات، السكريات، المكونات والإضافات' },
  { id: 'fashion', title: 'ملابس وأزياء', desc: 'نوع القماش، رموز الغسيل، وتنسيق الألوان' },
  { id: 'skincare', title: 'عناية وبشرة', desc: 'تحليل التركيبة وملائمة البشرة' },
];

export const ImageUploadView: React.FC<ImageUploadViewProps> = ({ onResult }) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedImage, setSelectedImage] = useState<ProcessedImage | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [focusMode, setFocusMode] = useState<FocusMode>('auto');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('يرجى اختيار ملف صورة صالح (JPG, PNG, WEBP).');
      return;
    }
    setError(null);
    try {
      const processed = await compressImageFile(file);
      setSelectedImage(processed);
      setFileName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل الصورة.');
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleAnalyze = async () => {
    if (!selectedImage) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: selectedImage.base64,
          mimeType: selectedImage.mimeType,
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
        source: 'upload',
        focusMode,
        createdAt: new Date().toISOString(),
        thumbnailDataUrl: selectedImage.thumbnailDataUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الفحص.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900">الكاشف الاحترافي عبر رفع الصور</h2>
        <p className="text-sm text-slate-600 mt-0.5">
          ارفع صورة من معرض هاتفك لمنتج غذائي أو مستحضر تجميل أو قطعة ملابس للحصول على تقرير خبير متكامل.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
            className="hidden"
          />

          {!selectedImage ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
              }}
              className={`flex-1 min-h-[340px] rounded-2xl border-2 border-dashed p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                dragging
                  ? 'border-[#0B3B2E] bg-emerald-50/70'
                  : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/60'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-[#0B3B2E] flex items-center justify-center mb-4">
                <UploadCloud className="w-7 h-7" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">اسحب الصورة هنا أو اضغط للاختيار</h3>
              <p className="text-sm text-slate-500 mt-1.5 max-w-sm">
                يدعم صور المعرض عالية الدقة ويضغطها تلقائياً لتسريع الفحص وتوفير بيانات الهاتف.
              </p>
              <span className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B3B2E] text-white text-xs font-semibold inline-flex items-center gap-2">
                <ImagePlus className="w-4 h-4" />
                <span>اختيار صورة من الجهاز</span>
              </span>
            </div>
          ) : (
            <div className="flex-1 min-h-[340px] rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
              <div className="relative flex-1 bg-slate-950 min-h-[280px]">
                <img
                  src={selectedImage.dataUrl}
                  alt={fileName || 'الصورة المحددة'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full max-h-[420px] object-contain mx-auto"
                />
              </div>
              <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-3 bg-white">
                <span className="text-xs text-slate-600 truncate max-w-[220px]">{fileName}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    disabled={loading}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    تغيير الصورة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedImage(null);
                      setFileName('');
                      if (inputRef.current) inputRef.current.value = '';
                    }}
                    disabled={loading}
                    aria-label="حذف الصورة"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <h3 className="text-base font-semibold text-slate-900">تخصص الكاشف الاحترافي</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
              {FOCUS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFocusMode(opt.id)}
                  className={`text-right p-3.5 rounded-xl border transition-colors min-h-[56px] ${
                    focusMode === opt.id
                      ? 'border-[#0B3B2E] bg-emerald-50/60 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-semibold">{opt.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="upload-note" className="block text-xs font-medium text-slate-700 mb-1.5">
                سؤال إضافي للخبير (اختياري)
              </label>
              <input
                id="upload-note"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: هل يناسب الأطفال أو الحوامل؟"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B3B2E]"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                {error}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!selectedImage || loading}
            className="w-full min-h-[48px] rounded-xl bg-[#0B3B2E] text-white text-sm font-semibold hover:bg-[#082D23] disabled:opacity-45 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري الفحص الاحترافي...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>{selectedImage ? 'تحليل الصورة الآن' : 'اختر صورة أولاً'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
