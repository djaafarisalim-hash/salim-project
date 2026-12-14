import React, { useState } from 'react';
import { Download, RefreshCw, Share2, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B3B2E] text-white font-medium transition-colors hover:bg-[#082D23] active:scale-[0.98] whitespace-nowrap shrink-0 min-h-[44px] ${
          compact ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-medium transition-colors hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap shrink-0 min-h-[44px] ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2 text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0 text-[#0B3B2E]" />
        <span>تثبيت على الهاتف</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between gap-4">
              <h3 id="install-guide-title" className="text-lg font-semibold text-slate-900">
                تثبيت Vita Style على هاتفك
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="إغلاق"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-3 text-sm text-slate-600 leading-relaxed">
                <p>لتثبيت التطبيق على الآيفون أو الآيباد مع التحديثات التلقائية:</p>
                <ol className="space-y-2 list-decimal list-inside text-slate-800">
                  <li>
                    اضغط على زر المشاركة{' '}
                    <span className="inline-flex items-center gap-1 font-medium text-[#0B3B2E]">
                      <Share2 className="w-4 h-4 inline" /> (Share)
                    </span>{' '}
                    في شريط متصفح Safari.
                  </li>
                  <li>مرر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</li>
                  <li>اضغط <strong>إضافة</strong> ليظهر التطبيق بأيقونته الكاملة على شاشتك.</li>
                </ol>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-slate-600 leading-relaxed">
                <p>لتثبيت التطبيق على أندرويد أو سطح المكتب:</p>
                <ol className="space-y-2 list-decimal list-inside text-slate-800">
                  <li>افتح قائمة المتصفح (النقاط الثلاث أعلى الشاشة).</li>
                  <li>اختر <strong>تثبيت التطبيق (Install App)</strong> أو <strong>الإضافة إلى الشاشة الرئيسية</strong>.</li>
                  <li>بعد التثبيت، ستصلك كل التحديثات القادمة مباشرة عند فتح التطبيق.</li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-[#0B3B2E] py-2.5 text-sm font-medium text-white hover:bg-[#082D23] transition-colors"
            >
              فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-40 flex items-center gap-2.5 rounded-xl bg-amber-700 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>أنت غير متصل بالإنترنت — يمكنك تصفح سجل الفحوصات المحفوظة</span>
    </div>
  );
};

interface LiveUpdateBannerProps {
  visible: boolean;
  version?: string;
  onApply: () => void;
}

export const LiveUpdateBanner: React.FC<LiveUpdateBannerProps> = ({ visible, version, onApply }) => {
  if (!visible) return null;

  return (
    <div className="bg-[#0B3B2E] text-white border-b border-emerald-900">
      <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <RefreshCw className="w-4 h-4 shrink-0 text-emerald-300" />
          <span>
            تتوفر نسخة محدثة من Vita Style {version ? `(${version})` : ''} جاهزة للتطبيق الفوري.
          </span>
        </div>
        <button
          type="button"
          onClick={onApply}
          className="px-3.5 py-1.5 rounded-lg bg-white text-[#0B3B2E] text-xs font-semibold hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0"
        >
          تحديث الآن
        </button>
      </div>
    </div>
  );
};
