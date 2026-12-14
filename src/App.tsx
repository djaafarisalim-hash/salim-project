import React, { useEffect, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  History,
  Home,
  ImagePlus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AnalysisReport } from './components/AnalysisReport';
import { BarcodeScannerView } from './components/BarcodeScannerView';
import { CameraCaptureView } from './components/CameraCaptureView';
import { HistoryView } from './components/HistoryView';
import { ImageUploadView } from './components/ImageUploadView';
import { LiveUpdateBanner, OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { useLiveUpdates, usePWAInstall } from './hooks/usePWAInstall';
import type { VitaAnalysisResult } from './types';

type ActiveTab = 'home' | 'camera' | 'barcode' | 'upload' | 'history';

const HISTORY_STORAGE_KEY = 'vita_style_history_v1';
const HERO_IMAGE = '/src/assets/images/vita_hero_scanner_1797254011788.jpg';
const SHOWCASE_IMAGE = '/src/assets/images/vita_style_showcase_1797254012613.jpg';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'الرئيسية', icon: Home },
  { id: 'camera', label: 'الكاميرا', icon: Camera },
  { id: 'barcode', label: 'الباركود', icon: QrCode },
  { id: 'upload', label: 'رفع صورة', icon: ImagePlus },
  { id: 'history', label: 'السجل', icon: History },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [activeResult, setActiveResult] = useState<VitaAnalysisResult | null>(null);
  const [history, setHistory] = useState<VitaAnalysisResult[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [showcaseImgFailed, setShowcaseImgFailed] = useState(false);

  const { isInstalled } = usePWAInstall();
  const {
    clientVersion,
    serverVersion,
    updateAvailable,
    checking,
    lastCheckedAt,
    checkForUpdates,
    applyLiveUpdate,
  } = useLiveUpdates();

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 30)));
    } catch {
      // Ignore storage quota issues
    }
  }, [history]);

  const handleNewResult = (result: VitaAnalysisResult) => {
    setHistory((prev) => [result, ...prev.filter((item) => item.id !== result.id)].slice(0, 30));
    setActiveResult(result);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (tab: ActiveTab) => {
    setActiveResult(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F6] text-slate-900">
      <LiveUpdateBanner
        visible={updateAvailable}
        version={serverVersion?.version}
        onApply={applyLiveUpdate}
      />

      <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate('home');
            }}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Vita Style
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {NAV_ITEMS.map((item) => {
              const isActive = !activeResult && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-[#0B3B2E] text-slate-900 font-semibold'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            {isInstalled ? (
              <button
                type="button"
                onClick={() => handleNavigate('camera')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B3B2E] text-white text-xs sm:text-sm font-semibold hover:bg-[#082D23] transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>فحص سريع</span>
              </button>
            ) : (
              <PWAInstallButton compact />
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
        {activeResult ? (
          <AnalysisReport
            result={activeResult}
            onBack={() => setActiveResult(null)}
            onNewScan={() => {
              const sourceTab =
                activeResult.source === 'barcode'
                  ? 'barcode'
                  : activeResult.source === 'upload'
                  ? 'upload'
                  : 'camera';
              handleNavigate(sourceTab);
            }}
          />
        ) : activeTab === 'camera' ? (
          <CameraCaptureView
            onResult={handleNewResult}
            onSwitchToUpload={() => handleNavigate('upload')}
          />
        ) : activeTab === 'barcode' ? (
          <BarcodeScannerView
            onResult={handleNewResult}
            onSwitchToCamera={() => handleNavigate('camera')}
          />
        ) : activeTab === 'upload' ? (
          <ImageUploadView onResult={handleNewResult} />
        ) : activeTab === 'history' ? (
          <HistoryView
            items={history}
            onSelect={(item) => {
              setActiveResult(item);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onDelete={handleDeleteHistory}
            onClearAll={handleClearHistory}
            clientVersion={clientVersion}
            serverVersion={serverVersion}
            updateAvailable={updateAvailable}
            checkingUpdate={checking}
            lastCheckedAt={lastCheckedAt}
            onCheckUpdates={checkForUpdates}
            onApplyUpdate={applyLiveUpdate}
            isInstalled={isInstalled}
          />
        ) : (
          <div className="space-y-10">
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white rounded-3xl border border-slate-200 overflow-hidden">
              <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center space-y-5">
                <div className="text-xs font-medium text-[#0B3B2E]">
                  الكاشف الذكي للمنتجات والأناقة · تحديث مباشر للتطبيق
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-bold text-slate-900 leading-[1.2] max-w-xl">
                  افحص أي منتج أو إطلالة في ثوانٍ بالصورة والباركود
                </h1>

                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">
                  تطبيق متكامل يجمع كاميرا التصوير المباشر، ماسح الباركود السريع، وكاشف الصور الاحترافي لفحص الأدوية، الأكل والمكونات الغذائية، الملابس وتنسيق الأزياء، ومستحضرات العناية بدقة.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleNavigate('camera')}
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-[#0B3B2E] text-white text-sm font-semibold hover:bg-[#082D23] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>تشغيل الكاميرا الذكية</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavigate('barcode')}
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium hover:bg-slate-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <QrCode className="w-4 h-4 shrink-0 text-[#0B3B2E]" />
                    <span>مسح الباركود</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 min-h-[260px] lg:min-h-[400px] bg-slate-100 relative">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="منتجات عناية وتغذية جاهزة للفحص الذكي"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-emerald-50 to-slate-100 text-slate-700">
                    <Sparkles className="w-10 h-10 text-[#0B3B2E] mb-3" />
                    <span className="text-sm font-semibold">Vita Style Studio Inspector</span>
                  </div>
                )}
              </div>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <button
                type="button"
                onClick={() => handleNavigate('camera')}
                className="text-right bg-white rounded-2xl border border-slate-200 p-6 hover:border-[#0B3B2E]/50 transition-colors flex flex-col justify-between gap-4 min-h-[176px]"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#0B3B2E] flex items-center justify-center">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">كاميرا للتصوير الفوري</h2>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    التقط صورة واضحة للمنتج أو قائمة المكونات مع دعم الفلاش وتبديل الكاميرا.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('barcode')}
                className="text-right bg-white rounded-2xl border border-slate-200 p-6 hover:border-[#0B3B2E]/50 transition-colors flex flex-col justify-between gap-4 min-h-[176px]"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#0B3B2E] flex items-center justify-center">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">سكانير الباركود المباشر</h2>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    قراءة تلقائية لرموز الباركود و QR عبر الكاميرا أو الصور مع فحص قاعدة البيانات العالمية.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('upload')}
                className="text-right bg-white rounded-2xl border border-slate-200 p-6 hover:border-[#0B3B2E]/50 transition-colors flex flex-col justify-between gap-4 min-h-[176px]"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#0B3B2E] flex items-center justify-center">
                  <ImagePlus className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">رفع صورة للكاشف الاحترافي</h2>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    اختر تخصص الفحص (تغذية، عناية بالبشرة، أو أزياء) واحصل على تقييم رقمي وتوصيات دقيقة.
                  </p>
                </div>
              </button>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 bg-white min-h-[240px]">
                {!showcaseImgFailed ? (
                  <img
                    src={SHOWCASE_IMAGE}
                    alt="تفاصيل الأناقة والعناية في Vita Style"
                    referrerPolicy="no-referrer"
                    onError={() => setShowcaseImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-100 p-6 text-slate-500 text-sm">
                    Vita Style Lifestyle Analysis
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 text-xs font-medium text-[#0B3B2E]">
                    <RefreshCw className="w-4 h-4" />
                    <span>تحديث مباشر للتطبيقات المثبتة على الهواتف</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                    تحديثات تصل لجمهورك فوراً دون إعادة تحميل التطبيق
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    عند تثبيت Vita Style على الهاتف من خلال زر التثبيت، يتصل التطبيق بالخادم للتحقق من أحدث نسخة بصمت في الخلفية، مع الحفاظ الكامل على سجل الفحوصات المحفوظ على جهاز كل مستخدم.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <ShieldCheck className="w-4 h-4 text-[#0B3B2E]" />
                    <span className="tabular-nums">الإصدار المثبت حالياً: v{clientVersion}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleNavigate('history')}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-xs font-semibold hover:bg-slate-100 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <span>إدارة التحديثات والسجل</span>
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </section>

            {history.length > 0 && (
              <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-base font-semibold text-slate-900">أحدث الفحوصات</h2>
                  <button
                    type="button"
                    onClick={() => handleNavigate('history')}
                    className="text-xs font-semibold text-[#0B3B2E] hover:underline whitespace-nowrap shrink-0"
                  >
                    عرض الكل ({history.length})
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {history.slice(0, 3).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveResult(item);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="w-full py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-right hover:bg-slate-50/70 transition-colors rounded-lg px-2 -mx-2 min-h-[56px]"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{item.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {item.category} · {item.verdictLabel}
                        </div>
                      </div>
                      <span className="text-sm font-bold text-[#0B3B2E] tabular-nums shrink-0">
                        {item.vitaScore}/100
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <nav
        aria-label="التنقل السفلي"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = !activeResult && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  isActive ? 'text-[#0B3B2E] font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] tracking-tight whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
