import React, { useEffect, useState } from 'react';
import {
  Activity,
  Dumbbell,
  Home,
  Settings,
  Utensils,
} from 'lucide-react';
import type {
  AppState,
  AppetiteState,
  BodyMetricEntry,
  MealLogEntry,
  MealSlot,
  QuickMealPreset,
  ShiftScheduleConfig,
  ShiftType,
  TabId,
  UserProfile,
  WorkoutSession,
} from './types';
import {
  createCleanStartState,
  createSampleAppState,
  loadAppState,
  saveAppState,
} from './data/sampleData';
import { getTodayISO } from './utils/nutritionCalc';
import { HomeTab } from './components/HomeTab';
import { DietTab } from './components/DietTab';
import { WorkoutTab } from './components/WorkoutTab';
import { BodyTab } from './components/BodyTab';
import { SettingsTab } from './components/SettingsTab';

const NAV_ITEMS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'diet', label: '식단', icon: Utensils },
  { id: 'workout', label: '운동', icon: Dumbbell },
  { id: 'body', label: '체성분', icon: Activity },
  { id: 'settings', label: '설정', icon: Settings },
];

function getCurrentHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const todayISO = getTodayISO();

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const handleQuickAddPreset = (
    preset: QuickMealPreset,
    dateISO: string = todayISO,
    slot: MealSlot = 'snack'
  ) => {
    const newMeal: MealLogEntry = {
      id: `meal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: dateISO,
      time: getCurrentHHMM(),
      slot,
      name: preset.name,
      amountLabel: preset.amountLabel,
      calories: preset.calories,
      carbs: preset.carbs,
      protein: preset.protein,
      fat: preset.fat,
    };
    setState((prev) => ({
      ...prev,
      meals: [...prev.meals, newMeal],
    }));
  };

  const handleAddMeals = (entries: Omit<MealLogEntry, 'id'>[]) => {
    const stamped: MealLogEntry[] = entries.map((e, idx) => ({
      ...e,
      id: `meal-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    }));
    setState((prev) => ({
      ...prev,
      meals: [...prev.meals, ...stamped],
    }));
  };

  const handleDeleteMeal = (mealId: string) => {
    setState((prev) => ({
      ...prev,
      meals: prev.meals.filter((m) => m.id !== mealId),
    }));
  };

  const handleAddPreset = (preset: Omit<QuickMealPreset, 'id'>) => {
    setState((prev) => ({
      ...prev,
      quickPresets: [
        ...prev.quickPresets,
        { ...preset, id: `preset-custom-${Date.now()}` },
      ],
    }));
  };

  const handleDeletePreset = (presetId: string) => {
    setState((prev) => ({
      ...prev,
      quickPresets: prev.quickPresets.filter((p) => p.id !== presetId),
    }));
  };

  const handleUpdateAppetite = (appetite: AppetiteState) => {
    setState((prev) => {
      const existing = prev.dailyConditions[todayISO] ?? { appetite: 'normal', waterMl: 0 };
      return {
        ...prev,
        dailyConditions: {
          ...prev.dailyConditions,
          [todayISO]: { ...existing, appetite },
        },
      };
    });
  };

  const handleAddWater = (deltaMl: number) => {
    setState((prev) => {
      const existing = prev.dailyConditions[todayISO] ?? { appetite: 'normal', waterMl: 0 };
      return {
        ...prev,
        dailyConditions: {
          ...prev.dailyConditions,
          [todayISO]: { ...existing, waterMl: Math.max(0, existing.waterMl + deltaMl) },
        },
      };
    });
  };

  const handleOverrideTodayShift = (shiftOverride: ShiftType | undefined) => {
    setState((prev) => {
      const existing = prev.dailyConditions[todayISO] ?? { appetite: 'normal', waterMl: 0 };
      return {
        ...prev,
        dailyConditions: {
          ...prev.dailyConditions,
          [todayISO]: { ...existing, shiftOverride },
        },
      };
    });
  };

  const handleLogInjection = (dateISO: string, dosageMg: number, note?: string) => {
    setState((prev) => ({
      ...prev,
      mounjaro: {
        ...prev.mounjaro,
        lastInjectionDate: dateISO,
        dosageMg,
        history: [
          {
            id: `mj-${Date.now()}`,
            date: dateISO,
            dosageMg,
            note,
          },
          ...prev.mounjaro.history,
        ].sort((a, b) => (a.date < b.date ? 1 : -1)),
      },
    }));
  };

  const handleUpdateMounjaro = (lastInjectionDate: string, dosageMg: number, cycleDays: number) => {
    setState((prev) => ({
      ...prev,
      mounjaro: {
        ...prev.mounjaro,
        lastInjectionDate,
        dosageMg,
        cycleDays,
      },
    }));
  };

  const handleDeleteInjectionHistory = (id: string) => {
    setState((prev) => ({
      ...prev,
      mounjaro: {
        ...prev.mounjaro,
        history: prev.mounjaro.history.filter((h) => h.id !== id),
      },
    }));
  };

  const handleUpsertWorkoutSession = (session: WorkoutSession) => {
    setState((prev) => {
      const exists = prev.workouts.some((w) => w.date === session.date);
      return {
        ...prev,
        workouts: exists
          ? prev.workouts.map((w) => (w.date === session.date ? session : w))
          : [...prev.workouts, session],
      };
    });
  };

  const handleAddCustomExercise = (name: string, muscleGroup: string) => {
    setState((prev) => {
      if (prev.customExercises.some((e) => e.name === name)) return prev;
      return {
        ...prev,
        customExercises: [...prev.customExercises, { name, muscleGroup }],
      };
    });
  };

  const handleSaveBodyMetric = (entry: Omit<BodyMetricEntry, 'id'>) => {
    setState((prev) => {
      const exists = prev.bodyMetrics.some((b) => b.date === entry.date);
      const nextMetrics = exists
        ? prev.bodyMetrics.map((b) =>
            b.date === entry.date ? { ...entry, id: b.id } : b
          )
        : [...prev.bodyMetrics, { ...entry, id: `bm-${Date.now()}` }];

      const latest = [...nextMetrics].sort((a, b) => (a.date < b.date ? 1 : -1))[0];

      return {
        ...prev,
        bodyMetrics: nextMetrics,
        profile: latest
          ? {
              ...prev.profile,
              currentWeightKg: latest.weightKg,
              skeletalMuscleKg: latest.skeletalMuscleKg,
              bodyFatPercent: latest.bodyFatPercent,
            }
          : prev.profile,
      };
    });
  };

  const handleDeleteBodyMetric = (id: string) => {
    setState((prev) => ({
      ...prev,
      bodyMetrics: prev.bodyMetrics.filter((b) => b.id !== id),
    }));
  };

  const handleUpdateProfile = (profile: UserProfile) => {
    setState((prev) => ({ ...prev, profile }));
  };

  const handleUpdateShiftConfig = (shiftConfig: ShiftScheduleConfig) => {
    setState((prev) => ({ ...prev, shiftConfig }));
  };

  const handleImportFullState = (nextState: AppState) => {
    setState(nextState);
  };

  const handleResetToCleanStart = () => {
    setState((prev) => createCleanStartState(prev.profile));
  };

  const handleRestoreSampleData = () => {
    setState(createSampleAppState());
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Desktop Top Navigation Bar (Strict 3-zone contract) */}
      <header className="hidden border-b border-slate-200/80 bg-white lg:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            민트밸런스
          </button>

          <nav className="flex items-center gap-7 text-sm font-semibold">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-b-2 border-emerald-500 text-emerald-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setActiveTab('diet')}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-600 whitespace-nowrap shrink-0"
          >
            빠른 식단 기록
          </button>
        </div>
      </header>

      {/* Mobile Compact Non-Sticky Top Brand Row (keeps fixed sticky chrome strictly <= 15% of viewport) */}
      <header className="border-b border-slate-200/80 bg-white px-4 py-3 lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            민트밸런스
          </button>
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap truncate">
            마운자로 근손실 방지 · 체지방 감량
          </span>
        </div>
      </header>

      {/* Quiet Sample Data Banner */}
      {state.isSampleData && (
        <div className="border-b border-emerald-100 bg-emerald-50/60 px-4 py-2">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 sm:px-2">
            <span>
              2주 체험용 샘플 데이터가 표시되고 있습니다. 그래프와 점진적 과부하를 먼저 확인해 보세요.
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="font-bold text-emerald-700 underline hover:text-emerald-900 whitespace-nowrap"
            >
              내 기록으로 시작하기
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:py-7 lg:pb-12">
        {activeTab === 'home' && (
          <HomeTab
            state={state}
            todayISO={todayISO}
            onQuickAddPreset={(preset) => handleQuickAddPreset(preset, todayISO, 'snack')}
            onUpdateAppetite={handleUpdateAppetite}
            onAddWater={handleAddWater}
            onOverrideTodayShift={handleOverrideTodayShift}
            onLogInjection={handleLogInjection}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'diet' && (
          <DietTab
            state={state}
            todayISO={todayISO}
            onAddMeals={handleAddMeals}
            onDeleteMeal={handleDeleteMeal}
            onQuickAddPreset={handleQuickAddPreset}
            onAddPreset={handleAddPreset}
            onDeletePreset={handleDeletePreset}
          />
        )}

        {activeTab === 'workout' && (
          <WorkoutTab
            state={state}
            todayISO={todayISO}
            onUpsertWorkoutSession={handleUpsertWorkoutSession}
            onAddCustomExercise={handleAddCustomExercise}
          />
        )}

        {activeTab === 'body' && (
          <BodyTab
            state={state}
            todayISO={todayISO}
            onSaveBodyMetric={handleSaveBodyMetric}
            onDeleteBodyMetric={handleDeleteBodyMetric}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            state={state}
            todayISO={todayISO}
            onUpdateProfile={handleUpdateProfile}
            onUpdateShiftConfig={handleUpdateShiftConfig}
            onUpdateMounjaro={handleUpdateMounjaro}
            onDeleteInjectionHistory={handleDeleteInjectionHistory}
            onImportFullState={handleImportFullState}
            onResetToCleanStart={handleResetToCleanStart}
            onRestoreSampleData={handleRestoreSampleData}
          />
        )}
      </main>

      {/* Mobile & Tablet Fixed Bottom Tab Bar (One-Handed Thumb Navigation) */}
      <nav
        aria-label="주요 메뉴"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md pb-safe lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                  isActive ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`h-[22px] w-[22px] ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
