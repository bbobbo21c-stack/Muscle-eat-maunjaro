import type { AppState } from '../types';
import { DEFAULT_QUICK_PRESETS } from './koreanFoodDb';
import { addDaysISO, getTodayISO } from '../utils/nutritionCalc';

export const STORAGE_KEY = 'mintbalance_app_state_v1';

export function createSampleAppState(): AppState {
  const today = getTodayISO();

  return {
    version: 1,
    isSampleData: true,
    profile: {
      gender: 'male',
      age: 34,
      heightCm: 175,
      currentWeightKg: 82.4,
      skeletalMuscleKg: 35.8,
      bodyFatPercent: 24.6,
      targetWeightKg: 75.0,
      activityLevel: 'moderate',
      proteinMultiplier: 1.8,
    },
    shiftConfig: {
      cycleStartDate: addDaysISO(today, -4), // Today starts on 'day' shift cleanly
      dayStart: '07:00',
      dayEnd: '19:00',
      nightStart: '19:00',
      nightEnd: '07:00',
    },
    mounjaro: {
      lastInjectionDate: addDaysISO(today, -2), // 투여 3일차, D-5
      dosageMg: 5.0,
      cycleDays: 7,
      history: [
        { id: 'mj-1', date: addDaysISO(today, -16), dosageMg: 2.5, note: '초기 적응 시작 · 복부 우측' },
        { id: 'mj-2', date: addDaysISO(today, -9), dosageMg: 2.5, note: '식욕 억제 안정 · 복부 좌측' },
        { id: 'mj-3', date: addDaysISO(today, -2), dosageMg: 5.0, note: '5mg 증량 1주차 · 복부 우측' },
      ],
    },
    quickPresets: DEFAULT_QUICK_PRESETS,
    customFoods: [],
    meals: [
      // Today's meals (partial progress so user sees live protein defense line in action)
      {
        id: 'm-today-1',
        date: today,
        time: '06:20',
        slot: 'breakfast',
        name: '고단백 프로틴 음료',
        amountLabel: '1팩 (250ml)',
        calories: 125,
        carbs: 5,
        protein: 20,
        fat: 2.5,
      },
      {
        id: 'm-today-2',
        date: today,
        time: '12:30',
        slot: 'lunch',
        name: '닭가슴살 (구이/스팀)',
        amountLabel: '150g',
        calories: 165,
        carbs: 1.5,
        protein: 34.5,
        fat: 2.3,
      },
      {
        id: 'm-today-3',
        date: today,
        time: '12:30',
        slot: 'lunch',
        name: '현미밥 / 잡곡밥',
        amountLabel: '반공기',
        calories: 148,
        carbs: 31,
        protein: 3.3,
        fat: 1,
      },
      {
        id: 'm-today-4',
        date: today,
        time: '16:15',
        slot: 'snack',
        name: '그릭요거트 150g',
        amountLabel: '150g',
        calories: 135,
        carbs: 6.8,
        protein: 15,
        fat: 5.3,
      },
      // Yesterday's meals
      {
        id: 'm-yest-1',
        date: addDaysISO(today, -1),
        time: '08:40',
        slot: 'breakfast',
        name: '저당 프로틴 시리얼+우유',
        amountLabel: '1그릇',
        calories: 260,
        carbs: 27,
        protein: 22,
        fat: 6,
      },
      {
        id: 'm-yest-2',
        date: addDaysISO(today, -1),
        time: '13:10',
        slot: 'lunch',
        name: '돼지 뒷다리살 구이 150g',
        amountLabel: '150g',
        calories: 215,
        carbs: 0,
        protein: 33,
        fat: 8.3,
      },
      {
        id: 'm-yest-3',
        date: addDaysISO(today, -1),
        time: '13:10',
        slot: 'lunch',
        name: '현미밥 / 잡곡밥',
        amountLabel: '1공기',
        calories: 295,
        carbs: 62,
        protein: 6.5,
        fat: 2,
      },
      {
        id: 'm-yest-4',
        date: addDaysISO(today, -1),
        time: '18:30',
        slot: 'dinner',
        name: '연어 구이 / 생연어',
        amountLabel: '150g',
        calories: 278,
        carbs: 0,
        protein: 30,
        fat: 17.3,
      },
      {
        id: 'm-yest-5',
        date: addDaysISO(today, -1),
        time: '20:40',
        slot: 'snack',
        name: '고단백 프로틴 음료',
        amountLabel: '2팩',
        calories: 250,
        carbs: 10,
        protein: 40,
        fat: 5,
      },
    ],
    workouts: [
      // Previous upper machine session (10 days ago)
      {
        id: 'wo-prev-upper-1',
        date: addDaysISO(today, -10),
        routineKey: 'upper',
        routineTitle: '상체 머신 집중',
        completedAt: '16:40',
        exercises: [
          {
            id: 'ex-u1-1',
            exerciseName: '체스트 프레스 머신',
            muscleGroup: '가슴',
            sets: [
              { id: 's1', weightKg: 40, reps: 12, completed: true },
              { id: 's2', weightKg: 40, reps: 12, completed: true },
              { id: 's3', weightKg: 40, reps: 10, completed: true },
            ],
          },
          {
            id: 'ex-u1-2',
            exerciseName: '랫풀다운 머신',
            muscleGroup: '등',
            sets: [
              { id: 's4', weightKg: 45, reps: 12, completed: true },
              { id: 's5', weightKg: 45, reps: 12, completed: true },
              { id: 's6', weightKg: 45, reps: 11, completed: true },
            ],
          },
          {
            id: 'ex-u1-3',
            exerciseName: '시티드 케이블 로우',
            muscleGroup: '등',
            sets: [
              { id: 's7', weightKg: 40, reps: 12, completed: true },
              { id: 's8', weightKg: 40, reps: 12, completed: true },
              { id: 's9', weightKg: 40, reps: 12, completed: true },
            ],
          },
          {
            id: 'ex-u1-4',
            exerciseName: '숄더 프레스 머신',
            muscleGroup: '어깨',
            sets: [
              { id: 's10', weightKg: 25, reps: 12, completed: true },
              { id: 's11', weightKg: 25, reps: 11, completed: true },
              { id: 's12', weightKg: 25, reps: 10, completed: true },
            ],
          },
        ],
      },
      // Previous lower machine session (7 days ago)
      {
        id: 'wo-prev-lower-1',
        date: addDaysISO(today, -7),
        routineKey: 'lower',
        routineTitle: '하체 · 코어 머신 집중',
        completedAt: '11:15',
        exercises: [
          {
            id: 'ex-l1-1',
            exerciseName: '레그 프레스 머신',
            muscleGroup: '하체',
            sets: [
              { id: 'sl1', weightKg: 90, reps: 12, completed: true },
              { id: 'sl2', weightKg: 95, reps: 12, completed: true },
              { id: 'sl3', weightKg: 95, reps: 12, completed: true },
              { id: 'sl4', weightKg: 95, reps: 10, completed: true },
            ],
          },
          {
            id: 'ex-l1-2',
            exerciseName: '레그 익스텐션 머신',
            muscleGroup: '대퇴사두',
            sets: [
              { id: 'sl5', weightKg: 40, reps: 12, completed: true },
              { id: 'sl6', weightKg: 40, reps: 12, completed: true },
              { id: 'sl7', weightKg: 42.5, reps: 10, completed: true },
            ],
          },
          {
            id: 'ex-l1-3',
            exerciseName: '시티드 레그 컬 머신',
            muscleGroup: '햄스트링',
            sets: [
              { id: 'sl8', weightKg: 35, reps: 12, completed: true },
              { id: 'sl9', weightKg: 35, reps: 12, completed: true },
              { id: 'sl10', weightKg: 35, reps: 12, completed: true },
            ],
          },
          {
            id: 'ex-l1-4',
            exerciseName: '어브도미널 크런치 머신',
            muscleGroup: '코어',
            sets: [
              { id: 'sl11', weightKg: 30, reps: 15, completed: true },
              { id: 'sl12', weightKg: 30, reps: 15, completed: true },
              { id: 'sl13', weightKg: 30, reps: 14, completed: true },
            ],
          },
        ],
      },
      // More recent upper machine session (4 days ago — baseline for today's progressive overload!)
      {
        id: 'wo-prev-upper-2',
        date: addDaysISO(today, -4),
        routineKey: 'upper',
        routineTitle: '상체 머신 집중',
        completedAt: '20:45',
        exercises: [
          {
            id: 'ex-u2-1',
            exerciseName: '체스트 프레스 머신',
            muscleGroup: '가슴',
            sets: [
              { id: 'su1', weightKg: 42.5, reps: 12, completed: true },
              { id: 'su2', weightKg: 42.5, reps: 12, completed: true },
              { id: 'su3', weightKg: 42.5, reps: 11, completed: true },
            ],
          },
          {
            id: 'ex-u2-2',
            exerciseName: '랫풀다운 머신',
            muscleGroup: '등',
            sets: [
              { id: 'su4', weightKg: 47.5, reps: 12, completed: true },
              { id: 'su5', weightKg: 47.5, reps: 12, completed: true },
              { id: 'su6', weightKg: 47.5, reps: 12, completed: true },
            ],
          },
          {
            id: 'ex-u2-3',
            exerciseName: '시티드 케이블 로우',
            muscleGroup: '등',
            sets: [
              { id: 'su7', weightKg: 42.5, reps: 12, completed: true },
              { id: 'su8', weightKg: 42.5, reps: 12, completed: true },
              { id: 'su9', weightKg: 42.5, reps: 11, completed: true },
            ],
          },
          {
            id: 'ex-u2-4',
            exerciseName: '숄더 프레스 머신',
            muscleGroup: '어깨',
            sets: [
              { id: 'su10', weightKg: 27.5, reps: 12, completed: true },
              { id: 'su11', weightKg: 27.5, reps: 12, completed: true },
              { id: 'su12', weightKg: 27.5, reps: 10, completed: true },
            ],
          },
        ],
      },
      // Today's active workout showing progressive overload achievement right away!
      {
        id: 'wo-today',
        date: today,
        routineKey: 'upper',
        routineTitle: '상체 머신 집중',
        exercises: [
          {
            id: 'ex-t-1',
            exerciseName: '체스트 프레스 머신',
            muscleGroup: '가슴',
            sets: [
              { id: 'st1', weightKg: 45, reps: 12, completed: true },
              { id: 'st2', weightKg: 45, reps: 12, completed: true },
              { id: 'st3', weightKg: 45, reps: 12, completed: true },
            ],
          },
          {
            id: 'ex-t-2',
            exerciseName: '랫풀다운 머신',
            muscleGroup: '등',
            sets: [
              { id: 'st4', weightKg: 50, reps: 12, completed: true },
              { id: 'st5', weightKg: 50, reps: 12, completed: true },
              { id: 'st6', weightKg: 50, reps: 11, completed: false },
            ],
          },
          {
            id: 'ex-t-3',
            exerciseName: '시티드 케이블 로우',
            muscleGroup: '등',
            sets: [
              { id: 'st7', weightKg: 42.5, reps: 12, completed: true },
              { id: 'st8', weightKg: 45, reps: 12, completed: true },
              { id: 'st9', weightKg: 45, reps: 12, completed: false },
            ],
          },
          {
            id: 'ex-t-4',
            exerciseName: '숄더 프레스 머신',
            muscleGroup: '어깨',
            sets: [
              { id: 'st10', weightKg: 27.5, reps: 12, completed: true },
              { id: 'st11', weightKg: 27.5, reps: 12, completed: false },
              { id: 'st12', weightKg: 27.5, reps: 12, completed: false },
            ],
          },
        ],
      },
    ],
    customExercises: [],
    // 14 days of realistic body composition showing fat loss while preserving & slightly gaining muscle!
    bodyMetrics: [
      { id: 'bm-1', date: addDaysISO(today, -14), weightKg: 84.8, skeletalMuscleKg: 35.3, bodyFatPercent: 27.1 },
      { id: 'bm-2', date: addDaysISO(today, -12), weightKg: 84.3, skeletalMuscleKg: 35.3, bodyFatPercent: 26.8 },
      { id: 'bm-3', date: addDaysISO(today, -10), weightKg: 83.9, skeletalMuscleKg: 35.4, bodyFatPercent: 26.3 },
      { id: 'bm-4', date: addDaysISO(today, -8), weightKg: 83.6, skeletalMuscleKg: 35.5, bodyFatPercent: 26.0 },
      { id: 'bm-5', date: addDaysISO(today, -6), weightKg: 83.2, skeletalMuscleKg: 35.5, bodyFatPercent: 25.5 },
      { id: 'bm-6', date: addDaysISO(today, -4), weightKg: 82.9, skeletalMuscleKg: 35.6, bodyFatPercent: 25.1 },
      { id: 'bm-7', date: addDaysISO(today, -2), weightKg: 82.6, skeletalMuscleKg: 35.7, bodyFatPercent: 24.8 },
      { id: 'bm-8', date: today, weightKg: 82.4, skeletalMuscleKg: 35.8, bodyFatPercent: 24.6 },
    ],
    dailyConditions: {
      [today]: {
        appetite: 'none',
        waterMl: 1250,
      },
    },
  };
}

