export type FocusMode = 'auto' | 'medicine' | 'nutrition' | 'fashion' | 'skincare';

export type VerdictLevel = 'high' | 'medium' | 'low';

export interface AnalysisDetail {
  label: string;
  value: string;
}

export interface VitaAnalysisResult {
  id: string;
  source: 'camera' | 'upload' | 'barcode';
  focusMode: FocusMode;
  createdAt: string;
  title: string;
  brand: string;
  category: string;
  vitaScore: number;
  verdictLabel: string;
  verdictLevel: VerdictLevel;
  summary: string;
  highlights: string[];
  warnings: string[];
  details: AnalysisDetail[];
  recommendations: string[];
  barcode?: string;
  databaseMatch?: boolean;
  thumbnailDataUrl?: string;
}

export interface AppVersionInfo {
  version: string;
  buildId: string;
  releasedAt: string;
  notes: string[];
}
