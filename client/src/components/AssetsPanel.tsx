import { useState } from "react";
import type { AssetLine, MonthRecord } from "../types";
import { lineDelta, monthChanges, recordMonth, sumLines } from "../records";
import { fmtDelta, fmtEok, fmtMan, monthKey, monthLabel, newId } from "../utils";
import LineChart from "./LineChart";
import MoneyInput from "./MoneyInput";
import SectionTitle from "./SectionTitle";
import { useToday } from "../useToday";

interface Props {
  lines: AssetLine[];
  onLinesChange: (lines: AssetLine[]) => void;
  records: MonthRecord[];
  onRecordsChange: (records: MonthRecord[]) => void;
}

const monthTime = (ym: string) => new Date(`${ym}-01T00:00:00`).getTime();

function DeltaCell({ v }: { v: number | null }) {
  if (v === null) return <td className="num soft">-</td>;
  return <td className={`num ${v > 0 ? "up" : v < 0 ? "down" : "soft"}`}>{fmtDelta(v)}</td>;
}

export default function AssetsPanel({ lines, onLinesChange, records, onRecordsChange }: Props) {
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const now = monthKey(useToday());
  const sorted = [...records].sort((a, b) => a.month.localeCompare(b.month));
  const last = sorted[sorted.length - 1];
  const current = sumLines(lines);
  const recordedThisMonth = last?.month === now;
  const changes = monthChanges(records);

  const patch = (id: string, p: Partial<AssetLine>) => onLinesChange(lines.map((l) => (l.id === id ? { ...l, ...p } : l)));

  return (
    <section className="panel">
      <div className="stat-grid">
        <div className="stat">
          <div className="label">지금 전체 자산</div>
          <div className="value">{fmtMan(current.total)}</div>
          {last && <div className="sub">마지막 기록({monthLabel(last.month)})보다 {fmtDelta(current.total - last.total)}</div>}
        </div>
        <div className="stat">
          <div className="label">그중 집 자금</div>
          <div className="value">{fmtMan(current.home)}</div>
          {last && <div className="sub">마지막 기록보다 {fmtDelta(current.home - last.home)}</div>}
        </div>
      </div>

      <SectionTitle>지금 잔액</SectionTitle>
      <div className="card">
        <p className="note top">바뀐 줄만 고치고 아래 버튼을 눌러 이번 달 기록으로 남겨. 계좌를 하나하나 적지 말고 몇 줄로 묶어서 적으면 돼.</p>
        <div className="table-scroll">
          <table className="grid">
            <thead>
              <tr>
                <th>이름</th>
                <th>집 자금</th>
                <th className="num">잔액 (원)</th>
                <th className="num">지난 기록 대비</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}>
                  <td>
                    <input className="cell-input" value={l.name} onChange={(e) => patch(l.id, { name: e.target.value })} aria-label="이름" />
                  </td>
                  <td>
                    <input type="checkbox" checked={l.forHome} onChange={(e) => patch(l.id, { forHome: e.target.checked })} aria-label="집 살 때 쓸 수 있는 돈" />
                  </td>
                  <td className="num">
                    <MoneyInput value={l.amount} onChange={(v) => patch(l.id, { amount: v })} />
                  </td>
                  <DeltaCell v={lineDelta(l, last)} />
                  <td>
                    <button className="btn ghost sm" onClick={() => onLinesChange(lines.filter((x) => x.id !== l.id))} aria-label={`${l.name} 줄 지우기`}>
                      삭제
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="actions">
          <button className="btn ghost" onClick={() => onLinesChange([...lines, { id: newId("l"), name: "", amount: 0, forHome: true }])}>
            줄 추가
          </button>
          <button className="btn" onClick={() => onRecordsChange(recordMonth(records, lines, now))}>
            {recordedThisMonth ? `${monthLabel(now)} 기록 다시 하기` : `${monthLabel(now)} 기록하기`}
          </button>
        </div>
        <p className="note">
          {recordedThisMonth
            ? "이번 달은 이미 기록했어. 다시 누르면 지금 잔액으로 바꿔."
            : last
              ? `마지막 기록은 ${monthLabel(last.month)}이야.`
              : "아직 기록이 없어. 첫 기록을 남겨봐."}{" "}
          '집 자금'에 체크한 줄의 합이 내 집 마련 계산의 지금 집 자금이야.
        </p>
      </div>

      {sorted.length > 0 && (
        <>
          <SectionTitle>월별 추이</SectionTitle>
          <div className="card">
            <LineChart
              series={[
                { label: "전체 자산", color: "var(--accent)", points: sorted.map((r) => ({ t: monthTime(r.month), y: r.total })) },
                { label: "집 자금", color: "var(--safe)", points: sorted.map((r) => ({ t: monthTime(r.month), y: r.home })) },
              ]}
              yFormat={fmtEok}
              valueFormat={fmtMan}
            />
            <div className="table-scroll">
              <table className="grid">
                <thead>
                  <tr>
                    <th>달</th>
                    <th className="num">전체 자산</th>
                    <th className="num">증감</th>
                    <th className="num">집 자금</th>
                    <th className="num">증감</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map((c) => (
                    <tr key={c.record.month}>
                      <td>
                        {c.record.month.replace("-", ".")}
                        {c.gapMonths > 1 && <span className="soft"> ({c.gapMonths}달 만)</span>}
                      </td>
                      <td className="num">{fmtMan(c.record.total)}</td>
                      <DeltaCell v={c.totalDelta} />
                      <td className="num">{fmtMan(c.record.home)}</td>
                      <DeltaCell v={c.homeDelta} />
                      <td>
                        {confirmDelete === c.record.month ? (
                          <>
                            <button className="btn sm" onClick={() => { onRecordsChange(records.filter((r) => r.month !== c.record.month)); setConfirmDelete(null); }}>
                              지우기
                            </button>{" "}
                            <button className="btn ghost sm" onClick={() => setConfirmDelete(null)}>
                              취소
                            </button>
                          </>
                        ) : (
                          <button className="btn ghost sm" onClick={() => setConfirmDelete(c.record.month)}>
                            삭제
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
