import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Minus,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  AppState,
  RoutineKey,
  WorkoutExerciseLog,
  WorkoutSession,
  WorkoutSet,
} from '../types';
import { MACHINE_ROUTINE_TEMPLATES } from '../data/koreanFoodDb';
import { addDaysISO, formatKoreanDate } from '../utils/nutritionCalc';

interface WorkoutTabProps {
  state: AppState;
  todayISO: string;
  onUpsertWorkoutSession: (session: WorkoutSession) => void;
  onAddCustomExercise: (name: string, muscleGroup: string) => void;
}

const EXTRA_MACHINES = [
  { name: '인클라인 체스트 프레스 머신', muscleGroup: '가슴' },
  { name: '어시스트 풀업 머신', muscleGroup: '등' },
  { name: '케이블 암 컬 머신', muscleGroup: '팔' },
  { name: '해크 스쿼트 머신', muscleGroup: '하체' },
  { name: '힙 쓰러스트 머신', muscleGroup: '둔근' },
  { name: '백 익스텐션 머신', muscleGroup: '코어' },
];

const MUSCLE_GROUPS = ['가슴', '등', '어깨', '하체', '대퇴사두', '햄스트링', '둔근', '팔', '코어', '전신·유산소'];

function calcExerciseStats(sets: WorkoutSet[], onlyCompleted: boolean) {
  const targetSets = onlyCompleted ? sets.filter((s) => s.completed) : sets;
  if (targetSets.length === 0) {
    return { maxWeight: 0, bestSetReps: 0, totalVolume: 0, setCount: 0 };
  }
  let maxWeight = 0;
  let bestSetReps = 0;
  let totalVolume = 0;

  for (const s of targetSets) {
    totalVolume += s.weightKg * s.reps;
    if (s.weightKg > maxWeight || (s.weightKg === maxWeight && s.reps > bestSetReps)) {
      maxWeight = s.weightKg;
      bestSetReps = s.reps;
    }
  }

  return {
    maxWeight,
    bestSetReps,
    totalVolume: Math.round(totalVolume),
    setCount: targetSets.length,
  };
}

