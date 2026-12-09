import type {
  ActivityLevel,
  MounjaroConfig,
  ShiftScheduleConfig,
  ShiftType,
  UserProfile,
} from '../types';

export interface NutritionTargets {
  bmr: number;
  bmrMethod: 'Katch-McArdle' | 'Mifflin-St Jeor';
  tdee: number;
  targetCalories: number;
  minProteinG: number; // 1.6g/kg minimum defense floor
  targetProteinG: number; // profile.proteinMultiplier g/kg
  targetCarbsG: number;
  targetFatG: number;
  deficitKcal: number;
}

const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, { label: string; desc: string }> = {
  sedentary: { label: '좌식 위주', desc: '운동 거의 없음 (×1.2)' },
  light: { label: '가벼운 활동', desc: '주 1~2회 머신 운동 (×1.375)' },
  moderate: { label: '규칙적 활동', desc: '주 3~4회 근력운동 + 교대근무 (×1.55)' },
  active: { label: '활동량 높음', desc: '주 5회 이상 운동·현장근무 (×1.725)' },
};

export function calculateNutritionTargets(profile: UserProfile): NutritionTargets {
  const weight = Math.max(30, profile.currentWeightKg || 70);
  const height = Math.max(120, profile.heightCm || 170);
  const age = Math.max(15, profile.age || 32);

  let bmr: number;
  let bmrMethod: 'Katch-McArdle' | 'Mifflin-St Jeor';

  if (
    typeof profile.bodyFatPercent === 'number' &&
    !Number.isNaN(profile.bodyFatPercent) &&
    profile.bodyFatPercent > 3 &&
    profile.bodyFatPercent < 65
  ) {
    const leanBodyMass = weight * (1 - profile.bodyFatPercent / 100);
    bmr = 370 + 21.6 * leanBodyMass;
    bmrMethod = 'Katch-McArdle';
  } else {
    bmr =
      profile.gender === 'male'
        ? 10 * weight + 6.25 * height - 5 * age + 5
        : 10 * weight + 6.25 * height - 5 * age - 161;
    bmrMethod = 'Mifflin-St Jeor';
  }

  const roundedBmr = Math.round(bmr);
  const tdee = Math.round(roundedBmr * (ACTIVITY_FACTORS[profile.activityLevel] ?? 1.55));

  // Target fat loss while protecting lean muscle on Mounjaro (~450 kcal deficit, never dropping dangerously low)
  const rawTarget = tdee - 450;
  const safeFloor = Math.max(roundedBmr - 50, profile.gender === 'male' ? 1500 : 1250);
  const targetCalories = Math.max(safeFloor, Math.round(rawTarget / 10) * 10);

  const multiplier = Math.min(2.2, Math.max(1.6, profile.proteinMultiplier || 1.8));
  const minProteinG = Math.round(weight * 1.6);
  const targetProteinG = Math.round(weight * multiplier);

  const targetFatG = Math.max(40, Math.round((targetCalories * 0.25) / 9));
  const remainingCarbsKcal = Math.max(200, targetCalories - targetProteinG * 4 - targetFatG * 9);
  const targetCarbsG = Math.round(remainingCarbsKcal / 4);

  return {
    bmr: roundedBmr,
    bmrMethod,
    tdee,
    targetCalories,
    minProteinG,
    targetProteinG,
    targetCarbsG,
    targetFatG,
    deficitKcal: Math.max(0, tdee - targetCalories),
  };
}

export function formatDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

