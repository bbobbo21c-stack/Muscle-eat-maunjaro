import type { FoodItemDB } from '../types';

export interface ParsedMealCandidate {
  name: string;
  amountLabel: string;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
  matchedFoodId?: string;
}

const KOREAN_FRACTIONS: { regex: RegExp; value: number }[] = [
  { regex: /반\s*(공기|개|알|팩|병|인분|줄|조각|잔|접시|마리)?/g, value: 0.5 },
  { regex: /한\s*(공기|개|알|팩|병|인분|줄|조각|잔|접시|마리)/g, value: 1 },
  { regex: /두\s*(공기|개|알|팩|병|인분|줄|조각|잔|접시|마리)/g, value: 2 },
  { regex: /세\s*(공기|개|알|팩|병|인분|줄|조각|잔|접시|마리)/g, value: 3 },
  { regex: /네\s*(공기|개|알|팩|병|인분|줄|조각|잔|접시|마리)/g, value: 4 },
];

function extractQuantity(segment: string, food: FoodItemDB): { multiplier: number; amountLabel: string } {
  // Check gram/ml patterns like "150g", "200그램", "250ml"
  const gramMatch = segment.match(/(\d+(?:\.\d+)?)\s*(g|그램|ml|미리)/i);
  if (gramMatch) {
    const val = parseFloat(gramMatch[1]);
    if (food.unit === 'g') {
      return { multiplier: val / food.baseAmount, amountLabel: `${val}g` };
    }
    // Approximate gram conversion if unit is 공기 (~210g), 인분 (~200g), 개 (~100g)
    const unitGrams = food.unit === '공기' ? 210 : food.unit === '인분' ? 200 : food.unit === '팩' ? 200 : 100;
    return { multiplier: val / unitGrams, amountLabel: `${val}g` };
  }

  // Check slash fractions like 1/2공기, 2/3공기
  const fracMatch = segment.match(/(\d+)\s*\/\s*(\d+)\s*(공기|개|알|팩|병|인분|줄|조각|잔)?/);
  if (fracMatch) {
    const num = parseFloat(fracMatch[1]);
    const den = parseFloat(fracMatch[2]) || 1;
    const ratio = num / den;
    const unitLabel = fracMatch[3] || food.unit;
    return { multiplier: ratio / food.baseAmount, amountLabel: `${fracMatch[1]}/${fracMatch[2]}${unitLabel}` };
  }

  // Check explicit numeric counts like "2개", "1.5팩", "0.5공기"
  const countMatch = segment.match(/(\d+(?:\.\d+)?)\s*(개|알|공기|팩|병|인분|줄|조각|잔|스쿱|캔|봉지|장)/);
  if (countMatch) {
    const qty = parseFloat(countMatch[1]);
    const unitLabel = countMatch[2];
    if (food.unit === 'g') {
      // e.g. 닭가슴살 1팩 -> ~100g
      return { multiplier: qty, amountLabel: `${qty}${unitLabel}` };
    }
    return { multiplier: qty / food.baseAmount, amountLabel: `${qty}${unitLabel}` };
  }

  // Check Korean word quantities like "반공기", "한개", "두개"
  for (const item of KOREAN_FRACTIONS) {
    item.regex.lastIndex = 0;
    const match = item.regex.exec(segment);
    if (match) {
      const unitText = match[1] || food.unit;
      const mult = food.unit === 'g' ? item.value : item.value / food.baseAmount;
      return {
        multiplier: mult,
        amountLabel: item.value === 0.5 ? `반${unitText}` : `${item.value}${unitText}`,
      };
    }
  }

  // Default 1 base serving
  return {
    multiplier: 1,
    amountLabel: food.unit === 'g' ? `${food.baseAmount}g` : `${food.baseAmount}${food.unit}`,
  };
}

function scoreFoodMatch(cleanQuery: string, food: FoodItemDB): number {
  const normalizedQuery = cleanQuery.replace(/\s+/g, '').toLowerCase();
  if (!normalizedQuery) return 0;

  const candidates = [food.name, ...(food.aliases ?? [])].map((c) => c.replace(/\s+/g, '').toLowerCase());
  let best = 0;

  for (const cand of candidates) {
    if (cand === normalizedQuery) return 100;
    if (normalizedQuery.includes(cand) && cand.length >= 2) {
      best = Math.max(best, 80 + cand.length);
    } else if (cand.includes(normalizedQuery) && normalizedQuery.length >= 2) {
      best = Math.max(best, 65 + normalizedQuery.length);
    }
  }

  return best;
}

export function parseKoreanMealTextOffline(text: string, allFoods: FoodItemDB[]): ParsedMealCandidate[] {
  const segments = text
    .split(/[,+\n/·]+|(?:\s+하고\s+)|(?:\s+이랑\s+)|(?:\s+랑\s+)|(?:\s+와\s+)|(?:\s+과\s+)/)
    .map((s) => s.trim())
    .filter(Boolean);

  const results: ParsedMealCandidate[] = [];

  for (const rawSeg of segments) {
    // Strip quantity tokens to match food name cleanly
    const stripped = rawSeg
      .replace(/(\d+(?:\.\d+)?)\s*(g|그램|ml|미리|개|알|공기|팩|병|인분|줄|조각|잔|스쿱|캔|봉지|장)/gi, '')
      .replace(/(\d+)\s*\/\s*(\d+)\s*(공기|개|알|팩|병|인분|줄|조각|잔)?/g, '')
      .replace(/(반|한|두|세|네)\s*(공기|개|알|팩|병|인분|줄|조각|잔|접시|마리)/g, '')
      .replace(/반$/g, '')
      .trim();

    let bestFood: FoodItemDB | null = null;
    let bestScore = 0;

    for (const food of allFoods) {
      const score = Math.max(scoreFoodMatch(stripped, food), scoreFoodMatch(rawSeg, food));
      if (score > bestScore) {
        bestScore = score;
        bestFood = food;
      }
    }

    if (bestFood && bestScore >= 60) {
      const { multiplier, amountLabel } = extractQuantity(rawSeg, bestFood);
      const safeMult = Math.max(0.1, multiplier);
      results.push({
        name: bestFood.name,
        amountLabel,
        calories: Math.round(bestFood.calories * safeMult),
        carbs: Math.round(bestFood.carbs * safeMult * 10) / 10,
        protein: Math.round(bestFood.protein * safeMult * 10) / 10,
        fat: Math.round(bestFood.fat * safeMult * 10) / 10,
        matchedFoodId: bestFood.id,
      });
    } else if (stripped.length >= 2) {
      // Unmatched fallback estimate flagged cleanly with food name so user can adjust
      results.push({
        name: `${stripped} (추정)`,
        amountLabel: '1회',
        calories: 200,
        carbs: 20,
        protein: 12,
        fat: 8,
      });
    }
  }

  return results;
}
