export type Gender = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';
export type ShiftType = 'day' | 'night' | 'off1' | 'off2';
export type AppetiteState = 'none' | 'normal' | 'recovered';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type TabId = 'home' | 'diet' | 'workout' | 'body' | 'settings';
export type RoutineKey = 'upper' | 'lower' | 'full';

export interface UserProfile {
  gender: Gender;
  age: number;
  heightCm: number;
  currentWeightKg: number;
  skeletalMuscleKg: number;
  bodyFatPercent?: number; // Optional: if present, uses Katch-McArdle
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  proteinMultiplier: number; // 1.6 ~ 2.0 g/kg
}

export interface ShiftScheduleConfig {
  cycleStartDate: string; // YYYY-MM-DD when Day 0 = 'day'
  dayStart: string; // "07:00"
  dayEnd: string; // "19:00"
  nightStart: string; // "19:00"
  nightEnd: string; // "07:00"
}

export interface MounjaroConfig {
  lastInjectionDate: string; // YYYY-MM-DD
  dosageMg: number; // 2.5, 5, 7.5, 10, 12.5, 15
  cycleDays: number; // default 7
  history: {
    id: string;
    date: string;
    dosageMg: number;
    note?: string;
  }[];
}

export interface FoodItemDB {
  id: string;
  name: string;
  aliases?: string[];
  category: '일반식' | '단백질·다이어트' | '편의점' | '배달·외식' | '간식·음료';
  unit: 'g' | '개' | '공기' | '팩' | '병' | '인분' | '잔' | '조각' | '줄';
  baseAmount: number; // e.g., 100 for 100g, 1 for 1개
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
  isLightDigest?: boolean; // Good when appetite is low
}

export interface QuickMealPreset {
  id: string;
  name: string;
  amountLabel: string;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
  isLightDigest?: boolean;
  isCustom?: boolean;
}

export interface MealLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  slot: MealSlot;
  name: string;
  amountLabel: string;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
}

export interface WorkoutSet {
  id: string;
  weightKg: number;
  reps: number;
  completed: boolean;
}

export interface WorkoutExerciseLog {
  id: string;
  exerciseName: string;
  muscleGroup: string;
  sets: WorkoutSet[];
}

export interface WorkoutSession {
  id: string;
  date: string; // YYYY-MM-DD
  routineKey: RoutineKey | 'custom';
  routineTitle: string;
  exercises: WorkoutExerciseLog[];
  completedAt?: string;
}

export interface BodyMetricEntry {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg: number;
  skeletalMuscleKg: number;
  bodyFatPercent: number;
}

export interface DailyConditionLog {
  appetite: AppetiteState;
  waterMl: number;
  shiftOverride?: ShiftType;
}

export interface AppState {
  version: number;
  isSampleData: boolean;
  profile: UserProfile;
  shiftConfig: ShiftScheduleConfig;
  mounjaro: MounjaroConfig;
  quickPresets: QuickMealPreset[];
  customFoods: FoodItemDB[];
  meals: MealLogEntry[];
  workouts: WorkoutSession[];
  customExercises: { name: string; muscleGroup: string }[];
  bodyMetrics: BodyMetricEntry[];
  dailyConditions: Record<string, DailyConditionLog>; // keyed by YYYY-MM-DD
}
