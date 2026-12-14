import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ImagePlus,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { AppVersionInfo, VitaAnalysisResult } from '../types';
import { PWAInstallButton } from './PWAControls';

interface HistoryViewProps {
  items: VitaAnalysisResult[];
  onSelect: (item: VitaAnalysisResult) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  clientVersion: string;
  serverVersion: AppVersionInfo | null;
  updateAvailable: boolean;
  checkingUpdate: boolean;
  lastCheckedAt: string | null;
  onCheckUpdates: () => void;
  onApplyUpdate: () => void;
  isInstalled: boolean;
}

type FilterKey = 'all' | 'camera' | 'barcode' | 'upload';

const FILTERS: { id: FilterKey; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'camera', label: 'الكاميرا' },
  { id: 'barcode', label: 'الباركود' },
  { id: 'upload', label: 'الصور المرفوعة' },
];

export const HistoryView: React.FC<HistoryViewProps> = ({
  items,
  onSelect,
  onDelete,
  onClearAll,
  clientVersion,
  serverVersion,
  updateAvailable,
  checkingUpdate,
  lastCheckedAt,
  onCheckUpdates,
  onApplyUpdate,
  isInstalled,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'all' && item.source !== filter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        (item.barcode && item.barcode.toLowerCase().includes(q))
      );
    });
  }, [items, filter, query]);

  const SourceIcon = ({ source }: { source: VitaAnalysisResult['source'] }) => {
    if (source === 'barcode') return <QrCode className="w-4 h-4 text-[#0B3B2E]" />;
    if (source === 'upload') return <ImagePlus className="w-4 h-4 text-[#0B3B2E]" />;
    return <Camera className="w-4 h-4 text-[#0B3B2E]" />;
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">سجل الفحوصات المحفوظة</h2>
              <p className="text-sm text-slate-600 mt-0.5">
                تُحفظ نتائجك محلياً على جهازك لتتمكن من مراجعتها في أي وقت حتى بدون اتصال بالإنترنت.
              </p>
            </div>
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
              >
                مسح السجل
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث باسم المنتج، الماركة، أو رقم الباركود..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B3B2E]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                    filter === f.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-800">
                  {items.length === 0 ? 'لا توجد فحوصات محفوظة بعد' : 'لا توجد نتائج مطابقة لبحثك'}
                </p>
                <p className="text-xs text-slate-500">
                  {items.length === 0
                    ? 'استخدم الكاميرا أو ماسح الباركود أو رفع الصور وسيتم حفظ تقاريرك هنا تلقائياً.'
                    : 'جرب تغيير كلمات البحث أو الفلتر المحدد.'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const dateLabel = new Date(item.createdAt).toLocaleDateString('ar-DZ', {
                    day: 'numeric',
                    month: 'short',
                  });
                  return (
                    <li key={item.id} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50/80 transition-colors">
                      <button
                        type="button"
                        onClick={() => onSelect(item)}
                        className="flex-1 flex items-center gap-3.5 text-right min-w-0 min-h-[48px]"
                      >
                        {item.thumbnailDataUrl ? (
                          <img
                            src={item.thumbnailDataUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
                            <SourceIcon source={item.source} />
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {item.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 mt-0.5">
                            <span>{item.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{dateLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-700 tabular-nums">
                              {item.vitaScore}/100
                            </span>
                          </div>
                        </div>

                        <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label={`حذف ${item.title}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">التحديث المباشر والتثبيت</h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">v{clientVersion}</span>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              يعمل Vita Style بتقنية تطبيقات الويب التقدمية (PWA)؛ عند تثبيته على الهاتف تصل التحديثات الجديدة تلقائياً دون أن يفقد المستخدمون بياناتهم أو يضطروا لتحميل ملفات جديدة.
            </p>

            <dl className="divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500">الوضع على الجهاز</dt>
                <dd className="font-medium text-slate-900">
                  {isInstalled ? 'مثبت كتطبيق مستقل' : 'يعمل عبر المتصفح'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500">إصدار الخادم الحالي</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  v{serverVersion?.version || clientVersion}
                </dd>
              </div>
              {lastCheckedAt && (
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500">آخر فحص للتحديثات</dt>
                  <dd className="font-medium text-slate-700 tabular-nums">{lastCheckedAt}</dd>
                </div>
              )}
            </dl>

            {updateAvailable ? (
              <button
                type="button"
                onClick={onApplyUpdate}
                className="w-full min-h-[44px] rounded-xl bg-[#0B3B2E] text-white text-xs font-semibold hover:bg-[#082D23] transition-colors inline-flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                <span>تطبيق التحديث المباشر الآن</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onCheckUpdates}
                disabled={checkingUpdate}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs font-semibold hover:bg-slate-100 transition-colors inline-flex items-center justify-center gap-2"
              >
                {checkingUpdate ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>جاري التحقق من الخادم...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#0B3B2E]" />
                    <span>التحقق من وجود تحديث الآن</span>
                  </>
                )}
              </button>
            )}

            {!isInstalled && (
              <div className="pt-2 border-t border-slate-100 flex justify-center">
                <PWAInstallButton />
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
