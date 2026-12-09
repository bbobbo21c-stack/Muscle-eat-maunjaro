import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

interface ParsedMealItemResponse {
  name: string;
  amountLabel: string;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/parse-meal', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: '식단 내용을 입력해 주세요.' });
      return;
    }
    if (rawText.length > 500) {
      res.status(400).json({ error: '입력 내용이 너무 깁니다. 500자 이내로 입력해 주세요.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Gemini API 키가 설정되지 않아 내장 한국 식품 DB 파서로 전환할 수 있습니다.',
        code: 'NO_API_KEY',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `다음 한국어 식단 텍스트를 음식별로 분해하고 각 음식의 정확한 섭취량 기준 칼로리(kcal)와 탄수화물(g), 단백질(g), 지방(g)을 추정해 주세요.
한국 식약처(식품안전나라) 및 일반 시판 제품(햇반 210g 기준, 닭가슴살 100g 기준, 삶은 계란 1개 약 50g 등)의 표준 영양성분을 사용하세요.
반공기=0.5공기, 반개=0.5개 등 한국어 분수 표현을 정확히 반영하세요.

입력: "${rawText}"`,
        config: {
          systemInstruction:
            '당신은 한국 임상영양사입니다. 사용자가 입력한 식단 문장에서 개별 음식을 추출해 현실적이고 정확한 칼로리, 탄수화물, 단백질, 지방 수치를 JSON 배열로 반환합니다. 모든 숫자는 소수 첫째 자리 또는 정수로 반환하고 음수가 되지 않도록 합니다.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: {
                      type: Type.STRING,
                      description: '음식명 (한국어, 예: 닭가슴살, 햇반 백미밥)',
                    },
                    amountLabel: {
                      type: Type.STRING,
                      description: '섭취량 표시 (예: 150g, 반공기, 2개)',
                    },
                    calories: {
                      type: Type.NUMBER,
                      description: '칼로리 (kcal)',
                    },
                    carbs: {
                      type: Type.NUMBER,
                      description: '탄수화물 (g)',
                    },
                    protein: {
                      type: Type.NUMBER,
                      description: '단백질 (g)',
                    },
                    fat: {
                      type: Type.NUMBER,
                      description: '지방 (g)',
                    },
                  },
                  required: ['name', 'amountLabel', 'calories', 'carbs', 'protein', 'fat'],
                },
              },
            },
            required: ['items'],
          },
        },
      });

      const jsonText = (response.text ?? '').trim();
      const parsed = JSON.parse(jsonText) as { items?: ParsedMealItemResponse[] };
      const items = Array.isArray(parsed.items)
        ? parsed.items
            .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
            .map((item) => ({
              name: item.name.trim(),
              amountLabel: String(item.amountLabel || '1회').trim(),
              calories: Math.max(0, Math.round(Number(item.calories) || 0)),
              carbs: Math.max(0, Math.round((Number(item.carbs) || 0) * 10) / 10),
              protein: Math.max(0, Math.round((Number(item.protein) || 0) * 10) / 10),
              fat: Math.max(0, Math.round((Number(item.fat) || 0) * 10) / 10),
            }))
        : [];

      if (items.length === 0) {
        res.status(422).json({ error: '음식을 인식하지 못했습니다. 예시처럼 음식명과 양을 함께 적어주세요.' });
        return;
      }

      res.json({ items, source: 'gemini' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      console.error('Gemini parse-meal error:', message);
      res.status(502).json({
        error: 'Gemini API 응답을 불러오지 못했습니다.',
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/parse-inbody', async (req, res) => {
    const rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'image/jpeg';

    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    if (!rawBase64) {
      res.status(400).json({ error: '인바디 결과지 이미지를 업로드해 주세요.' });
      return;
    }
    if (!allowedMimes.includes(mimeType.toLowerCase())) {
      res.status(400).json({ error: 'JPG, PNG, WEBP 형식의 이미지만 분석할 수 있습니다.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Gemini API 키가 설정되어 있지 않아 이미지 자동 추출을 실행할 수 없습니다. Settings > Secrets에서 GEMINI_API_KEY를 확인하거나 아래에 직접 입력해 주세요.',
        code: 'NO_API_KEY',
      });
      return;
    }

    const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
    const normalizedMime = mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase();

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: cleanBase64,
              },
            },
            {
              text: `이 인바디(InBody) 또는 체성분 측정 결과지 캡쳐본/사진에서 수치를 정확히 읽어 JSON으로 반환해 주세요.
- weightKg: 체중 (kg)
- skeletalMuscleKg: 골격근량 (kg) — 주의: '근육량(Muscle Mass)'이 아니라 반드시 '골격근량(Skeletal Muscle Mass / SMM)'을 우선 읽고, 골격근량이 따로 없고 근육량만 표기된 앱 캡쳐라면 그 수치를 사용하세요.
- bodyFatPercent: 체지방률 (%) — '%' 단위의 비율 숫자 (예: 24.6)
- date: 이미지에 측정 날짜가 명확히 보이면 YYYY-MM-DD 형식 문자열, 안 보이면 빈 문자열("")
- bodyFatMassKg: 체지방량 (kg)이 보이면 숫자, 없으면 0
- bmrKcal: 기초대사량 (kcal)이 보이면 숫자, 없으면 0
- inbodyScore: 인바디 점수가 보이면 숫자, 없으면 0
- readable: 인바디/체성분 수치(최소 체중 또는 골격근량)를 실제로 읽을 수 있으면 true, 관련 없는 이미지거나 흐려서 못 읽으면 false`,
            },
          ],
        },
        config: {
          systemInstruction:
            '당신은 인바디(InBody) 및 한국 체성분 앱 결과지 판독 전문가입니다. 이미지에 실제로 적힌 숫자만 정확하게 읽고 절대 숫자를 추측하거나 지어내지 마세요. 소수점 첫째 자리까지 정확하게 반환합니다.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              readable: { type: Type.BOOLEAN },
              date: { type: Type.STRING, description: 'YYYY-MM-DD or empty string' },
              weightKg: { type: Type.NUMBER },
              skeletalMuscleKg: { type: Type.NUMBER },
              bodyFatPercent: { type: Type.NUMBER },
              bodyFatMassKg: { type: Type.NUMBER },
              bmrKcal: { type: Type.NUMBER },
              inbodyScore: { type: Type.NUMBER },
            },
            required: ['readable', 'weightKg', 'skeletalMuscleKg', 'bodyFatPercent'],
          },
        },
      });

      const jsonText = (response.text ?? '').trim();
      const parsed = JSON.parse(jsonText) as {
        readable?: boolean;
        date?: string;
        weightKg?: number;
        skeletalMuscleKg?: number;
        bodyFatPercent?: number;
        bodyFatMassKg?: number;
        bmrKcal?: number;
        inbodyScore?: number;
      };

      const weightKg = Math.round((Number(parsed.weightKg) || 0) * 10) / 10;
      const skeletalMuscleKg = Math.round((Number(parsed.skeletalMuscleKg) || 0) * 10) / 10;
      const bodyFatPercent = Math.round((Number(parsed.bodyFatPercent) || 0) * 10) / 10;

      if (!parsed.readable || (weightKg <= 0 && skeletalMuscleKg <= 0 && bodyFatPercent <= 0)) {
        res.status(422).json({
          error: '이미지에서 인바디 수치를 읽지 못했습니다. 체중·골격근량·체지방률이 선명하게 나온 캡쳐본을 올려주세요.',
        });
        return;
      }

      const validDate =
        typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date.trim())
          ? parsed.date.trim()
          : null;

      res.json({
        date: validDate,
        weightKg: weightKg > 0 ? weightKg : null,
        skeletalMuscleKg: skeletalMuscleKg > 0 ? skeletalMuscleKg : null,
        bodyFatPercent: bodyFatPercent > 0 ? bodyFatPercent : null,
        bodyFatMassKg: Number(parsed.bodyFatMassKg) > 0 ? Math.round(Number(parsed.bodyFatMassKg) * 10) / 10 : null,
        bmrKcal: Number(parsed.bmrKcal) > 0 ? Math.round(Number(parsed.bmrKcal)) : null,
        inbodyScore: Number(parsed.inbodyScore) > 0 ? Math.round(Number(parsed.inbodyScore)) : null,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      console.error('Gemini parse-inbody error:', message);
      res.status(502).json({
        error: '인바디 이미지 분석 중 오류가 발생했습니다. 잠시 후 다시 시도하거나 직접 입력해 주세요.',
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MintBalance server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