export const WorkoutTab: React.FC<WorkoutTabProps> = ({
  state,
  todayISO,
  onUpsertWorkoutSession,
  onAddCustomExercise,
}) => {
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [showRecommendedMachines, setShowRecommendedMachines] = useState(false);
  const [customExName, setCustomExName] = useState('');
  const [customExMuscle, setCustomExMuscle] = useState('가슴');
  const [customExWeight, setCustomExWeight] = useState('35');
  const [customExReps, setCustomExReps] = useState('12');
  const [customExSets, setCustomExSets] = useState('3');
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  const currentSession = useMemo(
    () => state.workouts.find((w) => w.date === selectedDate) ?? null,
    [state.workouts, selectedDate]
  );

  // Lookup most recent previous record for a given exercise strictly before selectedDate
  const getPreviousRecord = (exerciseName: string) => {
    const previousSessions = state.workouts
      .filter((w) => w.date < selectedDate)
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    for (const session of previousSessions) {
      const match = session.exercises.find((e) => e.exerciseName === exerciseName);
      if (match) {
        const stats = calcExerciseStats(match.sets, true);
        if (stats.setCount > 0) {
          return {
            date: session.date,
            ...stats,
          };
        }
      }
    }
    return null;
  };

  const handleStartTemplate = (key: RoutineKey) => {
    const template = MACHINE_ROUTINE_TEMPLATES[key];
    const exercises: WorkoutExerciseLog[] = template.exercises.map((ex, idx) => {
      const prev = getPreviousRecord(ex.name);
      const startWeight = prev ? prev.maxWeight : ex.defaultWeight;
      const startReps = prev ? prev.bestSetReps : ex.defaultReps;
      const sets: WorkoutSet[] = Array.from({ length: ex.defaultSets }, (_, sIdx) => ({
        id: `set-${Date.now()}-${idx}-${sIdx}`,
        weightKg: startWeight,
        reps: startReps,
        completed: false,
      }));
      return {
        id: `ex-${Date.now()}-${idx}`,
        exerciseName: ex.name,
        muscleGroup: ex.muscleGroup,
        sets,
      };
    });

    onUpsertWorkoutSession({
      id: currentSession?.id ?? `wo-${selectedDate}-${Date.now()}`,
      date: selectedDate,
      routineKey: key,
      routineTitle: template.title,
      exercises,
    });
  };

  const updateExercise = (
    exerciseId: string,
    updater: (ex: WorkoutExerciseLog) => WorkoutExerciseLog
  ) => {
    if (!currentSession) return;
    onUpsertWorkoutSession({
      ...currentSession,
      exercises: currentSession.exercises.map((ex) =>
        ex.id === exerciseId ? updater(ex) : ex
      ),
    });
  };

  const handleAdjustSet = (
    exerciseId: string,
    setId: string,
    field: 'weightKg' | 'reps',
    delta: number
  ) => {
    updateExercise(exerciseId, (ex) => ({
      ...ex,
      sets: ex.sets.map((s) => {
        if (s.id !== setId) return s;
        if (field === 'weightKg') {
          return { ...s, weightKg: Math.max(0, Math.round((s.weightKg + delta) * 10) / 10) };
        }
        return { ...s, reps: Math.max(1, s.reps + delta) };
      }),
    }));
  };

  const handleToggleSetComplete = (exerciseId: string, setId: string) => {
    updateExercise(exerciseId, (ex) => ({
      ...ex,
      sets: ex.sets.map((s) => (s.id === setId ? { ...s, completed: !s.completed } : s)),
    }));
  };

  const handleAddSet = (exerciseId: string) => {
    updateExercise(exerciseId, (ex) => {
      const last = ex.sets[ex.sets.length - 1];
      return {
        ...ex,
        sets: [
          ...ex.sets,
          {
            id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            weightKg: last ? last.weightKg : 30,
            reps: last ? last.reps : 12,
            completed: false,
          },
        ],
      };
    });
  };

  const handleRemoveSet = (exerciseId: string, setId: string) => {
    updateExercise(exerciseId, (ex) => ({
      ...ex,
      sets: ex.sets.length > 1 ? ex.sets.filter((s) => s.id !== setId) : ex.sets,
    }));
  };

  const handleRemoveExercise = (exerciseId: string) => {
    if (!currentSession) return;
    onUpsertWorkoutSession({
      ...currentSession,
      exercises: currentSession.exercises.filter((ex) => ex.id !== exerciseId),
    });
  };

  const handleAppendMachineToSession = (
    name: string,
    muscleGroup: string,
    defaultWeight = 35,
    defaultReps = 12,
    defaultSets = 3,
    preferInputValues = false
  ) => {
    const prev = getPreviousRecord(name);
    const weight = preferInputValues ? defaultWeight : prev ? prev.maxWeight : defaultWeight;
    const reps = preferInputValues ? defaultReps : prev ? prev.bestSetReps : defaultReps;
    const setCount = Math.min(10, Math.max(1, defaultSets));

    const newExercise: WorkoutExerciseLog = {
      id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      exerciseName: name,
      muscleGroup,
      sets: Array.from({ length: setCount }, (_, i) => ({
        id: `set-${Date.now()}-${i}`,
        weightKg: weight,
        reps,
        completed: false,
      })),
    };

    if (currentSession) {
      onUpsertWorkoutSession({
        ...currentSession,
        exercises: [...currentSession.exercises, newExercise],
      });
    } else {
      onUpsertWorkoutSession({
        id: `wo-${selectedDate}-${Date.now()}`,
        date: selectedDate,
        routineKey: 'custom',
        routineTitle: '내 맞춤 운동 루틴',
        exercises: [newExercise],
      });
    }
    setAddedNotice(`'${name}' (${weight}kg · ${reps}회 × ${setCount}세트) 추가됨`);
    window.setTimeout(() => {
      setAddedNotice((curr) => (curr?.includes(name) ? null : curr));
    }, 2200);
  };

  const handleAddCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customExName.trim();
    if (!trimmed) return;
    const weightNum = Math.max(0, Math.round((Number(customExWeight) || 0) * 10) / 10);
    const repsNum = Math.max(1, Math.round(Number(customExReps) || 12));
    const setsNum = Math.min(10, Math.max(1, Math.round(Number(customExSets) || 3)));
    onAddCustomExercise(trimmed, customExMuscle);
    handleAppendMachineToSession(trimmed, customExMuscle, weightNum, repsNum, setsNum, true);
    setCustomExName('');
  };

  const sessionSummary = useMemo(() => {
    if (!currentSession) return { completedSets: 0, totalSets: 0, totalVolume: 0, overloadCount: 0 };
    let completedSets = 0;
    let totalSets = 0;
    let totalVolume = 0;
    let overloadCount = 0;

    for (const ex of currentSession.exercises) {
      totalSets += ex.sets.length;
      const stats = calcExerciseStats(ex.sets, true);
      completedSets += stats.setCount;
      totalVolume += stats.totalVolume;

      const prev = getPreviousRecord(ex.exerciseName);
      if (
        prev &&
        stats.setCount > 0 &&
        (stats.maxWeight > prev.maxWeight || stats.totalVolume > prev.totalVolume)
      ) {
        overloadCount += 1;
      }
    }

    return { completedSets, totalSets, totalVolume, overloadCount };
  }, [currentSession, state.workouts, selectedDate]);

  const recentWorkouts = useMemo(
    () =>
      [...state.workouts]
        .filter((w) => w.exercises.length > 0)
        .sort((a, b) => (a.date < b.date ? 1 : -1))
        .slice(0, 6),
    [state.workouts]
  );

  return (
    <div className="space-y-5">
      {/* Header + Date Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">머신 근력운동</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            프리웨이트 없는 안전한 헬스장 머신 루틴 · 직전 기록 자동 비교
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

      {/* Routine Template Picker + Always-Visible Direct Custom Exercise Entry */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 space-y-4">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">안전 머신 루틴 템플릿 선택</span>
            <button
              type="button"
              onClick={() => setShowRecommendedMachines((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {showRecommendedMachines ? '추천 머신 닫기' : '추천 머신 목록'}
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(['upper', 'lower', 'full'] as RoutineKey[]).map((key) => {
              const tpl = MACHINE_ROUTINE_TEMPLATES[key];
              const isActive = currentSession?.routineKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleStartTemplate(key)}
                  className={`flex min-h-[68px] flex-col justify-between rounded-xl border p-3.5 text-left transition-all active:scale-[0.99] ${
                    isActive
                      ? 'border-emerald-500 bg-emerald-50/60'
                      : 'border-slate-200 bg-[#F8FAFC] hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{tpl.title}</span>
                    <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                      {tpl.exercises.length}종목
                    </span>
                  </div>
                  <span className="mt-1 text-xs text-slate-500">{tpl.subtitle}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Always-Visible Direct Exercise Entry Bar */}
        <div className="border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">운동 직접 써서 추가하기</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                원하는 운동 이름을 직접 입력하면 오늘 루틴에 바로 추가되고 나만의 종목으로 저장됩니다
              </p>
            </div>
            {addedNotice && (
              <span className="text-xs font-semibold text-emerald-700">{addedNotice}</span>
            )}
          </div>

          <form
            onSubmit={handleAddCustomSubmit}
            className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-12"
          >
            <input
              type="text"
              value={customExName}
              onChange={(e) => setCustomExName(e.target.value)}
              placeholder="운동명 직접 입력 (예: 케이블 로우, 인클라인 프레스, 스텝밀)"
              className="col-span-2 h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none sm:col-span-4"
              required
            />
            <select
              value={customExMuscle}
              onChange={(e) => setCustomExMuscle(e.target.value)}
              aria-label="운동 부위"
              className="h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-2.5 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none sm:col-span-2"
            >
              {MUSCLE_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <div className="relative sm:col-span-2">
              <input
                type="number"
                min="0"
                step="2.5"
                value={customExWeight}
                onChange={(e) => setCustomExWeight(e.target.value)}
                aria-label="중량 kg"
                className="h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pr-8 pl-3 font-mono text-sm font-semibold tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-slate-400">
                kg
              </span>
            </div>
            <div className="relative sm:col-span-1">
              <input
                type="number"
                min="1"
                max="100"
                value={customExReps}
                onChange={(e) => setCustomExReps(e.target.value)}
                aria-label="횟수"
                className="h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pr-6 pl-2.5 font-mono text-sm font-semibold tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-slate-400">
                회
              </span>
            </div>
            <div className="relative sm:col-span-1">
              <input
                type="number"
                min="1"
                max="10"
                value={customExSets}
                onChange={(e) => setCustomExSets(e.target.value)}
                aria-label="세트 수"
                className="h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pr-7 pl-2.5 font-mono text-sm font-semibold tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-[11px] text-slate-400">
                세트
              </span>
            </div>
            <button
              type="submit"
              className="col-span-2 inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-emerald-500 px-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-600 active:scale-[0.99] sm:col-span-2"
            >
              <Plus className="h-4 w-4" />
              추가
            </button>
          </form>

          {/* Saved Custom Exercises Quick-Tap Strip */}
          {state.customExercises.length > 0 && (
            <div className="mt-3">
              <p className="text-[11px] font-semibold text-slate-500">내가 직접 추가한 종목 (원탭 재사용)</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {state.customExercises.map((m) => (
                  <button
                    key={`${m.name}-${m.muscleGroup}`}
                    type="button"
                    onClick={() => handleAppendMachineToSession(m.name, m.muscleGroup)}
                    className="min-h-[36px] rounded-lg border border-emerald-200 bg-emerald-50/50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/70"
                  >
                    + {m.name} ({m.muscleGroup})
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Optional Extra Recommended Machines */}
          {showRecommendedMachines && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
              <p className="text-xs font-bold text-slate-700">추천 추가 머신 (원탭 추가)</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXTRA_MACHINES.map((m) => (
                  <button
                    key={`${m.name}-${m.muscleGroup}`}
                    type="button"
                    onClick={() => handleAppendMachineToSession(m.name, m.muscleGroup)}
                    className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:text-emerald-700"
                  >
                    + {m.name} ({m.muscleGroup})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main Exercise Cards */}
        <div className="space-y-4 lg:col-span-8">
          {currentSession && currentSession.exercises.length > 0 ? (
            <>
              {/* Live Session Progress Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 text-xs tabular-nums">
                <div className="flex items-center gap-3">
                  <span className="font-bold text-slate-900">{currentSession.routineTitle}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600">
                    완료 <strong className="font-mono text-emerald-700">{sessionSummary.completedSets}/{sessionSummary.totalSets}</strong> 세트
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-600">
                    총 볼륨 <strong className="font-mono text-slate-900">{sessionSummary.totalVolume.toLocaleString()} kg</strong>
                  </span>
                  {sessionSummary.overloadCount > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <TrendingUp className="h-3.5 w-3.5" />
                      {sessionSummary.overloadCount}개 종목 점진적 과부하 달성
                    </span>
                  )}
                </div>
              </div>

              {currentSession.exercises.map((exercise) => {
                const prev = getPreviousRecord(exercise.exerciseName);
                const todayCompleted = calcExerciseStats(exercise.sets, true);
                const weightDiff =
                  prev && todayCompleted.setCount > 0
                    ? Math.round((todayCompleted.maxWeight - prev.maxWeight) * 10) / 10
                    : 0;
                const volumePctDiff =
                  prev && prev.totalVolume > 0 && todayCompleted.setCount > 0
                    ? Math.round(((todayCompleted.totalVolume - prev.totalVolume) / prev.totalVolume) * 100)
                    : 0;

                const hasWeightOverload = weightDiff > 0;
                const hasVolumeOverload = volumePctDiff > 0;

                return (
                  <article
                    key={exercise.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {exercise.exerciseName}
                          </h3>
                          <span className="text-xs font-medium text-slate-500">
                            · {exercise.muscleGroup}
                          </span>
                        </div>

                        {/* Previous Session Baseline */}
                        <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                          {prev ? (
                            <>
                              직전 기록 ({prev.date.slice(5)}): 최고{' '}
                              <strong className="text-slate-700">
                                {prev.maxWeight}kg × {prev.bestSetReps}회
                              </strong>{' '}
                              · 볼륨 {prev.totalVolume.toLocaleString()}kg
                            </>
                          ) : (
                            '첫 기록 종목 · 오늘 기준선이 저장됩니다'
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveExercise(exercise.id)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`${exercise.exerciseName} 삭제`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Progressive Overload Achievement Callout */}
                    {(hasWeightOverload || hasVolumeOverload) && (
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs font-bold text-emerald-800 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                          {hasWeightOverload
                            ? `지난번 대비 +${weightDiff}kg 증량 ↑`
                            : `지난번 대비 볼륨 +${volumePctDiff}% 성장 ↑`}
                        </span>
                        {hasWeightOverload && hasVolumeOverload && (
                          <span className="font-mono text-emerald-700">
                            · 총 볼륨 +{volumePctDiff}% 상승
                          </span>
                        )}
                      </div>
                    )}

                    {/* Sets Table — Big One-Handed Touch Targets */}
                    <div className="mt-4 space-y-2.5">
                      {exercise.sets.map((set, idx) => (
                        <div
                          key={set.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                            set.completed
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : 'border-slate-200/80 bg-[#F8FAFC]'
                          }`}
                        >
                          <span className="w-8 font-mono text-xs font-bold text-slate-500 tabular-nums">
                            {idx + 1}세트
                          </span>

                          {/* Weight Stepper */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAdjustSet(exercise.id, set.id, 'weightKg', -2.5)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 active:scale-95 hover:bg-slate-50"
                              aria-label="중량 2.5kg 감소"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <div className="min-w-[66px] text-center font-mono text-sm font-bold text-slate-900 tabular-nums">
                              {set.weightKg}
                              <span className="ml-0.5 text-[11px] font-medium text-slate-500">kg</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAdjustSet(exercise.id, set.id, 'weightKg', 2.5)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 active:scale-95 hover:bg-slate-50"
                              aria-label="중량 2.5kg 증가"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>

                          {/* Reps Stepper */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAdjustSet(exercise.id, set.id, 'reps', -1)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 active:scale-95 hover:bg-slate-50"
                              aria-label="횟수 1회 감소"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <div className="min-w-[46px] text-center font-mono text-sm font-bold text-slate-900 tabular-nums">
                              {set.reps}
                              <span className="ml-0.5 text-[11px] font-medium text-slate-500">회</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAdjustSet(exercise.id, set.id, 'reps', 1)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 active:scale-95 hover:bg-slate-50"
                              aria-label="횟수 1회 증가"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>

                          {/* Complete Toggle + Remove Set */}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleSetComplete(exercise.id, set.id)}
                              className={`flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-xl px-3 text-xs font-bold transition-all active:scale-95 ${
                                set.completed
                                  ? 'bg-emerald-500 text-white'
                                  : 'border border-slate-300 bg-white text-slate-600 hover:border-emerald-400'
                              }`}
                              aria-label="세트 완료 체크"
                            >
                              <Check className="h-4 w-4" />
                              <span className="hidden sm:inline">{set.completed ? '완료' : '체크'}</span>
                            </button>
                            {exercise.sets.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveSet(exercise.id, set.id)}
                                className="flex h-9 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                                aria-label="세트 삭제"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                      <span>
                        완료 볼륨:{' '}
                        <strong className="font-mono text-slate-800">
                          {todayCompleted.totalVolume.toLocaleString()} kg
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAddSet(exercise.id)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 font-semibold text-emerald-700 hover:bg-emerald-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        세트 추가
                      </button>
                    </div>
                  </article>
                );
              })}
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
              <Dumbbell className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-3 text-base font-bold text-slate-900">
                {formatKoreanDate(selectedDate)} 운동 기록이 없습니다
              </p>
              <p className="mt-1 text-xs text-slate-500">
                위에서 상체 · 하체 · 전신 머신 템플릿을 선택하면 직전 중량이 자동으로 불러와집니다.
              </p>
            </div>
          )}
        </div>

        {/* Right Column: Recent Workout History */}
        <aside className="lg:col-span-4">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">최근 머신 운동 기록</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              날짜를 탭하면 해당 운동 기록을 확인하거나 수정할 수 있습니다
            </p>

            {recentWorkouts.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">아직 저장된 운동 기록이 없습니다.</p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {recentWorkouts.map((wo) => {
                  const totalVol = wo.exercises.reduce(
                    (sum, ex) => sum + calcExerciseStats(ex.sets, true).totalVolume,
                    0
                  );
                  const doneSets = wo.exercises.reduce(
                    (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
                    0
                  );
                  const isCurrent = wo.date === selectedDate;
                  return (
                    <li key={wo.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedDate(wo.date)}
                        className={`flex min-h-[60px] w-full items-center justify-between gap-2 py-3 text-left transition-colors ${
                          isCurrent ? 'text-emerald-700' : 'text-slate-900 hover:text-emerald-700'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-bold">{wo.routineTitle}</p>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {formatKoreanDate(wo.date)} · {wo.exercises.length}종목 · {doneSets}세트
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                          {totalVol.toLocaleString()} kg
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};