export function createCleanStartState(currentProfile?: AppState['profile']): AppState {
  const today = getTodayISO();
  const baseProfile = currentProfile ?? {
    gender: 'male',
    age: 34,
    heightCm: 175,
    currentWeightKg: 80.0,
    skeletalMuscleKg: 35.0,
    bodyFatPercent: 25.0,
    targetWeightKg: 73.0,
    activityLevel: 'moderate',
    proteinMultiplier: 1.8,
  };

  return {
    version: 1,
    isSampleData: false,
    profile: baseProfile,
    shiftConfig: {
      cycleStartDate: today,
      dayStart: '07:00',
      dayEnd: '19:00',
      nightStart: '19:00',
      nightEnd: '07:00',
    },
    mounjaro: {
      lastInjectionDate: today,
      dosageMg: 2.5,
      cycleDays: 7,
      history: [{ id: `mj-${Date.now()}`, date: today, dosageMg: 2.5, note: '첫 기록 시작' }],
    },
    quickPresets: DEFAULT_QUICK_PRESETS,
    customFoods: [],
    meals: [],
    workouts: [],
    customExercises: [],
    bodyMetrics: [
      {
        id: `bm-${Date.now()}`,
        date: today,
        weightKg: baseProfile.currentWeightKg,
        skeletalMuscleKg: baseProfile.skeletalMuscleKg,
        bodyFatPercent: baseProfile.bodyFatPercent ?? 25.0,
      },
    ],
    dailyConditions: {
      [today]: {
        appetite: 'normal',
        waterMl: 0,
      },
    },
  };
}

export function loadAppState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSampleAppState();
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || !parsed.profile || !parsed.shiftConfig || !parsed.mounjaro) {
      return createSampleAppState();
    }
    return {
      ...createSampleAppState(),
      ...parsed,
      quickPresets:
        Array.isArray(parsed.quickPresets) && parsed.quickPresets.length > 0
          ? parsed.quickPresets
          : DEFAULT_QUICK_PRESETS,
      customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
      meals: Array.isArray(parsed.meals) ? parsed.meals : [],
      workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
      customExercises: Array.isArray(parsed.customExercises) ? parsed.customExercises : [],
      bodyMetrics: Array.isArray(parsed.bodyMetrics) ? parsed.bodyMetrics : [],
      dailyConditions: parsed.dailyConditions ?? {},
    };
  } catch {
    return createSampleAppState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist state:', err);
  }
}
