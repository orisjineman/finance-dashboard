import { describe, expect, it } from "vitest";
import { avgMonthlyHomeGain, lineDelta, monthChanges, recordMonth, sumLines } from "./records";
import type { AssetLine, MonthRecord } from "./types";

const lines: AssetLine[] = [
  { id: "a", name: "통장", amount: 1000, forHome: true },
  { id: "b", name: "연금", amount: 500, forHome: false },
];
const rec = (month: string, total: number, home: number, l: MonthRecord["lines"] = []): MonthRecord => ({ month, total, home, lines: l });

describe("records", () => {
  it("합계와 집 자금", () => {
    expect(sumLines(lines)).toEqual({ total: 1500, home: 1000 });
  });

  it("같은 달 기록은 바꾸고 달 순서로 정렬한다", () => {
    const out = recordMonth([rec("2026-12", 1, 1), rec("2026-10", 2, 2)], lines, "2026-12");
    expect(out.map((r) => [r.month, r.total])).toEqual([
      ["2026-10", 2],
      ["2026-12", 1500],
    ]);
    expect(out[1].lines).toEqual([
      { name: "통장", amount: 1000, forHome: true },
      { name: "연금", amount: 500, forHome: false },
    ]);
  });

  it("직전 기록 대비 변화 (최신 먼저, 건너뛴 달 수 포함)", () => {
    const ch = monthChanges([rec("2026-12", 1500, 1000), rec("2026-09", 1200, 800), rec("2026-08", 1000, 700)]);
    expect(ch.map((c) => [c.record.month, c.totalDelta, c.homeDelta, c.gapMonths])).toEqual([
      ["2026-12", 300, 200, 3],
      ["2026-09", 200, 100, 1],
      ["2026-08", null, null, 0],
    ]);
  });

  it("한 달 평균 집 자금 증가", () => {
    expect(avgMonthlyHomeGain([rec("2026-12", 0, 1000)])).toBeNull();
    expect(avgMonthlyHomeGain([rec("2026-12", 0, 1600), rec("2026-06", 0, 400)])).toBe(200);
  });

  it("줄별로 마지막 기록 대비 변화", () => {
    const last = rec("2026-11", 0, 0, [{ name: "통장", amount: 900, forHome: true }]);
    expect(lineDelta(lines[0], last)).toBe(100);
    expect(lineDelta(lines[1], last)).toBeNull();
    expect(lineDelta(lines[0], undefined)).toBeNull();
  });
});
