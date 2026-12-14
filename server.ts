import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const APP_VERSION = '2.2.0';
const RELEASED_AT = '2026-12-14T05:36:00Z';
const SERVER_BOOT_ID = Date.now().toString(36);

function getCurrentBuildId(): string {
  try {
    const distIndex = path.resolve(__dirname, 'dist', 'index.html');
    if (fs.existsSync(distIndex)) {
      const stat = fs.statSync(distIndex);
      return `${APP_VERSION}-${Math.floor(stat.mtimeMs).toString(36)}`;
    }
  } catch {
    // Fallback to boot id
  }
  return `${APP_VERSION}-${SERVER_BOOT_ID}`;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const analysisSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Concise product or style item name in Arabic (include brand/model if visible).',
    },
    brand: {
      type: Type.STRING,
      description: 'Brand name in original or Arabic script, or "غير محدد" if unknown.',
    },
    category: {
      type: Type.STRING,
      description: 'One of: أدوية وصيدلة, غذاء وأكل, ملابس وأزياء, عناية وبشرة, منتج عام',
    },
    vitaScore: {
      type: Type.INTEGER,
      description: 'Quality/health/style score from 0 to 100.',
    },
    verdictLabel: {
      type: Type.STRING,
      description: 'Short Arabic verdict: ممتاز وموصى به, جيد مع ملاحظات, يُنصح بالحذر, or غير مفضل',
    },
    verdictLevel: {
      type: Type.STRING,
      description: 'Strictly one of: high, medium, low',
    },
    summary: {
      type: Type.STRING,
      description: 'Professional 2 to 3 sentence Arabic expert assessment.',
    },
    highlights: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 to 5 clear positive points or key features in Arabic.',
    },
    warnings: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '0 to 4 warnings, allergens, harsh ingredients, or style mismatches in Arabic.',
    },
    details: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          value: { type: Type.STRING },
        },
        required: ['label', 'value'],
      },
      description: '4 to 6 structured key-value metrics in Arabic (e.g., السعرات، السكر، نوع البشرة، الخامة).',
    },
    recommendations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 3 practical usage, pairing, or healthier alternative tips in Arabic.',
    },
    detectedBarcode: {
      type: Type.STRING,
      description: 'Barcode digits if clearly readable in the image, otherwise empty string.',
    },
  },
  required: [
    'title',
    'brand',
    'category',
    'vitaScore',
    'verdictLabel',
    'verdictLevel',
    'summary',
    'highlights',
    'warnings',
    'details',
    'recommendations',
  ],
};

function sanitizeAnalysis(raw: Record<string, unknown>) {
  const scoreNum = typeof raw.vitaScore === 'number' ? raw.vitaScore : 70;
  const clampedScore = Math.max(0, Math.min(100, Math.round(scoreNum)));
  const levelRaw = String(raw.verdictLevel || 'medium').toLowerCase();
  const verdictLevel = levelRaw === 'high' || levelRaw === 'low' ? levelRaw : 'medium';

  return {
    title: String(raw.title || 'تحليل منتج'),
    brand: String(raw.brand || 'غير محدد'),
    category: String(raw.category || 'منتج عام'),
    vitaScore: clampedScore,
    verdictLabel: String(raw.verdictLabel || 'جيد مع ملاحظات'),
    verdictLevel,
    summary: String(raw.summary || ''),
    highlights: Array.isArray(raw.highlights) ? raw.highlights.map(String) : [],
    warnings: Array.isArray(raw.warnings) ? raw.warnings.map(String) : [],
    details: Array.isArray(raw.details)
      ? raw.details.map((item: unknown) => {
          const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            label: String(obj.label || ''),
            value: String(obj.value || ''),
          };
        })
      : [],
    recommendations: Array.isArray(raw.recommendations) ? raw.recommendations.map(String) : [],
    detectedBarcode: raw.detectedBarcode ? String(raw.detectedBarcode).trim() : undefined,
  };
}

