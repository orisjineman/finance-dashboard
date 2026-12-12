import type { HomePlan, LoanProduct } from "../types";
import { productsStale } from "../loan";
import { newId } from "../utils";
import DataPanel from "./DataPanel";
import MoneyInput from "./MoneyInput";
import SectionTitle from "./SectionTitle";

interface Props {
  plan: HomePlan;
  onChange: (plan: HomePlan) => void;
}

const today = () => new Date().toISOString().slice(0, 10);

// 숫자 칸: [키, 이름, 단위]. 금액(만원)은 MoneyInput, 나머지는 숫자 입력
const MONEY_FIELDS: [keyof LoanProduct, string][] = [
  ["maxIncome", "연소득 상한"],
  ["maxPrice", "집값 상한"],
  ["maxLoan", "대출 한도"],
];
const NUM_FIELDS: [keyof LoanProduct, string, number][] = [
  ["ltvPct", "LTV (%)", 5],
  ["ratePct", "금리 (%)", 0.1],
  ["termYears", "만기 (년)", 5],
  ["ratioPct", "DSR/DTI (%)", 5],
  ["stressPct", "스트레스 금리 (%p)", 0.25],
];

export default function SettingsPanel({ plan, onChange }: Props) {
  const setProducts = (products: LoanProduct[]) => onChange({ ...plan, products });
  const patch = (id: string, p: Partial<LoanProduct>) => setProducts(plan.products.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const stale = productsStale(plan.productsCheckedAt);

  return (
    <section className="panel">
      <SectionTitle>대출 조건</SectionTitle>
      <p className="note top">
        정책은 자주 바뀌어. 주택도시기금·한국주택금융공사·은행에서 지금 기준을 확인하고 고쳐줘. 금액에서 0은 '제한 없음'이야.
      </p>
      <div className={`checked ${stale ? "warn" : ""}`}>
        {plan.productsCheckedAt ? `마지막으로 확인한 날: ${plan.productsCheckedAt}` : "아직 확인한 적 없어."}
        <button className="btn sm" onClick={() => onChange({ ...plan, productsCheckedAt: today() })}>
          오늘 확인했어
        </button>
      </div>

      {plan.products.map((p) => (
        <div className="card product" key={p.id}>
          <div className="product-head">
            <label className="toggle">
              <input type="checkbox" checked={p.enabled} onChange={(e) => patch(p.id, { enabled: e.target.checked })} />
              계산에 넣기
            </label>
            <input className="product-name" value={p.name} onChange={(e) => patch(p.id, { name: e.target.value })} aria-label="상품 이름" />
            <button className="btn ghost sm" onClick={() => setProducts(plan.products.filter((x) => x.id !== p.id))}>
              삭제
            </button>
          </div>
          <div className="field-grid compact">
            {MONEY_FIELDS.map(([k, label]) => (
              <div className="field" key={k}>
                <label>{label} (원)</label>
                <MoneyInput value={p[k] as number} onChange={(v) => patch(p.id, { [k]: v })} />
              </div>
            ))}
            {NUM_FIELDS.map(([k, label, step]) => (
              <div className="field" key={k}>
                <label>{label}</label>
                <input type="number" step={step} value={p[k] as number} onChange={(e) => patch(p.id, { [k]: Number(e.target.value) || 0 })} />
              </div>
            ))}
          </div>
          <div className="field">
            <label>메모</label>
            <input value={p.note} onChange={(e) => patch(p.id, { note: e.target.value })} />
          </div>
        </div>
      ))}
      <div className="actions">
        <button
          className="btn ghost"
          onClick={() =>
            setProducts([
              ...plan.products,
              { id: newId("p"), name: "새 대출", enabled: true, maxIncome: 0, maxPrice: 0, maxLoan: 0, ltvPct: 70, ratePct: 4, termYears: 30, ratioPct: 40, stressPct: 0, note: "" },
            ])
          }
        >
          대출 추가
        </button>
      </div>
      <p className="note">
        DSR/DTI는 연봉 대비 1년에 갚는 돈의 상한이야. 은행 대출은 DSR 40%, 정책대출은 보통 DTI 60%. 스트레스 금리는 한도를 계산할 때만 금리에 더해.
      </p>

      {import.meta.env.MODE !== "artifact" && <DataPanel />}
    </section>
  );
}
