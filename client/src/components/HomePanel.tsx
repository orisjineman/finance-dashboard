import type { AssetLine, HomePlan, MonthRecord } from "../types";
import { LIMIT_LABEL, addMonths, planAt, productsStale, type ProductResult } from "../loan";
import { avgMonthlyHomeGain, sumLines } from "../records";
import { fmt, fmtEok, fmtMan, monthKey, monthLabel } from "../utils";
import MoneyInput from "./MoneyInput";
import SectionTitle from "./SectionTitle";
import { useToday } from "../useToday";

interface Props {
  plan: HomePlan;
  onChange: (plan: HomePlan) => void;
  lines: AssetLine[];
  records: MonthRecord[];
  onGoAssets: () => void;
  onGoSettings: () => void;
}

function duration(months: number): string {
  if (months <= 0) return "지금";
  const y = Math.floor(months / 12);
  const m = months % 12;
  return `${y ? `${y}년` : ""}${y && m ? " " : ""}${m ? `${m}개월` : ""} 뒤`;
}

// 최대 집값이 어디서 막히는지, 그러면 뭘 바꿔야 하는지 한 문장으로
function limitHint(r: ProductResult, closingCostPct: number): string {
  const c = closingCostPct / 100;
  switch (r.limit) {
    case "ltv": {
      const per1000 = 1000 / (1 + c - r.product.ltvPct / 100);
      return `내 돈이 모자라서 막혀 (대출은 집값의 ${r.product.ltvPct}%까지). 1,000만 더 모으면 집값이 약 ${fmtMan(per1000)} 올라가.`;
    }
    case "ratio":
      return "연봉에 비해 갚을 돈이 커서 막혀. 여기서는 내 돈을 더 모은 만큼만 집값이 올라가.";
    case "cap":
      return `이 상품의 대출 한도(${fmtMan(r.product.maxLoan)})에서 막혀. 내 돈을 더 모은 만큼만 집값이 올라가.`;
    case "price":
      return `이 상품은 집값 ${fmtMan(r.product.maxPrice)}까지만 돼. 더 비싼 집은 다른 대출을 봐야 해.`;
    default:
      return "";
  }
}