function getFocusInstruction(focusMode: string): string {
  switch (focusMode) {
    case 'medicine':
      return [
        'Focus deeply on pharmaceutical packaging or leaflet inspection:',
        '- Identify the commercial name, active ingredient(s) (المادة الفعالة), strength/dosage (e.g., 500mg), pharmaceutical form (أقراص، شراب، مرهم), and general therapeutic class/indication.',
        '- Highlight key warnings printed or standard for the active ingredient (contraindications, pregnancy/breastfeeding caution, driving drowsiness, common drug interactions) and remind the user to verify the expiry date.',
        '- Always include a clear Arabic safety reminder in warnings or recommendations that this AI scan explains package details and does not replace consulting a physician or pharmacist.',
        '- If the label is blurry or the active ingredient cannot be read with certainty, state that honestly instead of guessing.',
      ].join('\n');
    case 'nutrition':
      return 'Focus deeply on food, meals, and beverages: estimate/read calories, hidden sugars, sodium, fats, palm oil, food additives (E-numbers), allergens, portion quality, and healthy eating suitability.';
    case 'fashion':
      return 'Focus deeply on clothing and outfits: analyze garment type, visible fabric texture or care-tag instructions (cotton/polyester/washing/ironing symbols if shown), stitching/finish quality, color coordination, seasonal suitability, and styling advice.';
    case 'skincare':
      return 'Focus deeply on cosmetic/skincare INCI ingredients, active compounds, fragrance/paraben/sulfate alerts, skin type suitability, and routine pairing.';
    default:
      return 'Automatically detect whether the image shows medicine/pharmaceuticals, food/meals/beverages, clothing/fashion, skincare/cosmetic, or a general product, and apply expert domain analysis accordingly. For any medicine detected, clearly state active ingredients, cautions, and a medical consultation disclaimer.';
  }
}

interface OpenFactsProduct {
  product_name?: string;
  product_name_ar?: string;
  product_name_fr?: string;
  brands?: string;
  categories?: string;
  ingredients_text?: string;
  ingredients_text_ar?: string;
  ingredients_text_fr?: string;
  nutriscore_grade?: string;
  nova_group?: number;
  ecoscore_grade?: string;
  nutriments?: Record<string, number | string>;
  quantity?: string;
  countries?: string;
  image_front_small_url?: string;
}

async function fetchOpenFactsProduct(code: string): Promise<{ found: boolean; sourceDb: string; product?: OpenFactsProduct }> {
  const endpoints = [
    { name: 'Open Food Facts', url: `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json` },
    { name: 'Open Beauty Facts', url: `https://world.openbeautyfacts.org/api/v2/product/${encodeURIComponent(code)}.json` },
  ];

  for (const ep of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(ep.url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'VitaStyle-PWA/2.1 (contact@vitastyle.app)' },
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = (await res.json()) as { status?: number; product?: OpenFactsProduct };
      if (data.status === 1 && data.product) {
        return { found: true, sourceDb: ep.name, product: data.product };
      }
    } catch {
      // Continue to fallback source
    }
  }
  return { found: false, sourceDb: 'none' };
}

