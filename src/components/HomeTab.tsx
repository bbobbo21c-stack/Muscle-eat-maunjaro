import React, { useState } from 'react';
import {
  Check,
  ChevronRight,
  Clock,
  Droplets,
  Dumbbell,
  Plus,
  ShieldCheck,
  Syringe,
  Utensils,
} from 'lucide-react';
import type {
  AppState,
  AppetiteState,
  QuickMealPreset,
  ShiftType,
  TabId,
} from '../types';
import {
  calculateNutritionTargets,
  formatKoreanDate,
  getAutoShiftForDate,
  getMounjaroStatus,
  getShiftTimelineGuide,
} from '../utils/nutritionCalc';
import { ProteinGauge } from './ProteinGauge';

interface HomeTabProps {
  state: AppState;
  todayISO: string;
  onQuickAddPreset: (preset: QuickMealPreset) => void;
  onUpdateAppetite: (appetite: AppetiteState) => void;
  onAddWater: (deltaMl: number) => void;
  onOverrideTodayShift: (shift: ShiftType | undefined) => void;
  onLogInjection: (dateISO: string, dosageMg: number, note?: string) => void;
  onNavigate: (tab: TabId) => void;
}

const DOSE_OPTIONS = [2.5, 5, 7.5, 10, 12.5, 15];

const APPETITE_OPTIONS: { value: AppetiteState; label: string }[] = [
  { value: 'none', label: '식욕 거의 없음' },
  { value: 'normal', label: '보통' },
  { value: 'recovered', label: '식욕 회복됨' },
];

const SHIFT_BUTTONS: { value: ShiftType; label: string }[] = [
  { value: 'day', label: '주간' },
  { value: 'night', label: '야간' },
  { value: 'off1', label: '휴무1' },
  { value: 'off2', label: '휴무2' },
];

