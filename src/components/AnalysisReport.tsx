import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Lightbulb,
  QrCode,
  Share2,
} from 'lucide-react';
import type { VitaAnalysisResult } from '../types';

interface AnalysisReportProps {
  result: VitaAnalysisResult;
  onBack: () => void;
  onNewScan: () => void;
}

const SOURCE_LABELS: Record<VitaAnalysisResult['source'], string> = {
  camera: 'كاميرا التصوير',
  upload: 'رفع صورة',
  barcode: 'ماسح الباركود',
};

export const AnalysisReport: React.FC<AnalysisReportProps> = ({
  result,
  onBack,
  onNewScan,
}) => {
  const [copied, setCopied] = useState(false);

  const scoreColor =
    result.verdictLevel === 'high'
      ? '#0B3B2E'
      : result.verdictLevel === 'medium'
      ? '#B45309'
      : '#B91C1C';

  const verdictTextClass =
    result.verdictLevel === 'high'
      ? 'text-[#0B3B2E]'
      : result.verdictLevel === 'medium'
      ? 'text-amber-800'
      : 'text-red-700';

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - result.vitaScore / 100);

  const formattedDate = new Date(result.createdAt).toLocaleDateString('ar-DZ', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const handleShare = async () => {
    const shareText = [
      `تقرير Vita Style: ${result.title}`,
      `التقييم: ${result.vitaScore}/100 (${result.verdictLabel})`,
      `الفئة: ${result.category}`,
      result.summary,
    ].join('\n');

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Vita Style — ${result.title}`,
          text: shareText,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة</span>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleShare}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-4 h-4 text-[#0B3B2E]" /> : <Share2 className="w-4 h-4" />}
            <span>{copied ? 'تم نسخ التقرير' : 'مشاركة التقرير'}</span>
          </button>

          <button
            type="button"
            onClick={onNewScan}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B3B2E] text-white text-xs font-semibold hover:bg-[#082D23] transition-colors whitespace-nowrap shrink-0"
          >
            فحص جديد
          </button>
        </div>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4 flex-1 min-w-0">
            {result.thumbnailDataUrl && (
              <img
                src={result.thumbnailDataUrl}
                alt={result.title}
                referrerPolicy="no-referrer"
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            )}

            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span>{result.category}</span>
                {result.brand && result.brand !== 'غير محدد' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{result.brand}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{SOURCE_LABELS[result.source]}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formattedDate}</span>
              </div>

              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                {result.title}
              </h1>

              {result.barcode && (
                <div className="inline-flex items-center gap-2 text-xs text-slate-600 font-mono tabular-nums pt-0.5">
                  <QrCode className="w-3.5 h-3.5 text-slate-400" />
                  <span dir="ltr">{result.barcode}</span>
                  {typeof result.databaseMatch === 'boolean' && (
                    <span className="font-sans text-slate-500">
                      · {result.databaseMatch ? 'موثق في السجل العالمي' : 'فحص رمز GS1'}
                    </span>
                  )}
                </div>
              )}

              <p className="text-sm sm:text-base text-slate-700 leading-relaxed pt-1">
                {result.summary}
              </p>
            </div>
          </div>

          <div className="flex md:flex-col items-center gap-4 md:gap-2 shrink-0 pt-4 md:pt-0 border-t md:border-t-0 md:border-r border-slate-100 md:pr-8">
            <div className="relative w-24 h-24 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 104 104">
                <circle
                  cx="52"
                  cy="52"
                  r={radius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="8"
                />
                <circle
                  cx="52"
                  cy="52"
                  r={radius}
                  fill="none"
                  stroke={scoreColor}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-slate-900 tabular-nums font-display">
                  {result.vitaScore}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">/ 100</span>
              </div>
            </div>

            <div className="text-right md:text-center">
              <div className="text-xs text-slate-500">التقييم العام</div>
              <div className={`text-sm font-semibold mt-0.5 ${verdictTextClass}`}>
                {result.verdictLabel}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {result.highlights.length > 0 && (
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0B3B2E] shrink-0" />
                <span>نقاط القوة والمزايا</span>
              </h2>
              <ul className="divide-y divide-slate-100">
                {result.highlights.map((item, idx) => (
                  <li key={idx} className="py-2.5 first:pt-0 last:pb-0 text-sm text-slate-700 leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {result.warnings.length > 0 && (
            <section className="bg-white rounded-2xl border border-amber-200 p-6 space-y-3">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>تنبيهات وملاحظات مهمة</span>
              </h2>
              <ul className="divide-y divide-amber-100">
                {result.warnings.map((warn, idx) => (
                  <li key={idx} className="py-2.5 first:pt-0 last:pb-0 text-sm text-slate-800 leading-relaxed">
                    {warn}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {result.recommendations.length > 0 && (
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-[#0B3B2E] shrink-0" />
                <span>توصيات الخبير</span>
              </h2>
              <ul className="divide-y divide-slate-100">
                {result.recommendations.map((rec, idx) => (
                  <li key={idx} className="py-2.5 first:pt-0 last:pb-0 text-sm text-slate-700 leading-relaxed">
                    {rec}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="lg:col-span-5">
          <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">التفاصيل والمواصفات الفنية</h2>
            {result.details.length > 0 ? (
              <dl className="divide-y divide-slate-100">
                {result.details.map((row, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0 flex items-baseline justify-between gap-4">
                    <dt className="text-xs font-medium text-slate-500">{row.label}</dt>
                    <dd className="text-sm font-medium text-slate-900 text-left tabular-nums">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-slate-500">لا توجد بيانات تفصيلية إضافية لهذا العنصر.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
