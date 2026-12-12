import { describe, expect, it } from "vitest";
import { addMonths, maxPriceFor, maxPrincipal, monthlyPayment, monthsBetween, planAt, productsStale } from "./loan";
import type { HomePlan, LoanProduct } from "./types";

const bank: LoanProduct = { id: "bank", name: "은행", enabled: true, maxIncome: 0, maxPrice: 0, maxLoan: 0, ltvPct: 70, ratePct: 4, termYears: 30, ratioPct: 40, stressPct: 0, note: "" };

describe("상환 계산", () => {
  it("월 상환과 최대 원금은 서로 역함수", () => {
    const m = monthlyPayment(30000, 4, 30);
    expect(m).toBeCloseTo(143.22, 1);
    expect(maxPrincipal(m, 4, 30)).toBeCloseTo(30000, 6);
    expect(monthlyPayment(12000, 0, 10)).toBe(100);
    expect(monthlyPayment(0, 4, 30)).toBe(0);
  });

  it("개월 수와 달 더하기", () => {
    expect(monthsBetween("2026-12", "2031-12")).toBe(60);
    expect(monthsBetween("2026-12", "2026-01")).toBe(0);
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-12", 60)).toBe("2031-12");
  });
});

describe("maxPriceFor", () => {
  it("내 돈이 적으면 LTV가 막는다", () => {
    // 부대비용 0, LTV 70% → 집값 = 내 돈 / 0.3
    const r = maxPriceFor({ ...bank, ratioPct: 100 }, 6000, 5200, 0);
    expect(r.limit).toBe("ltv");
    expect(r.price).toBeCloseTo(20000, 6);
    expect(r.loan).toBeCloseTo(14000, 6);
  });

  it("내 돈이 많으면 상환 능력(DSR)이 막고, 그때 대출은 DSR 한도와 같다", () => {
    const r = maxPriceFor(bank, 50000, 5200, 0);
    expect(r.limit).toBe("ratio");
    expect(r.loan).toBeCloseTo(maxPrincipal((5200 * 0.4) / 12, 4, 30), 6);
    expect(r.monthly * 12).toBeCloseTo(5200 * 0.4, 6);
  });

  it("스트레스 금리는 한도만 줄이고 월 상환은 실제 금리로 계산한다", () => {
    const plain = maxPriceFor(bank, 50000, 5200, 0);
    const stressed = maxPriceFor({ ...bank, stressPct: 1.5 }, 50000, 5200, 0);
    expect(stressed.loan).toBeLessThan(plain.loan);
    expect(stressed.monthly).toBeCloseTo(monthlyPayment(stressed.loan, 4, 30), 6);
  });

  it("상품 한도·집값 상한·소득 기준", () => {
    expect(maxPriceFor({ ...bank, maxLoan: 10000 }, 50000, 5200, 0).limit).toBe("cap");
    const capped = maxPriceFor({ ...bank, maxPrice: 30000 }, 50000, 5200, 0);
    expect([capped.limit, capped.price]).toEqual(["price", 30000]);
    const no = maxPriceFor({ ...bank, maxIncome: 5000 }, 50000, 5200, 0);
    expect(no.eligible).toBe(false);
    expect(no.why).toContain("5,000만");
  });

  it("부대비용만큼 집값이 줄고, 다른 대출 상환액만큼 한도가 준다", () => {
    const r = maxPriceFor({ ...bank, ratioPct: 100 }, 6000, 5200, 3.5);
    expect(r.price).toBeCloseTo(6000 / (1.035 - 0.7), 6);
    expect(r.price * 1.035 - r.loan).toBeCloseTo(6000, 6);
    expect(maxPriceFor(bank, 50000, 5200, 0, 600).loan).toBeLessThan(maxPriceFor(bank, 50000, 5200, 0).loan);
  });
});

describe("planAt", () => {
  const plan: HomePlan = {
    targetMonth: "2031-12",
    monthlySaving: 200,
    income: 5200,
    raisePct: 3,
    closingCostPct: 3.5,
    otherDebtAnnual: 0,
    products: [bank, { ...bank, id: "policy", maxIncome: 6000, maxLoan: 15000 }, { ...bank, id: "off", enabled: false }],
    productsCheckedAt: "",
  };

  it("매수 시점의 내 돈과 연봉을 구하고, 가장 비싼 집을 살 수 있는 상품을 고른다", () => {
    const r = planAt(plan, 10000, "2026-12", "2031-12");
    expect(r.months).toBe(60);
    expect(r.equity).toBe(22000);
    expect(r.income).toBeCloseTo(5200 * 1.03 ** 5, 6);
    expect(r.results.map((x) => x.product.id)).toEqual(["bank", "policy"]); // 꺼 둔 상품은 뺀다
    // 5년 뒤 연봉이 6,000을 넘어 정책 상품은 자격이 없어진다
    expect(r.results[1].eligible).toBe(false);
    expect(r.best?.product.id).toBe("bank");
  });

  it("지금 사면 지금 돈과 지금 연봉", () => {
    const r = planAt(plan, 10000, "2026-12", "2026-12");
    expect([r.months, r.equity, r.income]).toEqual([0, 10000, 5200]);
    expect(r.results[1].eligible).toBe(true);
  });
});

it("대출 조건 숫자를 확인한 지 1년 넘으면 알린다", () => {
  const now = new Date("2026-12-12");
  expect(productsStale("", now)).toBe(true);
  expect(productsStale("2025-11-01", now)).toBe(true);
  expect(productsStale("2026-09-25", now)).toBe(false);
});
