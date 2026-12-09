import React, { useRef, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  RotateCcw,
  Save,
  Syringe,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type {
  ActivityLevel,
  AppState,
  Gender,
  ShiftScheduleConfig,
  UserProfile,
} from '../types';
import {
  ACTIVITY_LABELS,
  calculateNutritionTargets,
  getAutoShiftForDate,
  getShiftTimelineGuide,
} from '../utils/nutritionCalc';

interface SettingsTabProps {
  state: AppState;
  todayISO: string;
  onUpdateProfile: (profile: UserProfile) => void;
  onUpdateShiftConfig: (config: ShiftScheduleConfig) => void;
  onUpdateMounjaro: (lastInjectionDate: string, dosageMg: number, cycleDays: number) => void;
  onDeleteInjectionHistory: (id: string) => void;
  onImportFullState: (nextState: AppState) => void;
  onResetToCleanStart: () => void;
  onRestoreSampleData: () => void;
}

const DOSE_OPTIONS = [2.5, 5, 7.5, 10, 12.5, 15];
const PROTEIN_MULTIPLIERS = [1.6, 1.7, 1.8, 1.9, 2.0];

export const SettingsTab: React.FC<SettingsTabProps> = ({
  state,
  todayISO,
  onUpdateProfile,
  onUpdateShiftConfig,
  onUpdateMounjaro,
  onDeleteInjectionHistory,
  onImportFullState,
  onResetToCleanStart,
  onRestoreSampleData,
}) => {
  const [profileForm, setProfileForm] = useState<UserProfile>(state.profile);
  const [bodyFatInput, setBodyFatInput] = useState<string>(
    typeof state.profile.bodyFatPercent === 'number' ? String(state.profile.bodyFatPercent) : ''
  );

  const [shiftForm, setShiftForm] = useState<ShiftScheduleConfig>(state.shiftConfig);
  const [mjDate, setMjDate] = useState(state.mounjaro.lastInjectionDate);
  const [mjDose, setMjDose] = useState(state.mounjaro.dosageMg);
  const [mjCycle, setMjCycle] = useState(state.mounjaro.cycleDays);

  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const previewProfile: UserProfile = {
    ...profileForm,
    bodyFatPercent: bodyFatInput.trim() === '' ? undefined : Number(bodyFatInput),
  };
  const liveTargets = calculateNutritionTargets(previewProfile);
  const previewShiftType = getAutoShiftForDate(shiftForm, todayISO);
  const previewShiftGuide = getShiftTimelineGuide(previewShiftType, shiftForm);

  const showStatus = (type: 'success' | 'error', text: string) => {
    setStatusMsg({ type, text });
    window.setTimeout(() => {
      setStatusMsg((curr) => (curr?.text === text ? null : curr));
    }, 3200);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedBodyFat =
      bodyFatInput.trim() === ''
        ? undefined
        : Math.min(65, Math.max(3, Math.round(Number(bodyFatInput) * 10) / 10));

    onUpdateProfile({
      ...profileForm,
      age: Math.max(15, Math.round(profileForm.age)),
      heightCm: Math.max(120, Math.round(profileForm.heightCm * 10) / 10),
      currentWeightKg: Math.max(30, Math.round(profileForm.currentWeightKg * 10) / 10),
      skeletalMuscleKg: Math.max(10, Math.round(profileForm.skeletalMuscleKg * 10) / 10),
      targetWeightKg: Math.max(30, Math.round(profileForm.targetWeightKg * 10) / 10),
      bodyFatPercent: Number.isNaN(cleanedBodyFat as number) ? undefined : cleanedBodyFat,
    });
    showStatus('success', '프로필 및 BMR · 단백질 방어선 설정이 저장되었습니다.');
  };

  const handleSaveShift = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateShiftConfig(shiftForm);
    showStatus('success', '교대근무 패턴과 근무 시간이 저장되었습니다.');
  };

  const handleSaveMounjaro = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateMounjaro(mjDate, mjDose, Math.max(1, mjCycle));
    showStatus('success', '마운자로 투여 주기 설정이 저장되었습니다.');
  };

  const handleExportJSON = () => {
    try {
      const payload = JSON.stringify(state, null, 2);
      const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mintbalance-backup-${todayISO}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showStatus('success', `백업 파일(mintbalance-backup-${todayISO}.json)을 내려받았습니다.`);
    } catch {
      showStatus('error', '백업 파일 생성 중 오류가 발생했습니다.');
    }
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppState;
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          !parsed.profile ||
          !parsed.shiftConfig ||
          !parsed.mounjaro
        ) {
          showStatus('error', '올바른 민트밸런스 백업 JSON 파일이 아닙니다.');
          return;
        }
        onImportFullState(parsed);
        setProfileForm(parsed.profile);
        setBodyFatInput(
          typeof parsed.profile.bodyFatPercent === 'number'
            ? String(parsed.profile.bodyFatPercent)
            : ''
        );
        setShiftForm(parsed.shiftConfig);
        setMjDate(parsed.mounjaro.lastInjectionDate);
        setMjDose(parsed.mounjaro.dosageMg);
        setMjCycle(parsed.mounjaro.cycleDays);
        showStatus('success', '백업 데이터를 성공적으로 복원했습니다.');
      } catch {
        showStatus('error', 'JSON 파일을 읽지 못했습니다. 파일 형식을 확인해 주세요.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmCleanReset = () => {
    onResetToCleanStart();
    setConfirmReset(false);
    showStatus('success', '샘플 데이터를 비우고 내 기록으로 새로 시작합니다.');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">설정 및 데이터 관리</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          모든 기록은 브라우저에 자동 저장되며 JSON 백업으로 안전하게 보관할 수 있습니다
        </p>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
            statusMsg.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Profile & BMR Engine */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 lg:col-span-7">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">기본 프로필 & 맞춤 탄단지 계산</h2>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
            {/* Gender Segmented Toggle */}
            <div className="grid grid-cols-2 gap-2">
              {(['male', 'female'] as Gender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setProfileForm((p) => ({ ...p, gender: g }))}
                  className={`min-h-[44px] rounded-xl border text-sm font-semibold transition-all ${
                    profileForm.gender === g
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-[#F8FAFC] text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {g === 'male' ? '남성' : '여성'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className="block text-xs font-medium text-slate-600">
                만 나이 (세)
                <input
                  type="number"
                  min="15"
                  max="100"
                  value={profileForm.age}
                  onChange={(e) => setProfileForm((p) => ({ ...p, age: Number(e.target.value) }))}
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm font-semibold tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none"
                  required
                />
              </label>

              <label className="block text-xs font-medium text-slate-600">
                키 (cm)
                <input
                  type="number"
                  min="120"
                  max="230"
                  step="0.5"
                  value={profileForm.heightCm}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, heightCm: Number(e.target.value) }))
                  }
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm font-semibold tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none"
                  required
                />
              </label>

              <label className="block text-xs font-medium text-slate-600">
                현재 체중 (kg)
                <input
                  type="number"
                  min="30"
                  max="250"
                  step="0.1"
                  value={profileForm.currentWeightKg}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, currentWeightKg: Number(e.target.value) }))
                  }
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm font-semibold tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none"
                  required
                />
              </label>

              <label className="block text-xs font-medium text-emerald-700">
                골격근량 (kg)
                <input
                  type="number"
                  min="10"
                  max="100"
                  step="0.1"
                  value={profileForm.skeletalMuscleKg}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, skeletalMuscleKg: Number(e.target.value) }))
                  }
                  className="mt-1 h-11 w-full rounded-xl border border-emerald-300 bg-white px-3 font-mono text-sm font-bold text-emerald-800 tabular-nums focus:border-emerald-500 focus:outline-none"
                  required
                />
              </label>

              <label className="block text-xs font-medium text-slate-600">
                목표 체중 (kg)
                <input
                  type="number"
                  min="30"
                  max="200"
                  step="0.1"
                  value={profileForm.targetWeightKg}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, targetWeightKg: Number(e.target.value) }))
                  }
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm font-semibold tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none"
                  required
                />
              </label>

              <label className="block text-xs font-medium text-slate-600">
                체지방률 % (선택)
                <input
                  type="number"
                  min="3"
                  max="65"
                  step="0.1"
                  value={bodyFatInput}
                  onChange={(e) => setBodyFatInput(e.target.value)}
                  placeholder="미입력 시 Mifflin"
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm font-semibold tabular-nums placeholder:font-sans placeholder:text-xs focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </label>
            </div>

            {/* Activity Level */}
            <div>
              <span className="block text-xs font-medium text-slate-600">평소 활동량</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((level) => {
                  const info = ACTIVITY_LABELS[level];
                  const active = profileForm.activityLevel === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setProfileForm((p) => ({ ...p, activityLevel: level }))}
                      className={`min-h-[54px] rounded-xl border px-3 py-2 text-left transition-all ${
                        active
                          ? 'border-emerald-500 bg-emerald-50/70'
                          : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-300'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900">{info.label}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{info.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Protein Multiplier Selector */}
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-800">체중 1kg당 목표 단백질 기준</span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  {profileForm.proteinMultiplier.toFixed(1)} g/kg → {liveTargets.targetProteinG}g/일
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-5 gap-1.5 rounded-xl bg-slate-100 p-1">
                {PROTEIN_MULTIPLIERS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setProfileForm((p) => ({ ...p, proteinMultiplier: m }))}
                    className={`min-h-[40px] rounded-lg font-mono text-xs font-bold transition-all tabular-nums ${
                      profileForm.proteinMultiplier === m
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {m.toFixed(1)}g
                  </button>
                ))}
              </div>
            </div>

            {/* Live Computed Engine Preview */}
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 text-xs tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-emerald-900">자동 산출 미리보기 ({liveTargets.bmrMethod})</span>
                <span className="font-mono text-emerald-800">
                  BMR {liveTargets.bmr.toLocaleString()} · TDEE {liveTargets.tdee.toLocaleString()} kcal
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-lg bg-white px-2.5 py-2">
                  <span className="text-[11px] text-slate-500">목표 칼로리</span>
                  <p className="font-mono text-sm font-bold text-slate-900">
                    {liveTargets.targetCalories.toLocaleString()} kcal
                  </p>
                </div>
                <div className="rounded-lg bg-white px-2.5 py-2">
                  <span className="text-[11px] font-semibold text-emerald-700">최소/목표 단백질</span>
                  <p className="font-mono text-sm font-bold text-emerald-700">
                    {liveTargets.minProteinG}~{liveTargets.targetProteinG}g
                  </p>
                </div>
                <div className="rounded-lg bg-white px-2.5 py-2">
                  <span className="text-[11px] text-slate-500">목표 탄수화물</span>
                  <p className="font-mono text-sm font-bold text-slate-900">
                    {liveTargets.targetCarbsG}g
                  </p>
                </div>
                <div className="rounded-lg bg-white px-2.5 py-2">
                  <span className="text-[11px] text-slate-500">목표 지방</span>
                  <p className="font-mono text-sm font-bold text-slate-900">
                    {liveTargets.targetFatG}g
                  </p>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-sm font-semibold text-white hover:bg-emerald-600"
            >
              <Save className="h-4 w-4" />
              프로필 및 목표 저장하기
            </button>
          </form>
        </section>

        {/* Right Column: Shift Config + Mounjaro Config + Backup/Reset */}
        <div className="space-y-5 lg:col-span-5">
          {/* Shift Work Pattern Config */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">교대근무 4일 주기 설정</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              주간 → 야간 → 휴무1 → 휴무2 순서로 자동 반복됩니다.
            </p>

            <form onSubmit={handleSaveShift} className="mt-3.5 space-y-3">
              <label className="block text-xs font-medium text-slate-600">
                주간 근무 시작 기준일
                <input
                  type="date"
                  value={shiftForm.cycleStartDate}
                  onChange={(e) =>
                    setShiftForm((s) => ({ ...s, cycleStartDate: e.target.value }))
                  }
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm"
                  required
                />
              </label>

              <p className="text-xs font-semibold text-emerald-700">
                현재 기준일 적용 시 오늘({todayISO})은 &lsquo;{previewShiftGuide.label}&rsquo;입니다.
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-xs font-medium text-slate-600">
                  주간 시작
                  <input
                    type="time"
                    value={shiftForm.dayStart}
                    onChange={(e) => setShiftForm((s) => ({ ...s, dayStart: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  주간 종료
                  <input
                    type="time"
                    value={shiftForm.dayEnd}
                    onChange={(e) => setShiftForm((s) => ({ ...s, dayEnd: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  야간 시작
                  <input
                    type="time"
                    value={shiftForm.nightStart}
                    onChange={(e) => setShiftForm((s) => ({ ...s, nightStart: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  야간 종료
                  <input
                    type="time"
                    value={shiftForm.nightEnd}
                    onChange={(e) => setShiftForm((s) => ({ ...s, nightEnd: e.target.value }))}
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800"
              >
                교대근무 패턴 저장
              </button>
            </form>
          </section>

          {/* Mounjaro Schedule Settings */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center gap-2">
              <Syringe className="h-4 w-4 text-emerald-600" />
              <h2 className="text-base font-bold text-slate-900">마운자로 투여 주기 관리</h2>
            </div>

            <form onSubmit={handleSaveMounjaro} className="mt-3.5 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-3 sm:col-span-1 block text-xs font-medium text-slate-600">
                  최근 투여일
                  <input
                    type="date"
                    value={mjDate}
                    onChange={(e) => setMjDate(e.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-2.5 text-xs"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  용량
                  <select
                    value={mjDose}
                    onChange={(e) => setMjDose(Number(e.target.value))}
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-2.5 font-mono text-sm"
                  >
                    {DOSE_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}mg
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  주기 (일)
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={mjCycle}
                    onChange={(e) => setMjCycle(Number(e.target.value))}
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-2.5 font-mono text-sm"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                투여 주기 반영
              </button>
            </form>

            {state.mounjaro.history.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold text-slate-600">최근 투여 이력</p>
                <ul className="mt-2 divide-y divide-slate-100 text-xs">
                  {state.mounjaro.history.slice(0, 5).map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                      <div>
                        <span className="font-mono font-bold text-slate-800">{item.date}</span>
                        <span className="ml-2 font-mono font-semibold text-emerald-700">
                          {item.dosageMg}mg
                        </span>
                        {item.note && <p className="text-[11px] text-slate-500">{item.note}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteInjectionHistory(item.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                        aria-label="투여 이력 삭제"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Data Backup, Restore & Sample Reset */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">데이터 백업 · 복원 및 초기화</h2>
            <p className="mt-1 text-xs text-slate-500">
              기기 변경이나 브라우저 캐시 삭제에 대비해 JSON 파일로 전체 기록을 백업하세요.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleExportJSON}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Download className="h-4 w-4" />
                JSON 백업 내보내기
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                <Upload className="h-4 w-4" />
                JSON 백업 불러오기
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFileChange}
                className="hidden"
              />
            </div>

            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/60 px-4 text-xs font-bold text-rose-700 hover:bg-rose-100/70"
                >
                  <RotateCcw className="h-4 w-4" />
                  샘플 데이터 초기화 (내 기록으로 새로 시작)
                </button>
              ) : (
                <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5">
                  <p className="text-xs font-semibold text-rose-800">
                    모든 식단 · 운동 · 체성분 기록을 비우고 현재 프로필로 새로 시작할까요?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="h-10 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCleanReset}
                      className="inline-flex h-10 items-center justify-center gap-1 rounded-lg bg-rose-600 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      <Check className="h-3.5 w-3.5" />
                      초기화 실행
                    </button>
                  </div>
                </div>
              )}

              {!state.isSampleData && (
                <button
                  type="button"
                  onClick={() => {
                    onRestoreSampleData();
                    showStatus('success', '2주 분량의 체험용 샘플 데이터를 다시 불러왔습니다.');
                  }}
                  className="h-10 w-full rounded-xl text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  2주 샘플 데이터 다시 체험하기
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