export function addDaysISO(baseISO: string, offsetDays: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offsetDays);
  return formatDateISO(dt);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function formatKoreanDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${m}월 ${d}일 (${weekdays[dt.getDay()]})`;
}

export function getMounjaroStatus(config: MounjaroConfig, targetDateISO: string) {
  const elapsed = diffDaysISO(config.lastInjectionDate, targetDateISO);
  const cycle = Math.max(1, config.cycleDays || 7);
  const dayNumber = elapsed >= 0 ? elapsed + 1 : 1;
  const daysUntilNext = cycle - elapsed;
  const nextDateISO = addDaysISO(config.lastInjectionDate, cycle);

  let dDayLabel: string;
  if (daysUntilNext > 0) {
    dDayLabel = `D-${daysUntilNext}`;
  } else if (daysUntilNext === 0) {
    dDayLabel = 'D-Day';
  } else {
    dDayLabel = `D+${Math.abs(daysUntilNext)}`;
  }

  let phaseHint = '안정기 · 단백질 분할 섭취 유지';
  if (dayNumber <= 2) {
    phaseHint = '약효 상승기 · 식욕 저하 시 액상 프로틴·수분 우선';
  } else if (dayNumber <= 4) {
    phaseHint = '약효 최고 구간 · 근손실 방지 최소 단백질 사수';
  } else if (dayNumber >= 6) {
    phaseHint = '투여 후반부 · 식욕 회복 시 단백질과 채소부터 섭취';
  }

  return {
    dayNumber,
    daysUntilNext,
    dDayLabel,
    nextDateISO,
    phaseHint,
    progressPct: Math.min(100, Math.max(0, Math.round((Math.max(0, elapsed) / cycle) * 100))),
  };
}

const SHIFT_ORDER: ShiftType[] = ['day', 'night', 'off1', 'off2'];

export function getAutoShiftForDate(config: ShiftScheduleConfig, dateISO: string): ShiftType {
  const diff = diffDaysISO(config.cycleStartDate, dateISO);
  const idx = ((diff % 4) + 4) % 4;
  return SHIFT_ORDER[idx];
}

export interface ShiftTimelineGuide {
  type: ShiftType;
  label: string;
  shortLabel: string;
  hoursLabel: string;
  workoutWindow: string;
  workoutTip: string;
  meals: {
    time: string;
    title: string;
    detail: string;
  }[];
}

export function getShiftTimelineGuide(
  shiftType: ShiftType,
  config: ShiftScheduleConfig
): ShiftTimelineGuide {
  switch (shiftType) {
    case 'day':
      return {
        type: 'day',
        label: '주간 근무',
        shortLabel: '주간',
        hoursLabel: `${config.dayStart} ~ ${config.dayEnd}`,
        workoutWindow: '퇴근 후 20:00 ~ 20:50',
        workoutTip: '12시간 근무 피로를 고려해 전신 또는 상체 머신 40분 집중 · 수면 2시간 전 종료',
        meals: [
          {
            time: '06:10',
            title: '출근 전 단백질 시동',
            detail: '프로틴 음료 1팩 또는 그릭요거트 150g + 바나나 반개',
          },
          {
            time: '12:30',
            title: '점심 균형식',
            detail: '현미밥 반공기 + 단백질 반찬(닭가슴살·생선·살코기) 150g + 채소',
          },
          {
            time: '16:30',
            title: '오후 근손실 방어 간식',
            detail: '삶은 계란 2개 또는 닭가슴살 바 + 물 500ml',
          },
          {
            time: '19:40',
            title: '퇴근 후 고단백 저녁',
            detail: '돼지 뒷다리살 150g 또는 연어·두부 위주 가벼운 저녁',
          },
        ],
      };
    case 'night':
      return {
        type: 'night',
        label: '야간 근무',
        shortLabel: '야간',
        hoursLabel: `${config.nightStart} ~ ${config.nightEnd}`,
        workoutWindow: '출근 전 16:00 ~ 17:00',
        workoutTip: '충분한 낮잠 후 출근 전 운동이 가장 안전합니다. 운동 직후 단백질 25~30g 보충',
        meals: [
          {
            time: '14:30',
            title: '기상 후 첫 식사',
            detail: '현미밥 2/3공기 + 고단백 메인(닭가슴살·소고기 우둔살 150g)',
          },
          {
            time: '18:00',
            title: '운동 후 · 출근 전 식사',
            detail: '소화 잘되는 단백질 30g + 복합 탄수화물(고구마 또는 잡곡밥)',
          },
          {
            time: '01:30',
            title: '야간 보충식 (속 편한 고단백)',
            detail: '프로틴 음료 1팩 + 삶은 계란 2개 또는 그릭요거트 (야식·기름진 배달 회피)',
          },
          {
            time: '07:20',
            title: '퇴근 후 수면 전 가볍게',
            detail: '공복감이 클 때만 무가당 두유 또는 프로틴 반팩 · 바로 취침',
          },
        ],
      };
    case 'off1':
      return {
        type: 'off1',
        label: '휴무 1일차 (회복)',
        shortLabel: '휴무1',
        hoursLabel: '야간 퇴근 후 수면·회복일',
        workoutWindow: '오후 16:30 ~ 17:30',
        workoutTip: '오전 수면 회복이 최우선입니다. 컨디션에 맞춰 하체·코어 머신 중강도 루틴 권장',
        meals: [
          {
            time: '13:00',
            title: '기상 후 회복 첫 끼',
            detail: '순두부찌개 또는 닭가슴살 샐러드 + 현미밥 반공기',
          },
          {
            time: '17:45',
            title: '운동 후 고단백 저녁',
            detail: '단백질 35~40g 집중 섭취 (뒷다리살·닭가슴살·연어) + 쌈채소',
          },
          {
            time: '21:00',
            title: '단백질 방어선 마무리',
            detail: '부족한 단백질만큼 그릭요거트 또는 프로틴 음료로 채우기',
          },
        ],
      };
    case 'off2':
      return {
        type: 'off2',
        label: '휴무 2일차 (컨디션 최상)',
        shortLabel: '휴무2',
        hoursLabel: '규칙적 생활 · 증량 도전일',
        workoutWindow: '오전 10:30 또는 오후 15:00',
        workoutTip: '수면이 가장 안정적인 날입니다! 주요 머신 중량 +2.5kg 점진적 과부하에 도전하세요',
        meals: [
          {
            time: '09:00',
            title: '규칙적 아침',
            detail: '저당 프로틴 시리얼+우유 또는 삶은 계란 2개 + 통밀빵 1조각',
          },
          {
            time: '13:30',
            title: '운동 후 든든한 점심',
            detail: '단백질 35g + 현미밥 2/3공기 + 나물·김치',
          },
          {
            time: '18:30',
            title: '클린 고단백 저녁',
            detail: '닭가슴살·생선구이·두부 위주 저녁으로 다음 날 주간 근무 대비',
          },
        ],
      };
  }
}
