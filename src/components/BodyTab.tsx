import React, { useMemo, useRef, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Camera,
  Check,
  Loader2,
  Plus,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
import type { AppState, BodyMetricEntry } from '../types';
import { formatKoreanDate } from '../utils/nutritionCalc';

interface BodyTabProps {
  state: AppState;
  todayISO: string;
  onSaveBodyMetric: (entry: Omit<BodyMetricEntry, 'id'>) => void;
  onDeleteBodyMetric: (id: string) => void;
}

type ChartView = 'dual' | 'bodyfat';

interface InBodyExtractResult {
  date: string | null;
  weightKg: number | null;
  skeletalMuscleKg: number | null;
  bodyFatPercent: number | null;
  bodyFatMassKg: number | null;
  bmrKcal: number | null;
  inbodyScore: number | null;
}

async function prepareImageForUpload(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('이미지 파일을 읽을 수 없습니다.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => {
        // Fallback: send original file if browser cannot decode into canvas (e.g., HEIC)
        resolve({ base64: dataUrl, mimeType: file.type || 'image/jpeg', previewUrl: dataUrl });
      };
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ base64: dataUrl, mimeType: file.type || 'image/jpeg', previewUrl: dataUrl });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.88);
        resolve({ base64: compressedUrl, mimeType: 'image/jpeg', previewUrl: compressedUrl });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const BodyTab: React.FC<BodyTabProps> = ({
  state,
  todayISO,
  onSaveBodyMetric,
  onDeleteBodyMetric,
}) => {
  const [chartView, setChartView] = useState<ChartView>('dual');
  const [date, setDate] = useState(todayISO);
  const [weightKg, setWeightKg] = useState(String(state.profile.currentWeightKg));
  const [muscleKg, setMuscleKg] = useState(String(state.profile.skeletalMuscleKg));
  const [bodyFatPct, setBodyFatPct] = useState(String(state.profile.bodyFatPercent ?? 25));
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // InBody screenshot OCR upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inbodyPreview, setInbodyPreview] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractedMeta, setExtractedMeta] = useState<InBodyExtractResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const sortedAsc = useMemo(
    () => [...state.bodyMetrics].sort((a, b) => (a.date > b.date ? 1 : -1)),
    [state.bodyMetrics]
  );

  const sortedDesc = useMemo(() => [...sortedAsc].reverse(), [sortedAsc]);

  const firstEntry = sortedAsc[0];
  const latestEntry = sortedAsc[sortedAsc.length - 1];

  const weightDelta =
    firstEntry && latestEntry
      ? Math.round((latestEntry.weightKg - firstEntry.weightKg) * 10) / 10
      : 0;
  const muscleDelta =
    firstEntry && latestEntry
      ? Math.round((latestEntry.skeletalMuscleKg - firstEntry.skeletalMuscleKg) * 10) / 10
      : 0;
  const currentWeight = latestEntry ? latestEntry.weightKg : state.profile.currentWeightKg;
  const remainingToGoal = Math.round((currentWeight - state.profile.targetWeightKg) * 10) / 10;

  const chartData = useMemo(
    () =>
      sortedAsc.map((item) => ({
        ...item,
        label: item.date.slice(5).replace('-', '/'),
      })),
    [sortedAsc]
  );

  // Tight domains so weight decreasing while skeletal muscle stays stable/rises is crystal clear
  const domains = useMemo(() => {
    if (sortedAsc.length === 0) {
      return {
        weight: [60, 90] as [number, number],
        muscle: [25, 45] as [number, number],
        bodyFat: [15, 35] as [number, number],
      };
    }
    const weights = sortedAsc.map((d) => d.weightKg);
    const muscles = sortedAsc.map((d) => d.skeletalMuscleKg);
    const fats = sortedAsc.map((d) => d.bodyFatPercent);

    return {
      weight: [
        Math.floor((Math.min(...weights) - 1.2) * 10) / 10,
        Math.ceil((Math.max(...weights) + 1.2) * 10) / 10,
      ] as [number, number],
      muscle: [
        Math.floor((Math.min(...muscles) - 1.0) * 10) / 10,
        Math.ceil((Math.max(...muscles) + 1.0) * 10) / 10,
      ] as [number, number],
      bodyFat: [
        Math.floor((Math.min(...fats) - 1.5) * 10) / 10,
        Math.ceil((Math.max(...fats) + 1.5) * 10) / 10,
      ] as [number, number],
    };
  }, [sortedAsc]);

  const handleProcessInBodyFile = async (file: File) => {
    setExtractError(null);
    setExtractedMeta(null);
    setExtracting(true);

    try {
      const { base64, mimeType, previewUrl } = await prepareImageForUpload(file);
      setInbodyPreview(previewUrl);

      const response = await fetch('/api/parse-inbody', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });

      const data = (await response.json()) as Partial<InBodyExtractResult> & { error?: string };

      if (!response.ok) {
        setExtractError(data.error || '인바디 수치를 추출하지 못했습니다.');
        return;
      }

      const result: InBodyExtractResult = {
        date: data.date ?? null,
        weightKg: typeof data.weightKg === 'number' ? data.weightKg : null,
        skeletalMuscleKg: typeof data.skeletalMuscleKg === 'number' ? data.skeletalMuscleKg : null,
        bodyFatPercent: typeof data.bodyFatPercent === 'number' ? data.bodyFatPercent : null,
        bodyFatMassKg: typeof data.bodyFatMassKg === 'number' ? data.bodyFatMassKg : null,
        bmrKcal: typeof data.bmrKcal === 'number' ? data.bmrKcal : null,
        inbodyScore: typeof data.inbodyScore === 'number' ? data.inbodyScore : null,
      };

      setExtractedMeta(result);
      if (result.date) setDate(result.date);
      if (result.weightKg !== null) setWeightKg(String(result.weightKg));
      if (result.skeletalMuscleKg !== null) setMuscleKg(String(result.skeletalMuscleKg));
      if (result.bodyFatPercent !== null) setBodyFatPct(String(result.bodyFatPercent));
    } catch {
      setExtractError('네트워크 오류가 발생했습니다. 잠시 후 다시 시도하거나 아래에 직접 입력해 주세요.');
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleProcessInBodyFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void handleProcessInBodyFile(file);
    }
  };

  const handleClearInBodyUpload = () => {
    setInbodyPreview(null);
    setExtractedMeta(null);
    setExtractError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Math.round((Number(weightKg) || 0) * 10) / 10;
    const m = Math.round((Number(muscleKg) || 0) * 10) / 10;
    const bf = Math.round((Number(bodyFatPct) || 0) * 10) / 10;
    if (w <= 0 || m <= 0) return;

    onSaveBodyMetric({
      date,
      weightKg: w,
      skeletalMuscleKg: m,
      bodyFatPercent: bf,
    });
    setSavedMsg(`${formatKoreanDate(date)} 체성분이 저장되고 BMR · 단백질 목표에 반영되었습니다.`);
    window.setTimeout(() => setSavedMsg(null), 2600);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">체성분 추이 분석</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          체중은 감량하고 골격근량은 유지 · 상승하는 건강한 감량 곡선을 추적합니다
        </p>
      </div>

      {/* Top 3 Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
          <span className="text-xs font-medium text-slate-500">시작 대비 체중 변화</span>
          <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
            <span className="font-mono text-2xl font-bold text-slate-900">
              {weightDelta > 0 ? `+${weightDelta}` : weightDelta}
              <span className="ml-0.5 text-sm font-semibold text-slate-500">kg</span>
            </span>
            {weightDelta <= 0 && (
              <span className="inline-flex items-center text-xs font-semibold text-emerald-700">
                <ArrowDownRight className="h-3.5 w-3.5" />
                감량 중
              </span>
            )}
          </div>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {firstEntry ? `${firstEntry.weightKg}kg → ${currentWeight}kg` : `현재 ${currentWeight}kg`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
          <span className="text-xs font-medium text-slate-500">목표 체중까지 남은 거리</span>
          <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
            <span className="font-mono text-2xl font-bold text-slate-900">
              {remainingToGoal > 0 ? remainingToGoal : 0}
              <span className="ml-0.5 text-sm font-semibold text-slate-500">kg</span>
            </span>
            <span className="text-xs font-semibold text-slate-600">
              {remainingToGoal <= 0 ? '목표 달성!' : '남음'}
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            현재 {currentWeight}kg · 목표 {state.profile.targetWeightKg}kg
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 sm:p-5">
          <span className="text-xs font-semibold text-emerald-800">골격근량 증감 (근손실 체크)</span>
          <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
            <span className="font-mono text-2xl font-bold text-emerald-700">
              {muscleDelta >= 0 ? `+${muscleDelta}` : muscleDelta}
              <span className="ml-0.5 text-sm font-semibold text-emerald-600">kg</span>
            </span>
            <span className="inline-flex items-center text-xs font-semibold text-emerald-700">
              {muscleDelta >= 0 ? (
                <>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  근육 방어 성공
                </>
              ) : (
                '단백질 보충 필요'
              )}
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-emerald-800/80 tabular-nums">
            {firstEntry && latestEntry
              ? `${firstEntry.skeletalMuscleKg}kg → ${latestEntry.skeletalMuscleKg}kg`
              : `현재 ${state.profile.skeletalMuscleKg}kg`}
          </p>
        </div>
      </div>

      {/* Main Chart Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {chartView === 'dual' ? '체중 vs 골격근량 듀얼 추이' : '체지방률(%) 변화 추이'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {chartView === 'dual'
                ? '회색 선(체중)은 내려가고 민트 선(골격근량)은 유지·상승하는 흐름을 확인하세요'
                : '근육량 대비 체지방률 감소 추세'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setChartView('dual')}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                chartView === 'dual' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              체중 · 골격근량
            </button>
            <button
              type="button"
              onClick={() => setChartView('bodyfat')}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                chartView === 'bodyfat' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              체지방률 (%)
            </button>
          </div>
        </div>

        {/* Clean Chart Legend */}
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
          {chartView === 'dual' ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                체중 (kg · 좌측 축)
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                골격근량 (kg · 우측 축)
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-teal-700">
              <span className="h-2.5 w-2.5 rounded-full bg-teal-500" />
              체지방률 (%)
            </span>
          )}
        </div>

        <div className="mt-4 h-[290px] w-full sm:h-[340px]">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              {chartView === 'dual' ? (
                <LineChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="weight"
                    orientation="left"
                    domain={domains.weight}
                    tick={{ fontSize: 12, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                    unit="kg"
                  />
                  <YAxis
                    yAxisId="muscle"
                    orientation="right"
                    domain={domains.muscle}
                    tick={{ fontSize: 12, fill: '#059669' }}
                    axisLine={false}
                    tickLine={false}
                    unit="kg"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '12px',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    }}
                    formatter={(value, name) => {
                      const label = name === 'weightKg' ? '체중' : '골격근량';
                      return [`${value} kg`, label];
                    }}
                    labelFormatter={(label) => `측정일 ${label}`}
                  />
                  <Line
                    yAxisId="weight"
                    type="monotone"
                    dataKey="weightKg"
                    name="weightKg"
                    stroke="#334155"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#334155', strokeWidth: 2, stroke: '#FFFFFF' }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    yAxisId="muscle"
                    type="monotone"
                    dataKey="skeletalMuscleKg"
                    name="skeletalMuscleKg"
                    stroke="#10B981"
                    strokeWidth={3}
                    dot={{ r: 4.5, fill: '#10B981', strokeWidth: 2, stroke: '#FFFFFF' }}
                    activeDot={{ r: 6.5 }}
                  />
                </LineChart>
              ) : (
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={domains.bodyFat}
                    tick={{ fontSize: 12, fill: '#0F766E' }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '12px',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    }}
                    formatter={(value) => [`${value}%`, '체지방률']}
                    labelFormatter={(label) => `측정일 ${label}`}
                  />
                  <Line
                    type="monotone"
                    dataKey="bodyFatPercent"
                    stroke="#14B8A6"
                    strokeWidth={3}
                    dot={{ r: 4.5, fill: '#14B8A6', strokeWidth: 2, stroke: '#FFFFFF' }}
                    activeDot={{ r: 6.5 }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] text-center">
              <Scale className="h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700">체성분 기록이 아직 없습니다</p>
              <p className="mt-0.5 text-xs text-slate-500">아래에서 첫 인바디·체중 기록을 입력해 보세요.</p>
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* New Measurement Form + InBody Screenshot Auto-Extract */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 lg:col-span-5">
          <h2 className="text-base font-bold text-slate-900">인바디 자동 추출 / 체성분 기록</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            인바디 결과지 캡쳐본이나 사진을 올리면 체중·골격근량·체지방률이 자동 입력됩니다
          </p>

          {/* InBody Screenshot Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`mt-3.5 rounded-xl border border-dashed p-4 transition-colors ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50/70'
                : 'border-slate-300 bg-[#F8FAFC]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileInputChange}
              className="hidden"
            />

            {!inbodyPreview ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={extracting}
                className="flex min-h-[76px] w-full flex-col items-center justify-center gap-1.5 text-center"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Camera className="h-5 w-5" />
                </div>
                <span className="text-sm font-bold text-slate-800">
                  인바디 캡쳐본 / 사진 업로드
                </span>
                <span className="text-[11px] text-slate-500">
                  모바일 인바디 앱 캡쳐 · 출력 결과지 사진 모두 지원
                </span>
              </button>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <img
                    src={inbodyPreview}
                    alt="업로드된 인바디 결과지 미리보기"
                    className="h-16 w-16 shrink-0 rounded-lg border border-slate-200 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    {extracting ? (
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                        <span>인바디 수치를 읽는 중...</span>
                      </div>
                    ) : extractedMeta ? (
                      <div>
                        <p className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                          <Check className="h-4 w-4" />
                          인바디 수치 자동 입력 완료
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                          아래 입력 칸을 확인한 뒤 저장 버튼을 눌러주세요
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-slate-700">이미지 업로드됨</p>
                    )}

                    <div className="mt-1.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={extracting}
                        className="text-xs font-semibold text-emerald-700 underline hover:text-emerald-800"
                      >
                        다른 이미지 선택
                      </button>
                      <button
                        type="button"
                        onClick={handleClearInBodyUpload}
                        className="inline-flex items-center gap-0.5 text-xs text-slate-500 hover:text-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                        닫기
                      </button>
                    </div>
                  </div>
                </div>

                {extractedMeta &&
                  (extractedMeta.bodyFatMassKg || extractedMeta.bmrKcal || extractedMeta.inbodyScore) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200/80 pt-2.5 font-mono text-[11px] text-slate-600 tabular-nums">
                      <span className="font-sans font-semibold text-slate-500">추가 인식:</span>
                      {extractedMeta.bodyFatMassKg && (
                        <span>체지방량 {extractedMeta.bodyFatMassKg}kg</span>
                      )}
                      {extractedMeta.bmrKcal && (
                        <span>기초대사량 {extractedMeta.bmrKcal.toLocaleString()}kcal</span>
                      )}
                      {extractedMeta.inbodyScore && (
                        <span>인바디 점수 {extractedMeta.inbodyScore}점</span>
                      )}
                    </div>
                  )}
              </div>
            )}

            {extractError && (
              <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {extractError}
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <label className="block text-xs font-medium text-slate-600">
              측정 날짜
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                required
              />
            </label>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="block text-xs font-medium text-slate-600">
                체중 (kg)
                <input
                  type="number"
                  min="20"
                  max="250"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none"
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
                  value={muscleKg}
                  onChange={(e) => setMuscleKg(e.target.value)}
                  className="mt-1 h-11 w-full rounded-xl border border-emerald-300 bg-white px-3 font-mono text-sm font-bold text-emerald-800 tabular-nums focus:border-emerald-500 focus:outline-none"
                  required
                />
              </label>
              <label className="block text-xs font-medium text-slate-600">
                체지방률 (%)
                <input
                  type="number"
                  min="3"
                  max="65"
                  step="0.1"
                  value={bodyFatPct}
                  onChange={(e) => setBodyFatPct(e.target.value)}
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none"
                  required
                />
              </label>
            </div>

            {savedMsg && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                {savedMsg}
              </p>
            )}

            <button
              type="submit"
              className="inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-sm font-semibold text-white hover:bg-emerald-600 active:scale-[0.99]"
            >
              <Plus className="h-4 w-4" />
              체성분 저장하기
            </button>
          </form>
        </section>

        {/* History Table */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">날짜별 측정 기록</h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">총 {sortedDesc.length}건</span>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-semibold">날짜</th>
                  <th className="px-3 py-2.5 text-right font-semibold">체중</th>
                  <th className="px-3 py-2.5 text-right font-semibold text-emerald-700">골격근량</th>
                  <th className="px-3 py-2.5 text-right font-semibold">체지방률</th>
                  <th className="py-2.5 pl-2 text-right font-semibold">삭제</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {sortedDesc.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-sans font-medium text-slate-800 whitespace-nowrap">
                      {entry.date}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                      {entry.weightKg.toFixed(1)}kg
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-emerald-700">
                      {entry.skeletalMuscleKg.toFixed(1)}kg
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      {entry.bodyFatPercent.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteBodyMetric(entry.id)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`${entry.date} 기록 삭제`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
