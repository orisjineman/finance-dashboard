import type { HomePlan, LoanProduct } from "./types";
import { fmtMan } from "./utils";

// 원리금균등 월 상환액 (만원)
export function monthlyPayment(principal: number, ratePct: number, years: number): number {
  if (principal <= 0 || years <= 0) return 0;
  const n = years * 12;
  const r = ratePct / 1200;
  if (r === 0) return principal / n;
  return (principal * r) / (1 - (1 + r) ** -n);
}

// 월 상환액이 monthly 이하가 되는 최대 원금 (만원)
export function maxPrincipal(monthly: number, ratePct: number, years: number): number {
  if (monthly <= 0 || years <= 0) return 0;
  const n = years * 12;
  const r = ratePct / 1200;
  if (r === 0) return monthly * n;
  return (monthly * (1 - (1 + r) ** -n)) / r;
}

// 두 달("YYYY-MM") 사이 개월 수. to가 더 이르면 0.
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  if (!fy || !fm || !ty || !tm) return 0;
  return Math.max(0, (ty - fy) * 12 + (tm - fm));
}

export function addMonths(ym: string, months: number): string {
  const [y, m] = ym.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

// 대출 한도를 막는 조건
export type Limit = "ltv" | "ratio" | "cap" | "price" | "none";

export const LIMIT_LABEL: Record<Limit, string> = {
  ltv: "집값 대비 대출 비율(LTV)",
  ratio: "연봉 대비 상환액(DSR)",
  cap: "상품 대출 한도",
  price: "상품 집값 상한",
  none: "-",
};

export interface ProductResult {
  product: LoanProduct;
  eligible: boolean;
  why?: string; // 자격이 안 되는 이유
  price: number; // 살 수 있는 최대 집값
  loan: number;
  monthly: number; // 월 상환 (실제 금리)
  limit: Limit;
}

// 내 돈(equity)과 매수 때 연봉으로 이 상품을 쓸 때 최대 집값.
// 집값 P에 필요한 대출 = P × (1 + 부대비용%) − 내 돈. 이 대출이 LTV·상환 능력·상품 한도를 모두 넘지 않는 가장 큰 P를 찾는다.
export function maxPriceFor(product: LoanProduct, equity: number, income: number, closingCostPct: number, otherDebtAnnual = 0): ProductResult {
  const c = Math.max(0, closingCostPct) / 100;
  const base = { product, price: 0, loan: 0, monthly: 0, limit: "none" as Limit };
  if (product.maxIncome > 0 && income > product.maxIncome) return { ...base, eligible: false, why: `연소득 ${fmtMan(product.maxIncome)} 초과` };

  const payCap = Math.max(0, (income * product.ratioPct) / 100 - otherDebtAnnual) / 12;
  const ratioLoan = maxPrincipal(payCap, product.ratePct + product.stressPct, product.termYears);
  const capLoan = product.maxLoan > 0 ? Math.min(product.maxLoan, ratioLoan) : ratioLoan;
  const ltv = Math.min(1, Math.max(0, product.ltvPct / 100));

  const candidates: [number, Limit][] = [
    [(equity + capLoan) / (1 + c), product.maxLoan > 0 && product.maxLoan < ratioLoan ? "cap" : "ratio"],
  ];
  if (1 + c - ltv > 0) candidates.push([equity / (1 + c - ltv), "ltv"]);
  if (product.maxPrice > 0) candidates.push([product.maxPrice, "price"]);
  const [price, limit] = candidates.reduce((a, b) => (b[0] < a[0] ? b : a));
  const p = Math.max(0, price);
  const loan = Math.max(0, p * (1 + c) - equity);
  return { product, eligible: true, price: p, loan, monthly: monthlyPayment(loan, product.ratePct, product.termYears), limit };
}

export interface PlanAt {
  month: string; // 매수 시점
  months: number; // 지금부터 몇 달 뒤
  equity: number; // 그때 내 돈
  income: number; // 그때 연봉
  results: ProductResult[]; // 상품별 (켜 둔 것만)
  best: ProductResult | null; // 가장 비싼 집을 살 수 있는 상품
}

// 지금 집 자금에 매달 모으는 돈을 더해 매수 시점의 내 돈과 연봉을 구하고, 상품별 최대 집값을 계산한다.
export function planAt(plan: HomePlan, homeFund: number, now: string, month: string): PlanAt {
  const months = monthsBetween(now, month);
  const equity = homeFund + plan.monthlySaving * months;
  const income = plan.income * (1 + plan.raisePct / 100) ** (months / 12);
  const results = plan.products.filter((p) => p.enabled).map((p) => maxPriceFor(p, equity, income, plan.closingCostPct, plan.otherDebtAnnual));
  const best = results.filter((r) => r.eligible).reduce<ProductResult | null>((a, b) => (!a || b.price > a.price ? b : a), null);
  return { month, months, equity, income, results, best };
}

// 대출 조건 숫자를 확인한 지 1년이 넘었는지
export function productsStale(checkedAt: string, now = new Date()): boolean {
  if (!checkedAt) return true;
  const d = new Date(checkedAt);
  if (Number.isNaN(d.getTime())) return true;
  return now.getTime() - d.getTime() > 365 * 86400000;
}