export default function HomePanel({ plan, onChange, lines, records, onGoAssets, onGoSettings }: Props) {
  const now = monthKey(useToday());
  const homeFund = sumLines(lines).home;
  const target = planAt(plan, homeFund, now, plan.targetMonth < now ? now : plan.targetMonth);
  const best = target.best;
  const avgGain = avgMonthlyHomeGain(records);
  const set = <K extends keyof HomePlan>(key: K, value: HomePlan[K]) => onChange({ ...plan, [key]: value });

  // 지금부터 1년 간격으로, 목표 시점보다 2년 뒤까지 (최소 6년)
  const lastYear = Math.max(6, Math.ceil(target.months / 12) + 2);
  const timeline = Array.from({ length: lastYear + 1 }, (_, y) => planAt(plan, homeFund, now, addMonths(now, y * 12)));
  if (!timeline.some((t) => t.month === target.month)) timeline.push(target);
  timeline.sort((a, b) => a.months - b.months);

  const stale = productsStale(plan.productsCheckedAt);

  return (
    <section className="panel">
      <div className="hero card">
        <div className="hero-label">
          {monthLabel(target.month)}에 산다면 · {duration(target.months)}
        </div>
        {best ? (
          <>
            <div className="hero-value">최대 약 {fmtEok(best.price)}</div>
            <div className="hero-sub">
              {best.product.name} · 대출 {fmtMan(best.loan)} · 월 상환 {fmt(best.monthly)}만원 ({best.product.termYears}년)
            </div>
            <p className="hero-hint">{limitHint(best, plan.closingCostPct)}</p>
          </>
        ) : (
          <div className="hero-value small">쓸 수 있는 대출이 없어</div>
        )}
        {plan.income <= 0 && <p className="hero-hint warn">아래 조건에 연봉을 넣어야 대출 한도가 계산돼.</p>}
        {stale && (
          <p className="hero-hint warn">
            대출 조건 숫자를 확인한 지 오래됐어.{" "}
            <button className="link-btn" onClick={onGoSettings}>
              설정에서 확인하기
            </button>
          </p>
        )}
      </div>

      <SectionTitle>어떻게 나온 숫자야?</SectionTitle>
      <div className="card">
        <div className="result-line">
          <span className="k">
            지금 집 자금{" "}
            <button className="link-btn" onClick={onGoAssets}>
              자산 기록
            </button>
          </span>
          <span className="v">{fmtMan(homeFund)}</span>
        </div>
        <div className="result-line">
          <span className="k">
            + 매달 {fmtMan(plan.monthlySaving)} × {target.months}개월
          </span>
          <span className="v">{fmtMan(plan.monthlySaving * target.months)}</span>
        </div>
        <div className="result-line total">
          <span className="k">매수 때 내 돈</span>
          <span className="v">{fmtMan(target.equity)}</span>
        </div>
        {best && (
          <>
            <div className="result-line">
              <span className="k">+ 대출 ({best.product.name})</span>
              <span className="v">{fmtMan(best.loan)}</span>
            </div>
            <div className="result-line">
              <span className="k">− 부대비용 (집값의 {plan.closingCostPct}%)</span>
              <span className="v">{fmtMan((best.price * plan.closingCostPct) / 100)}</span>
            </div>
            <div className="result-line total">
              <span className="k">= 살 수 있는 집값</span>
              <span className="v">{fmtMan(best.price)}</span>
            </div>
          </>
        )}
        <p className="note">
          그때 연봉은 {fmtMan(target.income)}으로 봤어 (지금 {fmtMan(plan.income)}, 매년 {plan.raisePct}%씩).
          {best && ` 월 상환은 그때 세전 월급의 ${Math.round((best.monthly / (target.income / 12)) * 100)}%야.`}
        </p>
      </div>

      <SectionTitle>대출별로 보면</SectionTitle>
      <div className="card table-scroll">
        <table className="grid">
          <thead>
            <tr>
              <th>대출</th>
              <th className="num">최대 집값</th>
              <th className="num">대출</th>
              <th className="num">월 상환</th>
              <th>막히는 곳</th>
            </tr>
          </thead>
          <tbody>
            {target.results.map((r) => (
              <tr key={r.product.id} className={best && r.product.id === best.product.id ? "hl" : ""}>
                <td>{r.product.name}</td>
                {r.eligible ? (
                  <>
                    <td className="num">{fmtEok(r.price)}</td>
                    <td className="num">{fmtMan(r.loan)}</td>
                    <td className="num">{fmt(r.monthly)}만</td>
                    <td className="soft">{LIMIT_LABEL[r.limit]}</td>
                  </>
                ) : (
                  <td colSpan={4} className="soft">
                    자격 안 됨 · {r.why}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SectionTitle>언제 사느냐에 따라</SectionTitle>
      <div className="card table-scroll">
        <table className="grid">
          <thead>
            <tr>
              <th>시점</th>
              <th className="num">내 돈</th>
              <th className="num">최대 집값</th>
              <th>대출</th>
              <th className="num">월 상환</th>
            </tr>
          </thead>
          <tbody>
            {timeline.map((t) => (
              <tr key={t.month} className={t.month === target.month ? "hl" : ""}>
                <td>
                  {duration(t.months)} <span className="soft">({t.month.replace("-", ".")})</span>
                </td>
                <td className="num">{fmtMan(t.equity)}</td>
                <td className="num">{t.best ? fmtEok(t.best.price) : "-"}</td>
                <td className="soft">{t.best?.product.name ?? "-"}</td>
                <td className="num">{t.best ? `${fmt(t.best.monthly)}만` : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SectionTitle>조건</SectionTitle>
      <div className="card">
        <div className="field-grid">
          <div className="field">
            <label>언제 살지</label>
            <input type="month" value={plan.targetMonth} min={now} onChange={(e) => e.target.value && set("targetMonth", e.target.value)} />
          </div>
          <div className="field">
            <label>매달 집 자금으로 모으는 돈 (원)</label>
            <MoneyInput value={plan.monthlySaving} onChange={(v) => set("monthlySaving", v)} />
            {avgGain !== null && <div className="hint">최근 기록으로는 한 달에 평균 {fmtMan(Math.abs(avgGain))}씩 {avgGain < 0 ? "줄었어" : "늘었어"}.</div>}
          </div>
          <div className="field">
            <label>연봉 (원, 원천징수 총급여)</label>
            <MoneyInput value={plan.income} onChange={(v) => set("income", v)} />
            <div className="hint">대출 심사는 비과세 식대·복지포인트를 뺀 총급여로 봐.</div>
          </div>
          <div className="field">
            <label>연봉 상승률 (%/년)</label>
            <input type="number" step="0.5" value={plan.raisePct} onChange={(e) => set("raisePct", Number(e.target.value) || 0)} />
          </div>
          <div className="field">
            <label>부대비용 (집값 대비 %)</label>
            <input type="number" step="0.5" value={plan.closingCostPct} onChange={(e) => set("closingCostPct", Number(e.target.value) || 0)} />
            <div className="hint">취득세·중개비·법무·이사. 보통 3~4%.</div>
          </div>
          <div className="field">
            <label>다른 대출 연 상환액 (원)</label>
            <MoneyInput value={plan.otherDebtAnnual} onChange={(v) => set("otherDebtAnnual", v)} />
            <div className="hint">학자금·신용대출 등. 대출 한도(DSR)에서 빠져.</div>
          </div>
        </div>
      </div>
    </section>
  );
}