export const HomeTab: React.FC<HomeTabProps> = ({
  state,
  todayISO,
  onQuickAddPreset,
  onUpdateAppetite,
  onAddWater,
  onOverrideTodayShift,
  onLogInjection,
  onNavigate,
}) => {
  const [showShotEditor, setShowShotEditor] = useState(false);
  const [shotDate, setShotDate] = useState(state.mounjaro.lastInjectionDate);
  const [shotDose, setShotDose] = useState(state.mounjaro.dosageMg);
  const [shotNote, setShotNote] = useState('');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const targets = calculateNutritionTargets(state.profile);
  const mounjaroStatus = getMounjaroStatus(state.mounjaro, todayISO);

  const todayCondition = state.dailyConditions[todayISO] ?? {
    appetite: 'normal' as AppetiteState,
    waterMl: 0,
  };

  const autoShift = getAutoShiftForDate(state.shiftConfig, todayISO);
  const activeShift = todayCondition.shiftOverride ?? autoShift;
  const shiftGuide = getShiftTimelineGuide(activeShift, state.shiftConfig);

  const todayMeals = state.meals.filter((m) => m.date === todayISO);
  const totals = todayMeals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      carbs: acc.carbs + m.carbs,
      protein: acc.protein + m.protein,
      fat: acc.fat + m.fat,
    }),
    { calories: 0, carbs: 0, protein: 0, fat: 0 }
  );

  const remainingMinProtein = Math.max(0, Math.round((targets.minProteinG - totals.protein) * 10) / 10);
  const remainingTargetProtein = Math.max(0, Math.round((targets.targetProteinG - totals.protein) * 10) / 10);
  const remainingCalories = Math.max(0, Math.round(targets.targetCalories - totals.calories));

  const calPct = Math.min(100, Math.round((totals.calories / Math.max(1, targets.targetCalories)) * 100));
  const carbPct = Math.min(100, Math.round((totals.carbs / Math.max(1, targets.targetCarbsG)) * 100));
  const fatPct = Math.min(100, Math.round((totals.fat / Math.max(1, targets.targetFatG)) * 100));
  const waterPct = Math.min(100, Math.round((todayCondition.waterMl / 2000) * 100));

  const lightPresets = state.quickPresets.filter((p) => p.isLightDigest && p.protein > 0).slice(0, 3);

  const handleQuickTap = (preset: QuickMealPreset) => {
    onQuickAddPreset(preset);
    setJustAddedId(preset.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === preset.id ? null : curr));
    }, 900);
  };

  const handleSaveShot = (e: React.FormEvent) => {
    e.preventDefault();
    onLogInjection(shotDate, shotDose, shotNote.trim() || undefined);
    setShotNote('');
    setShowShotEditor(false);
  };

  const latestWorkoutToday = state.workouts.find((w) => w.date === todayISO);
  const completedSetsToday = latestWorkoutToday
    ? latestWorkoutToday.exercises.reduce(
        (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
        0
      )
    : 0;
  const totalSetsToday = latestWorkoutToday
    ? latestWorkoutToday.exercises.reduce((sum, ex) => sum + ex.sets.length, 0)
    : 0;

  return (
    <div className="space-y-5">
      {/* Date & Quick Summary Header */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {formatKoreanDate(todayISO)} · {shiftGuide.label} · 마운자로 투여 {mounjaroStatus.dayNumber}일차
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            오늘의 근손실 방어 현황
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('diet')}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-600 active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          식단 기록
        </button>
      </div>

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Primary Column: Protein Defense Anchor + Quick Presets */}
        <div className="space-y-5 lg:col-span-7">
          {/* FOCAL ANCHOR: Daily Minimum Protein Defense Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>일일 최소 단백질 방어선</span>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  체중 {state.profile.currentWeightKg}kg 기준 · 최소 {targets.minProteinG}g (1.6g/kg) · 목표 {targets.targetProteinG}g ({state.profile.proteinMultiplier}g/kg)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="min-h-[36px] text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                목표 조정
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
              <ProteinGauge
                currentG={totals.protein}
                minDefenseG={targets.minProteinG}
                targetG={targets.targetProteinG}
              />

              <div className="w-full flex-1 space-y-4">
                <div>
                  {remainingMinProtein > 0 ? (
                    <>
                      <p className="text-xs font-medium text-slate-500">최소 방어선까지 남은 단백질</p>
                      <p className="mt-0.5 font-mono text-3xl font-bold tracking-tight text-emerald-600 tabular-nums">
                        {remainingMinProtein}g
                        <span className="ml-1.5 font-sans text-sm font-medium text-slate-500">
                          남음
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        근성장 최적 목표({targets.targetProteinG}g)까지는 {remainingTargetProtein}g 더 필요해요.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-emerald-700">근손실 방어선 사수 완료</p>
                      <p className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                        {remainingTargetProtein > 0
                          ? `최적 목표까지 ${remainingTargetProtein}g`
                          : '오늘 단백질 목표 완벽 달성'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        최소 방어선({targets.minProteinG}g)을 넘어 근육을 안전하게 지키고 있습니다.
                      </p>
                    </>
                  )}
                </div>

                {/* Secondary Calorie & Macro Summary */}
                <div className="space-y-2.5 border-t border-slate-100 pt-3.5">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600">섭취 칼로리</span>
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {Math.round(totals.calories).toLocaleString()} / {targets.targetCalories.toLocaleString()} kcal
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-800 transition-all duration-300"
                        style={{ width: `${calPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">탄수화물</span>
                        <span className="font-mono font-medium text-slate-700 tabular-nums">
                          {Math.round(totals.carbs)}/{targets.targetCarbsG}g
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-teal-500 transition-all duration-300"
                          style={{ width: `${carbPct}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">지방</span>
                        <span className="font-mono font-medium text-slate-700 tabular-nums">
                          {Math.round(totals.fat)}/{targets.targetFatG}g
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-slate-400 transition-all duration-300"
                          style={{ width: `${fatPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Quiet BMR / TDEE strip */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-xs text-slate-500 tabular-nums">
              <span>
                기초대사량(BMR) <strong className="font-mono text-slate-800">{targets.bmr.toLocaleString()} kcal</strong> · {targets.bmrMethod}
              </span>
              <span>
                유지(TDEE) <strong className="font-mono text-slate-800">{targets.tdee.toLocaleString()} kcal</strong> · 남은 여유 <strong className="font-mono text-slate-800">{remainingCalories.toLocaleString()} kcal</strong>
              </span>
            </div>
          </section>

          {/* One-Tap High Protein Quick Logging */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">입맛 없을 때 원탭 단백질 기록</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  탭 한 번으로 오늘 식단에 즉시 합산됩니다
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('diet')}
                className="inline-flex min-h-[36px] items-center gap-0.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 whitespace-nowrap shrink-0"
              >
                전체 식단
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {state.quickPresets.slice(0, 6).map((preset) => {
                const isAdded = justAddedId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleQuickTap(preset)}
                    className={`group flex min-h-[72px] flex-col justify-between rounded-xl border p-3 text-left transition-all active:scale-[0.98] ${
                      isAdded
                        ? 'border-emerald-500 bg-emerald-50/70'
                        : 'border-slate-200/90 bg-[#F8FAFC] hover:border-emerald-300 hover:bg-emerald-50/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-sm font-semibold leading-snug text-slate-900 line-clamp-1">
                        {preset.name}
                      </span>
                      {isAdded ? (
                        <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <Plus className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-emerald-600" />
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs tabular-nums">
                      <span className="font-mono font-bold text-emerald-700">
                        단백질 {preset.protein}g
                      </span>
                      <span className="font-mono text-slate-500">{preset.calories} kcal</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Compact Workout & Today's Meals Snapshot */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onNavigate('workout')}
              className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left transition-colors hover:border-emerald-300"
            >
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Dumbbell className="h-3.5 w-3.5 text-emerald-600" />
                  <span>오늘 머신 근력운동</span>
                </div>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {latestWorkoutToday ? latestWorkoutToday.routineTitle : '아직 기록 없음'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {latestWorkoutToday
                    ? `${completedSetsToday}/${totalSetsToday} 세트 완료 · 증량 기록 확인`
                    : `추천 시간: ${shiftGuide.workoutWindow}`}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('diet')}
              className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left transition-colors hover:border-emerald-300"
            >
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Utensils className="h-3.5 w-3.5 text-teal-600" />
                  <span>오늘 기록한 식단</span>
                </div>
                <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                  {todayMeals.length}건 · {Math.round(totals.calories).toLocaleString()} kcal
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  자연어 자동 계산 및 70종 한국 식품 DB
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
            </button>
          </div>
        </div>

        {/* Right Secondary Column: Mounjaro Cycle + Appetite Guide + Shift Work Timeline */}
        <div className="space-y-5 lg:col-span-5">
          {/* Mounjaro Cycle & Condition Compact Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700">
                  <Syringe className="h-3.5 w-3.5" />
                  <span>마운자로 투여 주기</span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {mounjaroStatus.dDayLabel}
                  </span>
                  <span className="text-sm font-semibold text-emerald-700 tabular-nums">
                    {state.mounjaro.dosageMg}mg · 투여 {mounjaroStatus.dayNumber}일차
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  다음 투여 예정: {formatKoreanDate(mounjaroStatus.nextDateISO)} · {mounjaroStatus.phaseHint}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShotDate(todayISO);
                  setShotDose(state.mounjaro.dosageMg);
                  setShowShotEditor((v) => !v);
                }}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                {showShotEditor ? '닫기' : '투여 기록'}
              </button>
            </div>

            {/* 7-day progress bar */}
            <div className="mt-3.5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                  style={{ width: `${mounjaroStatus.progressPct}%` }}
                />
              </div>
            </div>

            {showShotEditor && (
              <form
                onSubmit={handleSaveShot}
                className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5"
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs font-medium text-slate-600">
                    투여 날짜
                    <input
                      type="date"
                      value={shotDate}
                      onChange={(e) => setShotDate(e.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                      required
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-600">
                    용량 (mg)
                    <select
                      value={shotDose}
                      onChange={(e) => setShotDose(Number(e.target.value))}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                    >
                      {DOSE_OPTIONS.map((dose) => (
                        <option key={dose} value={dose}>
                          {dose}mg
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <input
                  type="text"
                  value={shotNote}
                  onChange={(e) => setShotNote(e.target.value)}
                  placeholder="메모 (예: 복부 우측, 컨디션 양호)"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  className="h-11 w-full rounded-xl bg-emerald-500 text-sm font-semibold text-white hover:bg-emerald-600"
                >
                  투여 기록 저장하기
                </button>
              </form>
            )}

            {/* Today's Appetite & Condition One-Tap Selector */}
            <div className="mt-4 border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold text-slate-700">오늘의 식욕 · 컨디션 상태</p>
              <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                {APPETITE_OPTIONS.map((opt) => {
                  const active = todayCondition.appetite === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateAppetite(opt.value)}
                      className={`min-h-[42px] rounded-lg px-2 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Actionable Low-Appetite Guide */}
              {todayCondition.appetite === 'none' && (
                <div className="mt-3.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5">
                  <p className="text-xs font-bold text-emerald-900">
                    식욕 저하 대응 가이드 · 액상 단백질과 수분을 먼저 채우세요
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-800/90">
                    고형식이 부담될 때는 씹기 편한 액상 프로틴·그릭요거트·삶은 계란으로 최소 단백질 방어선({targets.minProteinG}g)을 지키고, 물 2L를 나눠 마셔 위장 부담을 줄이세요.
                  </p>

                  {/* Water Quick Counter */}
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-white/90 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Droplets className="h-4 w-4 text-teal-600 shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-slate-800 tabular-nums">
                          수분 섭취 {todayCondition.waterMl.toLocaleString()} / 2,000ml ({waterPct}%)
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddWater(250)}
                      className="min-h-[36px] rounded-lg bg-teal-600 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
                    >
                      +250ml
                    </button>
                  </div>

                  {/* Direct Light-Digest Quick Buttons */}
                  {lightPresets.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {lightPresets.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleQuickTap(preset)}
                          className="min-h-[38px] rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/60"
                        >
                          + {preset.name} ({preset.protein}g)
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {todayCondition.appetite !== 'none' && (
                <div className="mt-3 flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
                    <Droplets className="h-4 w-4 text-teal-600 shrink-0" />
                    <span>
                      오늘 수분 <strong className="font-mono text-slate-900">{todayCondition.waterMl.toLocaleString()}ml</strong> / 2,000ml
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddWater(250)}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-teal-400 hover:text-teal-700 whitespace-nowrap shrink-0"
                  >
                    +250ml
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Shift-Work Synchronized Timeline */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-emerald-600" />
                  <span>교대근무 연동 타임라인</span>
                </div>
                <h2 className="mt-1 text-base font-bold text-slate-900">
                  {shiftGuide.label}
                  <span className="ml-2 text-xs font-medium text-slate-500">
                    {shiftGuide.hoursLabel}
                  </span>
                </h2>
              </div>
              {todayCondition.shiftOverride && (
                <button
                  type="button"
                  onClick={() => onOverrideTodayShift(undefined)}
                  className="text-xs font-medium text-slate-500 underline hover:text-slate-800 whitespace-nowrap shrink-0"
                >
                  자동 복원
                </button>
              )}
            </div>

            {/* One-tap shift selector for today only */}
            <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
              {SHIFT_BUTTONS.map((btn) => {
                const isSelected = activeShift === btn.value;
                return (
                  <button
                    key={btn.value}
                    type="button"
                    onClick={() =>
                      onOverrideTodayShift(btn.value === autoShift ? undefined : btn.value)
                    }
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                      isSelected
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>

            {/* Recommended Workout Window */}
            <div className="mt-4 rounded-xl border border-teal-200/70 bg-teal-50/40 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-teal-800">추천 머신 운동 시간대</span>
                <span className="font-mono text-xs font-bold text-teal-700 tabular-nums">
                  {shiftGuide.workoutWindow}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{shiftGuide.workoutTip}</p>
            </div>

            {/* Meal Timing Timeline */}
            <ol className="mt-4 space-y-3">
              {shiftGuide.meals.map((step, idx) => (
                <li key={idx} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                      {step.time}
                    </span>
                    {idx < shiftGuide.meals.length - 1 && (
                      <div className="mt-1.5 h-full w-px bg-slate-200" />
                    )}
                  </div>
                  <div className="pb-1">
                    <p className="text-sm font-semibold text-slate-900">{step.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
};
