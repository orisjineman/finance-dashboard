import type { AssetLine, MonthRecord } from "./types";

export function sumLines(lines: { amount: number; forHome: boolean }[]): { total: number; home: number } {
  let total = 0;
  let home = 0;
  for (const l of lines) {
    total += l.amount || 0;
    if (l.forHome) home += l.amount || 0;
  }
  return { total, home };
}

// 지금 줄들을 month의 기록으로 남긴다. 같은 달 기록이 있으면 바꾸고, 달 순서대로 정렬한다.
export function recordMonth(records: MonthRecord[], lines: AssetLine[], month: string): MonthRecord[] {
  const rec: MonthRecord = { month, ...sumLines(lines), lines: lines.map((l) => ({ name: l.name, amount: l.amount, forHome: l.forHome })) };
  return [...records.filter((r) => r.month !== month), rec].sort((a, b) => a.month.localeCompare(b.month));
}

export interface MonthChange {
  record: MonthRecord;
  totalDelta: number | null; // 직전 기록 대비 (첫 기록이면 null)
  homeDelta: number | null;
  gapMonths: number; // 직전 기록과 몇 달 떨어졌는지 (1이면 바로 전달)
}

// 기록마다 직전 기록 대비 변화. 최신이 먼저.
export function monthChanges(records: MonthRecord[]): MonthChange[] {
  const sorted = [...records].sort((a, b) => a.month.localeCompare(b.month));
  return sorted
    .map((record, i) => {
      const prev = sorted[i - 1];
      return {
        record,
        totalDelta: prev ? record.total - prev.total : null,
        homeDelta: prev ? record.home - prev.home : null,
        gapMonths: prev ? monthDiff(prev.month, record.month) : 0,
      };
    })
    .reverse();
}

// 최근 기록들의 한 달 평균 집 자금 증가 (기록이 2개 미만이면 null). 계획한 월 저축과 견줘 본다.
export function avgMonthlyHomeGain(records: MonthRecord[], lookback = 6): number | null {
  const sorted = [...records].sort((a, b) => a.month.localeCompare(b.month));
  if (sorted.length < 2) return null;
  const last = sorted[sorted.length - 1];
  const first = sorted[Math.max(0, sorted.length - 1 - lookback)];
  const months = monthDiff(first.month, last.month);
  return months > 0 ? (last.home - first.home) / months : null;
}

// 지금 줄의 금액과 마지막 기록에서 같은 이름 줄의 금액 차이 (없으면 null)
export function lineDelta(line: AssetLine, last: MonthRecord | undefined): number | null {
  const prev = last?.lines.find((l) => l.name === line.name);
  return prev ? line.amount - prev.amount : null;
}

function monthDiff(from: string, to: string): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}
