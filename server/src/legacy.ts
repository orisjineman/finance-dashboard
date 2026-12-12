import type { AssetLine, DashboardData, LoanProduct, MonthRecord } from "./types.js";
import { defaultData } from "./defaults.js";

// 예전 대시보드(계좌별 스냅샷·리밸런싱·연말정산 등 9개 섹션) 파일인지. 예전 형식에는 항상 rows가 있다.
// 다른 기기의 예전 버전 서버가 새 파일을 저장하면 rows와 새 섹션(plan)이 같이 생기는데, 이때는 새 섹션을 믿는다.
export function isLegacy(parsed: unknown): boolean {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;
  return Array.isArray(o.rows) && !(typeof o.plan === "object" && o.plan !== null);
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const num = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);

// 예전 형식에서 쓸 만한 것만 새 형식으로 옮긴다. 원본 파일은 store가 따로 통째로 보관한다.
export function migrateLegacy(old: Obj): DashboardData {
  const d = defaultData();
  const home = obj(old.home);
  const budget = obj(old.budget);
  const strategy = obj(old.strategy);
  const loan = obj(old.loan);
  const policy = obj(home.policy);
  const includeDeposit = home.includeDeposit !== false;

  // 계좌별 행 → 계좌 하나당 한 줄. 같은 계좌 안에 집 자금이 아닌 행(연금 등)이 섞여 있으면 따로 뺀다.
  const groups = new Map<string, AssetLine>();
  const rows = Array.isArray(old.rows) ? old.rows.map(obj) : [];
  for (const r of rows) {
    const account = str(r.account).trim() || str(r.item).trim() || "기타";
    const isDeposit = str(r.item).includes("보증금");
    const forHome = r.housingEligible !== false && (!isDeposit || includeDeposit);
    const key = `${account}\u0000${forHome}`;
    const line = groups.get(key) ?? { id: `l-${groups.size + 1}`, name: account, amount: 0, forHome };
    line.amount += num(r.amount);
    groups.set(key, line);
  }
  const lines = [...groups.values()];
  const names = lines.map((l) => l.name);
  for (const l of lines) if (!l.forHome && names.filter((n) => n === l.name).length > 1) l.name = `${l.name} (집 자금 아님)`;
  const forHomeByName = new Map(lines.map((l) => [l.name, l.forHome]));

  // 히스토리 → 달마다 하나 (같은 달에 여러 번이면 마지막 기록)
  const byMonth = new Map<string, MonthRecord & { date: string }>();
  const history = Array.isArray(old.history) ? old.history.map(obj) : [];
  for (const h of history) {
    const date = str(h.date);
    if (!/^\d{4}-\d{2}/.test(date)) continue;
    const month = date.slice(0, 7);
    const prev = byMonth.get(month);
    if (prev && prev.date > date) continue;
    const accounts = Array.isArray(h.accounts) ? h.accounts.map(obj) : [];
    byMonth.set(month, {
      date,
      month,
      total: num(h.totalAssets, num(h.totalValue)),
      home: num(h.housingLiquid),
      lines: accounts.map((a) => ({ name: str(a.account), amount: num(a.amount), forHome: forHomeByName.get(str(a.account)) ?? false })),
    });
  }
  const records = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)).map(({ date: _date, ...r }) => r);

  // 매달 집 자금으로 모으는 돈 ≈ 실수령 − 지출 예산 − 연금 납입(월)
  const expenses = (Array.isArray(budget.expenseCategories) ? budget.expenseCategories.map(obj) : []).reduce((s, c) => s + num(c.amount), 0);
  const saving = num(budget.monthlyNetIncome) - expenses - num(budget.pensionAnnualContribution) / 12;

  // 예전 정책 숫자는 옮겨 오고, 은행 금리는 예전 대출 금리로
  const bog = obj(policy.bogeumjari);
  const did = obj(policy.didimdolSingle);
  const products: LoanProduct[] = d.plan.products.map((p) => {
    if (p.id === "bogeumjari")
      return { ...p, maxIncome: num(bog.maxIncome, p.maxIncome), maxPrice: num(bog.maxHousePrice, p.maxPrice), maxLoan: num(bog.maxLoanFirstTime, p.maxLoan), ltvPct: bog.ltv !== undefined ? num(bog.ltv) * 100 : p.ltvPct };
    if (p.id === "didimdol") return { ...p, maxPrice: num(did.maxHousePrice, p.maxPrice), maxLoan: num(did.maxLoanFirstTime, p.maxLoan) };
    return { ...p, ratePct: num(loan.ratePct, p.ratePct) };
  });

  const purchase = str(strategy.housePurchaseDate);
  return {
    lines: lines.length > 0 ? lines : d.lines,
    records,
    plan: {
      ...d.plan,
      targetMonth: /^\d{4}-\d{2}/.test(purchase) ? purchase.slice(0, 7) : d.plan.targetMonth,
      monthlySaving: Math.max(0, Math.round(saving)),
      income: num(home.currentIncome),
      raisePct: num(budget.annualRaisePct, d.plan.raisePct),
      products,
      productsCheckedAt: str(policy.updatedAt),
    },
  };
}