function getGs1CountryHint(code: string): string {
  if (code.startsWith('34009') || code.startsWith('3401')) return 'رمز صيدلاني أوروبي/فرنسي (CIP13 - دواء أو مستحضر صيدلاني)';
  const prefix3 = Number(code.slice(0, 3));
  if (Number.isNaN(prefix3)) return 'رمز دولي أو QR';
  if (prefix3 === 613) return 'الجزائر (613)';
  if (prefix3 === 611) return 'المغرب (611)';
  if (prefix3 === 619) return 'تونس (619)';
  if (prefix3 === 622) return 'مصر (622)';
  if (prefix3 === 628) return 'السعودية (628)';
  if (prefix3 === 629) return 'الإمارات (629)';
  if (prefix3 >= 300 && prefix3 <= 379) return 'فرنسا (300-379)';
  if (prefix3 >= 400 && prefix3 <= 440) return 'ألمانيا (400-440)';
  if (prefix3 >= 800 && prefix3 <= 839) return 'إيطاليا (800-839)';
  if (prefix3 >= 840 && prefix3 <= 849) return 'إسبانيا (840-849)';
  if (prefix3 >= 868 && prefix3 <= 869) return 'تركيا (868-869)';
  if (prefix3 >= 690 && prefix3 <= 699) return 'الصين (690-699)';
  if (prefix3 >= 0 && prefix3 <= 139) return 'الولايات المتحدة وكندا';
  return 'رمز تجاري دولي';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));
  app.use('/api', (req: Request, res: Response, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/version', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({
      version: APP_VERSION,
      buildId: getCurrentBuildId(),
      releasedAt: RELEASED_AT,
      notes: [
        'فحص تلقائي للتحديثات ومسح الكاش القديم فور صدور أي نسخة جديدة',
        'إعادة تحميل تلقائية فورية لضمان وصول كل تعديل جديد للمستخدمين',
        'دعم فحص الأدوية والأكل والملابس بالكاميرا والباركود',
      ],
    });
  });

  app.post('/api/analyze', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'خدمة التحليل غير مفعلة حالياً: يرجى التحقق من مفتاح Gemini API في إعدادات المشروع.',
        });
        return;
      }

      const { imageBase64, mimeType, focusMode = 'auto', barcodeHint, notes } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        focusMode?: string;
        barcodeHint?: string;
        notes?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'يرجى إرسال صورة صالحة للتحليل.' });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const validMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

      const prompt = [
        'You are the Vita Style Senior Product, Nutrition, Skincare & Fashion Inspector.',
        getFocusInstruction(focusMode),
        barcodeHint ? `Associated barcode: ${barcodeHint}` : '',
        notes ? `User note: ${notes}` : '',
        'Analyze the attached photo thoroughly and honestly. If text or ingredients are partially unreadable, state that clearly rather than guessing.',
        'Respond strictly in clear, professional Modern Standard Arabic matching the JSON schema.',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: { mimeType: validMime, data: cleanBase64 } },
            { text: prompt },
          ],
        },
        config: {
          systemInstruction:
            'You are Vita Style, a precision product, nutrition, cosmetics, and style analyzer. Provide accurate, practical, non-exaggerated Arabic reports.',
          responseMimeType: 'application/json',
          responseSchema: analysisSchema,
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const result = sanitizeAnalysis(parsed);

      res.json({ result });
    } catch (error) {
      console.error('Analyze API error:', error);
      const message = error instanceof Error ? error.message : 'حدث خطأ أثناء تحليل الصورة.';
      res.status(500).json({ error: `تعذر إتمام التحليل: ${message}` });
    }
  });

  app.post('/api/barcode/analyze', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'خدمة التحليل غير مفعلة حالياً: يرجى التحقق من مفتاح Gemini API في إعدادات المشروع.',
        });
        return;
      }

      const { code, format } = req.body as { code?: string; format?: string };
      const cleanCode = (code || '').trim();

      if (!cleanCode || cleanCode.length < 3 || cleanCode.length > 128) {
        res.status(400).json({ error: 'رمز الباركود غير صالح.' });
        return;
      }

      const lookup = await fetchOpenFactsProduct(cleanCode);
      const originHint = getGs1CountryHint(cleanCode);

      if (lookup.found && lookup.product) {
        const p = lookup.product;
        const contextPayload = JSON.stringify({
          barcode: cleanCode,
          format: format || 'EAN/UPC',
          sourceDatabase: lookup.sourceDb,
          originHint,
          name: p.product_name_ar || p.product_name || p.product_name_fr || '',
          brands: p.brands || '',
          categories: p.categories || '',
          quantity: p.quantity || '',
          nutriscore: p.nutriscore_grade || '',
          novaGroup: p.nova_group || '',
          ingredients: p.ingredients_text_ar || p.ingredients_text || p.ingredients_text_fr || '',
          nutriments: p.nutriments
            ? {
                energy_kcal_100g: p.nutriments['energy-kcal_100g'],
                sugars_100g: p.nutriments.sugars_100g,
                fat_100g: p.nutriments.fat_100g,
                saturated_fat_100g: p.nutriments['saturated-fat_100g'],
                salt_100g: p.nutriments.salt_100g,
                proteins_100g: p.nutriments.proteins_100g,
              }
            : {},
        });

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Analyze this verified barcode product record and produce a structured Vita Style Arabic report:\n${contextPayload}`,
          config: {
            systemInstruction:
              'You are Vita Style. Translate and evaluate the verified product data accurately in Arabic. Never invent missing ingredients.',
            responseMimeType: 'application/json',
            responseSchema: analysisSchema,
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        const result = sanitizeAnalysis(parsed);
        res.json({
          result: {
            ...result,
            barcode: cleanCode,
            databaseMatch: true,
          },
        });
        return;
      }

      // Not found in Open Food / Beauty Facts -> provide honest barcode metadata + guidance
      const fallbackPrompt = `A user scanned barcode/QR "${cleanCode}" (format: ${format || 'unknown'}, GS1 origin prefix: ${originHint}). It was NOT found in Open Food Facts or Open Beauty Facts.
Create an honest Arabic Vita Style barcode inspection report:
- State clearly in the title and summary that the code was read accurately, its country/GS1 prefix (${originHint}), and that it is not yet listed in the public global food/beauty registry (very common for local/regional brands or apparel tags).
- Put a realistic neutral score (50) and verdictLabel "جيد مع ملاحظات".
- In details, list: رقم الباركود, بلد/منطقة التسجيل, نوع الرمز, حالة قاعدة البيانات ("غير مسجل في السجل العام").
- In recommendations, advise the user to tap "تصوير المنتج" (Capture Photo) to analyze the ingredients or item directly with the visual AI detector.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: fallbackPrompt,
        config: {
          systemInstruction:
            'You are Vita Style. Never fabricate a product brand or ingredients for an unlisted barcode. Be transparent and helpful in Arabic.',
          responseMimeType: 'application/json',
          responseSchema: analysisSchema,
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const result = sanitizeAnalysis(parsed);
      res.json({
        result: {
          ...result,
          barcode: cleanCode,
          databaseMatch: false,
        },
      });
    } catch (error) {
      console.error('Barcode API error:', error);
      const message = error instanceof Error ? error.message : 'حدث خطأ أثناء فحص الباركود.';
      res.status(500).json({ error: `تعذر فحص الباركود: ${message}` });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vita Style server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
