import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppState,
  FoodItemDB,
  MealLogEntry,
  MealSlot,
  QuickMealPreset,
} from '../types';
import { KOREAN_FOOD_DB } from '../data/koreanFoodDb';
import {
  addDaysISO,
  calculateNutritionTargets,
  formatKoreanDate,
} from '../utils/nutritionCalc';
import { parseKoreanMealTextOffline, type ParsedMealCandidate } from '../utils/mealParser';

interface DietTabProps {
  state: AppState;
  todayISO: string;
  onAddMeals: (entries: Omit<MealLogEntry, 'id'>[]) => void;
  onDeleteMeal: (mealId: string) => void;
  onQuickAddPreset: (preset: QuickMealPreset, dateISO: string, slot: MealSlot) => void;
  onAddPreset: (preset: Omit<QuickMealPreset, 'id'>) => void;
  onDeletePreset: (presetId: string) => void;
}

type InputMode = 'nlp' | 'search' | 'manual';

const MEAL_SLOTS: { value: MealSlot; label: string }[] = [
  { value: 'breakfast', label: '아침' },
  { value: 'lunch', label: '점심' },
  { value: 'dinner', label: '저녁' },
  { value: 'snack', label: '간식·야간' },
];

const FOOD_CATEGORIES = [
  '전체',
  '단백질·다이어트',
  '일반식',
  '편의점',
  '배달·외식',
  '간식·음료',
] as const;

const NLP_EXAMPLES = [
  '닭가슴살 150g, 햇반 반공기, 계란 2개',
  '그릭요거트 150g, 바나나 1개, 프로틴 음료 1팩',
  '순두부찌개 1인분, 현미밥 반공기, 두부 100g',
];

function getCurrentHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export const DietTab: React.FC<DietTabProps> = ({
  state,
  todayISO,
  onAddMeals,
  onDeleteMeal,
  onQuickAddPreset,
  onAddPreset,
  onDeletePreset,
}) => {
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [selectedSlot, setSelectedSlot] = useState<MealSlot>('lunch');
  const [inputMode, setInputMode] = useState<InputMode>('nlp');

  // Preset edit state
  const [editingPresets, setEditingPresets] = useState(false);
  const [showAddPresetForm, setShowAddPresetForm] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetAmount, setNewPresetAmount] = useState('1팩');
  const [newPresetCal, setNewPresetCal] = useState('');
  const [newPresetCarbs, setNewPresetCarbs] = useState('');
  const [newPresetProtein, setNewPresetProtein] = useState('');
  const [newPresetFat, setNewPresetFat] = useState('');
  const [newPresetLight, setNewPresetLight] = useState(true);
  const [justTappedPreset, setJustTappedPreset] = useState<string | null>(null);

  // NLP parser state
  const [nlpText, setNlpText] = useState('');
  const [nlpLoading, setNlpLoading] = useState(false);
  const [nlpResults, setNlpResults] = useState<ParsedMealCandidate[]>([]);
  const [nlpNotice, setNlpNotice] = useState<string | null>(null);
  const [nlpError, setNlpError] = useState<string | null>(null);

  // Search DB state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<(typeof FOOD_CATEGORIES)[number]>('전체');
  const [selectedFood, setSelectedFood] = useState<FoodItemDB | null>(null);
  const [quantityValue, setQuantityValue] = useState<string>('100');

  // Manual form state
  const [manualName, setManualName] = useState('');
  const [manualAmount, setManualAmount] = useState('1회');
  const [manualCal, setManualCal] = useState('');
  const [manualCarbs, setManualCarbs] = useState('');
  const [manualProtein, setManualProtein] = useState('');
  const [manualFat, setManualFat] = useState('');
  const [saveManualAsPreset, setSaveManualAsPreset] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const targets = calculateNutritionTargets(state.profile);
  const allFoods = useMemo(() => [...state.customFoods, ...KOREAN_FOOD_DB], [state.customFoods]);

  const dateMeals = useMemo(
    () => state.meals.filter((m) => m.date === selectedDate),
    [state.meals, selectedDate]
  );

  const totals = useMemo(
    () =>
      dateMeals.reduce(
        (acc, m) => ({
          calories: acc.calories + m.calories,
          carbs: acc.carbs + m.carbs,
          protein: acc.protein + m.protein,
          fat: acc.fat + m.fat,
        }),
        { calories: 0, carbs: 0, protein: 0, fat: 0 }
      ),
    [dateMeals]
  );

  const remainingMinProtein = Math.max(0, Math.round((targets.minProteinG - totals.protein) * 10) / 10);
  const proteinPct = Math.min(100, Math.round((totals.protein / Math.max(1, targets.targetProteinG)) * 100));
  const minLinePct = Math.min(100, Math.round((targets.minProteinG / Math.max(1, targets.targetProteinG)) * 100));
  const calPct = Math.min(100, Math.round((totals.calories / Math.max(1, targets.targetCalories)) * 100));

  const filteredFoods = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allFoods.filter((food) => {
      if (selectedCategory !== '전체' && food.category !== selectedCategory) return false;
      if (!q) return true;
      const inName = food.name.toLowerCase().includes(q);
      const inAlias = (food.aliases ?? []).some((a) => a.toLowerCase().includes(q));
      return inName || inAlias;
    });
  }, [allFoods, searchQuery, selectedCategory]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2200);
  };

  const handleTapPreset = (preset: QuickMealPreset) => {
    if (editingPresets) return;
    onQuickAddPreset(preset, selectedDate, selectedSlot);
    setJustTappedPreset(preset.id);
    showToast(`${preset.name} (+단백질 ${preset.protein}g) 기록됨`);
    window.setTimeout(() => {
      setJustTappedPreset((curr) => (curr === preset.id ? null : curr));
    }, 800);
  };

  const handleSaveNewPreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    onAddPreset({
      name: newPresetName.trim(),
      amountLabel: newPresetAmount.trim() || '1회',
      calories: Math.max(0, Math.round(Number(newPresetCal) || 0)),
      carbs: Math.max(0, Math.round((Number(newPresetCarbs) || 0) * 10) / 10),
      protein: Math.max(0, Math.round((Number(newPresetProtein) || 0) * 10) / 10),
      fat: Math.max(0, Math.round((Number(newPresetFat) || 0) * 10) / 10),
      isLightDigest: newPresetLight,
      isCustom: true,
    });
    setNewPresetName('');
    setNewPresetAmount('1팩');
    setNewPresetCal('');
    setNewPresetCarbs('');
    setNewPresetProtein('');
    setNewPresetFat('');
    setShowAddPresetForm(false);
    showToast('자주 먹는 원탭 프리셋에 추가되었습니다');
  };

  const handleParseNaturalLanguage = async () => {
    const trimmed = nlpText.trim();
    if (!trimmed) {
      setNlpError('음식과 수량을 입력해 주세요. (예: 닭가슴살 150g, 햇반 반공기)');
      return;
    }

    setNlpLoading(true);
    setNlpError(null);
    setNlpNotice(null);

    try {
      const response = await fetch('/api/parse-meal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      });

      if (response.ok) {
        const data = (await response.json()) as { items?: ParsedMealCandidate[]; source?: string };
        if (Array.isArray(data.items) && data.items.length > 0) {
          setNlpResults(data.items);
          setNlpNotice('Gemini 영양 분석 엔진으로 자동 계산되었습니다.');
          setNlpLoading(false);
          return;
        }
      }
      // Graceful offline / no-key fallback to built-in Korean parser
      const offlineItems = parseKoreanMealTextOffline(trimmed, allFoods);
      if (offlineItems.length > 0) {
        setNlpResults(offlineItems);
        setNlpNotice('내장 한국 식품 DB 파서로 자동 계산되었습니다.');
      } else {
        setNlpError('음식을 찾지 못했습니다. 식품 DB 검색이나 직접 입력을 이용해 보세요.');
      }
    } catch {
      const offlineItems = parseKoreanMealTextOffline(trimmed, allFoods);
      if (offlineItems.length > 0) {
        setNlpResults(offlineItems);
        setNlpNotice('오프라인 내장 한국 식품 DB 파서로 자동 계산되었습니다.');
      } else {
        setNlpError('음식을 인식하지 못했습니다. 식품 DB 검색을 이용해 보세요.');
      }
    } finally {
      setNlpLoading(false);
    }
  };

  const handleCommitParsedMeals = () => {
    if (nlpResults.length === 0) return;
    const nowTime = getCurrentHHMM();
    const entries: Omit<MealLogEntry, 'id'>[] = nlpResults.map((item) => ({
      date: selectedDate,
      time: nowTime,
      slot: selectedSlot,
      name: item.name,
      amountLabel: item.amountLabel,
      calories: item.calories,
      carbs: item.carbs,
      protein: item.protein,
      fat: item.fat,
    }));
    onAddMeals(entries);
    const addedProtein = Math.round(entries.reduce((s, e) => s + e.protein, 0) * 10) / 10;
    setNlpText('');
    setNlpResults([]);
    setNlpNotice(null);
    showToast(`${entries.length}개 음식 (+단백질 ${addedProtein}g) 기록 완료`);
  };

  const handleSelectFoodFromDB = (food: FoodItemDB) => {
    setSelectedFood(food);
    setQuantityValue(String(food.baseAmount));
  };

  const computedFoodPreview = useMemo(() => {
    if (!selectedFood) return null;
    const qty = Math.max(0.1, Number(quantityValue) || selectedFood.baseAmount);
    const mult = qty / selectedFood.baseAmount;
    return {
      amountLabel: selectedFood.unit === 'g' ? `${qty}g` : `${qty}${selectedFood.unit}`,
      calories: Math.round(selectedFood.calories * mult),
      carbs: Math.round(selectedFood.carbs * mult * 10) / 10,
      protein: Math.round(selectedFood.protein * mult * 10) / 10,
      fat: Math.round(selectedFood.fat * mult * 10) / 10,
    };
  }, [selectedFood, quantityValue]);

  const handleAddSelectedDBFood = () => {
    if (!selectedFood || !computedFoodPreview) return;
    onAddMeals([
      {
        date: selectedDate,
        time: getCurrentHHMM(),
        slot: selectedSlot,
        name: selectedFood.name,
        amountLabel: computedFoodPreview.amountLabel,
        calories: computedFoodPreview.calories,
        carbs: computedFoodPreview.carbs,
        protein: computedFoodPreview.protein,
        fat: computedFoodPreview.fat,
      },
    ]);
    showToast(`${selectedFood.name} (+단백질 ${computedFoodPreview.protein}g) 추가됨`);
    setSelectedFood(null);
  };

  const handleAddManualMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    const protein = Math.max(0, Math.round((Number(manualProtein) || 0) * 10) / 10);
    const carbs = Math.max(0, Math.round((Number(manualCarbs) || 0) * 10) / 10);
    const fat = Math.max(0, Math.round((Number(manualFat) || 0) * 10) / 10);
    const autoCal = Math.round(carbs * 4 + protein * 4 + fat * 9);
    const calories = manualCal ? Math.max(0, Math.round(Number(manualCal))) : autoCal;

    onAddMeals([
      {
        date: selectedDate,
        time: getCurrentHHMM(),
        slot: selectedSlot,
        name: manualName.trim(),
        amountLabel: manualAmount.trim() || '1회',
        calories,
        carbs,
        protein,
        fat,
      },
    ]);

    if (saveManualAsPreset) {
      onAddPreset({
        name: manualName.trim(),
        amountLabel: manualAmount.trim() || '1회',
        calories,
        carbs,
        protein,
        fat,
        isLightDigest: true,
        isCustom: true,
      });
    }

    setManualName('');
    setManualAmount('1회');
    setManualCal('');
    setManualCarbs('');
    setManualProtein('');
    setManualFat('');
    setSaveManualAsPreset(false);
    showToast(`직접 입력 식단 (+단백질 ${protein}g) 저장됨`);
  };

  return (
    <div className="space-y-5">
      {/* Header + Date Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">식단 & 단백질 기록</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            원탭 프리셋 · 자연어 자동 계산 · 70종 한국 식품 DB
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysISO(d, -1))}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="이전 날짜"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayISO)}
            className="min-h-[40px] px-2.5 text-xs font-semibold text-slate-800 whitespace-nowrap"
          >
            {selectedDate === todayISO ? `오늘 · ${formatKoreanDate(selectedDate)}` : formatKoreanDate(selectedDate)}
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysISO(d, 1))}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="다음 날짜"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Inline Feedback Toast */}
      {toastMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">
          {toastMsg}
        </div>
      )}

      {/* Real-time Protein Defense + Macro Bar */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-emerald-700">일일 단백질 방어선</span>
            <div className="mt-0.5 flex items-baseline gap-2 tabular-nums">
              <span className="font-mono text-2xl font-bold text-slate-900">
                {Math.round(totals.protein * 10) / 10}g
              </span>
              <span className="text-xs text-slate-500">
                / 최소 {targets.minProteinG}g · 목표 {targets.targetProteinG}g
              </span>
            </div>
          </div>
          <div className="text-right tabular-nums">
            {remainingMinProtein > 0 ? (
              <span className="font-mono text-sm font-bold text-emerald-600">
                방어선까지 {remainingMinProtein}g 남음
              </span>
            ) : (
              <span className="text-sm font-bold text-emerald-700">최소 방어선 확보 완료</span>
            )}
          </div>
        </div>

        {/* Protein Progress Bar with Minimum Threshold Marker */}
        <div className="relative mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
            style={{ width: `${proteinPct}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-slate-900/70"
            style={{ left: `${minLinePct}%` }}
            title={`최소 방어선 ${targets.minProteinG}g`}
          />
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-3.5 text-xs tabular-nums">
          <div>
            <span className="text-slate-500">칼로리 ({calPct}%)</span>
            <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
              {Math.round(totals.calories).toLocaleString()}
              <span className="font-normal text-slate-400"> / {targets.targetCalories.toLocaleString()}</span>
            </p>
          </div>
          <div>
            <span className="text-slate-500">탄수화물</span>
            <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
              {Math.round(totals.carbs)}g
              <span className="font-normal text-slate-400"> / {targets.targetCarbsG}g</span>
            </p>
          </div>
          <div>
            <span className="text-slate-500">지방</span>
            <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
              {Math.round(totals.fat)}g
              <span className="font-normal text-slate-400"> / {targets.targetFatG}g</span>
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Input Tools & Presets */}
        <div className="space-y-5 lg:col-span-7">
          {/* Meal Slot Selector */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3">
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">기록할 끼니</span>
            <div className="grid flex-1 max-w-sm grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
              {MEAL_SLOTS.map((slot) => (
                <button
                  key={slot.value}
                  type="button"
                  onClick={() => setSelectedSlot(slot.value)}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    selectedSlot === slot.value
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {slot.label}
                </button>
              ))}
            </div>
          </div>

          {/* One-Tap Quick Presets */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">원탭 간편 기록 프리셋</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  입맛이 없을 때도 버튼 한 번으로 단백질을 채우세요
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddPresetForm((v) => !v)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  추가
                </button>
                <button
                  type="button"
                  onClick={() => setEditingPresets((v) => !v)}
                  className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap ${
                    editingPresets
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  {editingPresets ? '완료' : '관리'}
                </button>
              </div>
            </div>

            {showAddPresetForm && (
              <form
                onSubmit={handleSaveNewPreset}
                className="mt-3.5 space-y-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="음식 이름 (예: 셀렉스 프로핏)"
                    className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    required
                  />
                  <input
                    type="text"
                    value={newPresetAmount}
                    onChange={(e) => setNewPresetAmount(e.target.value)}
                    placeholder="수량 (예: 1팩 250ml)"
                    className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  />
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={newPresetCal}
                    onChange={(e) => setNewPresetCal(e.target.value)}
                    placeholder="kcal"
                    className="h-11 rounded-lg border border-slate-200 bg-white px-2.5 text-sm tabular-nums"
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={newPresetProtein}
                    onChange={(e) => setNewPresetProtein(e.target.value)}
                    placeholder="단백질(g)"
                    className="h-11 rounded-lg border border-emerald-300 bg-white px-2.5 text-sm font-semibold tabular-nums"
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={newPresetCarbs}
                    onChange={(e) => setNewPresetCarbs(e.target.value)}
                    placeholder="탄수(g)"
                    className="h-11 rounded-lg border border-slate-200 bg-white px-2.5 text-sm tabular-nums"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={newPresetFat}
                    onChange={(e) => setNewPresetFat(e.target.value)}
                    placeholder="지방(g)"
                    className="h-11 rounded-lg border border-slate-200 bg-white px-2.5 text-sm tabular-nums"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={newPresetLight}
                      onChange={(e) => setNewPresetLight(e.target.checked)}
                      className="h-4 w-4 rounded accent-emerald-600"
                    />
                    입맛 없을 때 추천 목록에 표시
                  </label>
                  <button
                    type="submit"
                    className="min-h-[40px] rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-white hover:bg-emerald-600"
                  >
                    프리셋 저장
                  </button>
                </div>
              </form>
            )}

            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {state.quickPresets.map((preset) => {
                const isTapped = justTappedPreset === preset.id;
                return (
                  <div key={preset.id} className="relative">
                    <button
                      type="button"
                      onClick={() => handleTapPreset(preset)}
                      disabled={editingPresets}
                      className={`flex min-h-[76px] w-full flex-col justify-between rounded-xl border p-3 text-left transition-all ${
                        editingPresets
                          ? 'border-dashed border-slate-300 bg-slate-50/70'
                          : isTapped
                            ? 'border-emerald-500 bg-emerald-50'
                            : 'border-slate-200 bg-[#F8FAFC] hover:border-emerald-300 hover:bg-emerald-50/30 active:scale-[0.98]'
                      }`}
                    >
                      <span className="pr-4 text-xs font-semibold leading-snug text-slate-900 line-clamp-2">
                        {preset.name}
                      </span>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
                        <span className="font-mono font-bold text-emerald-700">
                          단 {preset.protein}g
                        </span>
                        <span className="font-mono text-slate-500">{preset.calories}kcal</span>
                      </div>
                    </button>
                    {editingPresets && (
                      <button
                        type="button"
                        onClick={() => onDeletePreset(preset.id)}
                        className="absolute -top-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-rose-500 text-white shadow-sm hover:bg-rose-600"
                        aria-label={`${preset.name} 삭제`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Smart Input Card: Natural Language / Korean DB Search / Direct Input */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setInputMode('nlp')}
                className={`min-h-[42px] rounded-lg px-2 text-xs font-semibold transition-all whitespace-nowrap ${
                  inputMode === 'nlp' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                자연어 자동 계산
              </button>
              <button
                type="button"
                onClick={() => setInputMode('search')}
                className={`min-h-[42px] rounded-lg px-2 text-xs font-semibold transition-all whitespace-nowrap ${
                  inputMode === 'search' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                식품 DB ({allFoods.length})
              </button>
              <button
                type="button"
                onClick={() => setInputMode('manual')}
                className={`min-h-[42px] rounded-lg px-2 text-xs font-semibold transition-all whitespace-nowrap ${
                  inputMode === 'manual' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                직접 입력
              </button>
            </div>

            {/* MODE 1: Natural Language Auto-Calculator */}
            {inputMode === 'nlp' && (
              <div className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    먹은 음식을 편하게 적어주세요
                  </label>
                  <textarea
                    rows={3}
                    value={nlpText}
                    onChange={(e) => setNlpText(e.target.value)}
                    placeholder="예: 닭가슴살 150g, 햇반 반공기, 계란 2개"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {NLP_EXAMPLES.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => setNlpText(ex)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleParseNaturalLanguage}
                  disabled={nlpLoading}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-white transition-colors hover:bg-emerald-600 disabled:opacity-60"
                >
                  {nlpLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      칼로리 · 탄단지 자동 계산 중...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      자동 계산하기
                    </>
                  )}
                </button>

                {nlpError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {nlpError}
                  </p>
                )}

                {nlpResults.length > 0 && (
                  <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-emerald-800">
                        {nlpNotice ?? '분석 결과 확인'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setNlpResults([])}
                        className="text-xs text-slate-500 hover:text-slate-800"
                      >
                        지우기
                      </button>
                    </div>

                    <div className="divide-y divide-emerald-100 rounded-xl bg-white px-3.5">
                      {nlpResults.map((item, idx) => (
                        <div key={`${item.name}-${idx}`} className="flex items-center justify-between gap-2 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {item.name}
                              <span className="ml-1.5 text-xs font-normal text-slate-500">
                                {item.amountLabel}
                              </span>
                            </p>
                            <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                              {item.calories}kcal · 탄 {item.carbs}g ·{' '}
                              <strong className="text-emerald-700">단 {item.protein}g</strong> · 지 {item.fat}g
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setNlpResults((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                            aria-label="항목 제외"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 tabular-nums">
                      <span>
                        합계:{' '}
                        {Math.round(nlpResults.reduce((s, r) => s + r.calories, 0))} kcal · 단백질{' '}
                        <span className="text-emerald-700">
                          {Math.round(nlpResults.reduce((s, r) => s + r.protein, 0) * 10) / 10}g
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={handleCommitParsedMeals}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Check className="h-4 w-4" />
                        식단에 일괄 추가
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* MODE 2: Korean Food DB Search */}
            {inputMode === 'search' && (
              <div className="mt-4 space-y-3.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="음식명 검색 (예: 닭가슴살, 햇반, 순두부, 서브웨이, 삼각김밥)"
                    className="h-12 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pr-3 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Category Filter Buttons */}
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                  {FOOD_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selectedCategory === cat
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Selected Food Quantity Calculator */}
                {selectedFood && computedFoodPreview && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/50 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{selectedFood.name}</p>
                        <p className="text-xs text-slate-500">
                          기준 {selectedFood.baseAmount}
                          {selectedFood.unit}당 {selectedFood.calories}kcal · 단백질 {selectedFood.protein}g
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedFood(null)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0.1"
                          step={selectedFood.unit === 'g' ? '10' : '0.5'}
                          value={quantityValue}
                          onChange={(e) => setQuantityValue(e.target.value)}
                          className="h-11 w-24 rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm font-bold text-slate-900 tabular-nums"
                        />
                        <span className="text-sm font-semibold text-slate-700">{selectedFood.unit}</span>
                      </div>

                      <div className="flex gap-1">
                        {(selectedFood.unit === 'g'
                          ? [50, 100, 150, 200]
                          : [0.5, 1, 1.5, 2]
                        ).map((presetQty) => (
                          <button
                            key={presetQty}
                            type="button"
                            onClick={() => setQuantityValue(String(presetQty))}
                            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:border-emerald-400 tabular-nums"
                          >
                            {presetQty}
                            {selectedFood.unit}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/60 pt-3">
                      <div className="font-mono text-xs text-slate-700 tabular-nums">
                        <strong className="text-sm text-slate-900">{computedFoodPreview.calories} kcal</strong>
                        {' · '}탄 {computedFoodPreview.carbs}g ·{' '}
                        <strong className="text-emerald-700">단 {computedFoodPreview.protein}g</strong> · 지{' '}
                        {computedFoodPreview.fat}g
                      </div>
                      <button
                        type="button"
                        onClick={handleAddSelectedDBFood}
                        className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-white hover:bg-emerald-600"
                      >
                        <Plus className="h-4 w-4" />
                        식단에 추가
                      </button>
                    </div>
                  </div>
                )}

                {/* Searchable List */}
                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200/80">
                  {filteredFoods.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      일치하는 음식이 없습니다. &lsquo;직접 입력&rsquo; 탭에서 추가해 보세요.
                    </div>
                  ) : (
                    filteredFoods.map((food) => {
                      const isSelected = selectedFood?.id === food.id;
                      return (
                        <button
                          key={food.id}
                          type="button"
                          onClick={() => handleSelectFoodFromDB(food)}
                          className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                            isSelected ? 'bg-emerald-50/70' : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">{food.name}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {food.category} · {food.baseAmount}
                              {food.unit} 기준
                            </p>
                          </div>
                          <div className="shrink-0 text-right font-mono tabular-nums">
                            <p className="text-xs font-bold text-emerald-700">단백질 {food.protein}g</p>
                            <p className="text-[11px] text-slate-500">{food.calories} kcal</p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* MODE 3: Manual Direct Entry */}
            {inputMode === 'manual' && (
              <form onSubmit={handleAddManualMeal} className="mt-4 space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-slate-600">
                    음식 이름
                    <input
                      type="text"
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      placeholder="예: 닭가슴살 스테이크"
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-600">
                    섭취량
                    <input
                      type="text"
                      value={manualAmount}
                      onChange={(e) => setManualAmount(e.target.value)}
                      placeholder="예: 1팩 (120g)"
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <label className="block text-xs font-medium text-emerald-700">
                    단백질 (g)
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={manualProtein}
                      onChange={(e) => setManualProtein(e.target.value)}
                      placeholder="24"
                      className="mt-1 h-11 w-full rounded-xl border border-emerald-300 bg-white px-3 font-mono text-sm font-bold tabular-nums"
                      required
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-600">
                    탄수화물 (g)
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={manualCarbs}
                      onChange={(e) => setManualCarbs(e.target.value)}
                      placeholder="10"
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-600">
                    지방 (g)
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={manualFat}
                      onChange={(e) => setManualFat(e.target.value)}
                      placeholder="4"
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-600">
                    칼로리 (비우면 자동)
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={manualCal}
                      onChange={(e) => setManualCal(e.target.value)}
                      placeholder="자동 계산"
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                </div>

                <label className="flex items-center gap-2 pt-1 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={saveManualAsPreset}
                    onChange={(e) => setSaveManualAsPreset(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  자주 먹는 원탭 프리셋에도 함께 등록
                </label>

                <button
                  type="submit"
                  className="h-12 w-full rounded-xl bg-emerald-500 text-sm font-semibold text-white hover:bg-emerald-600"
                >
                  식단 기록 추가하기
                </button>
              </form>
            )}
          </section>
        </div>

        {/* Right Column: Logged Meals Timeline for Selected Date */}
        <div className="lg:col-span-5">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {selectedDate === todayISO ? '오늘의 식단 기록' : `${formatKoreanDate(selectedDate)} 식단`}
              </h2>
              <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                총 {dateMeals.length}건
              </span>
            </div>

            {dateMeals.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-10 text-center">
                <p className="text-sm font-semibold text-slate-700">기록된 식단이 없습니다</p>
                <p className="mt-1 text-xs text-slate-500">
                  위 원탭 프리셋이나 자연어 자동 계산으로 첫 단백질을 채워보세요.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {MEAL_SLOTS.map((slotObj) => {
                  const slotMeals = dateMeals.filter((m) => m.slot === slotObj.value);
                  if (slotMeals.length === 0) return null;
                  const slotProtein = Math.round(slotMeals.reduce((s, m) => s + m.protein, 0) * 10) / 10;
                  const slotCal = Math.round(slotMeals.reduce((s, m) => s + m.calories, 0));

                  return (
                    <div key={slotObj.value}>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 text-xs">
                        <span className="font-bold text-slate-800">{slotObj.label}</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {slotCal} kcal · <strong className="text-emerald-700">단 {slotProtein}g</strong>
                        </span>
                      </div>

                      <ul className="divide-y divide-slate-100">
                        {slotMeals.map((meal) => (
                          <li
                            key={meal.id}
                            className="flex items-center justify-between gap-2 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {meal.name}
                              </p>
                              <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                                {meal.time} · {meal.amountLabel} · {meal.calories}kcal · 탄 {meal.carbs} ·{' '}
                                <strong className="text-emerald-700">단 {meal.protein}g</strong> · 지 {meal.fat}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteMeal(meal.id)}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              aria-label={`${meal.name} 삭제`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
