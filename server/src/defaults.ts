import type { DashboardData, LoanProduct } from "./types.js";

// 대출 상품 기본값. 정책 숫자는 자주 바뀌니 화면(설정)에서 확인하고 고치게 한다.
export function defaultProducts(): LoanProduct[] {
  return [
    {
      id: "didimdol",
      name: "디딤돌 (단독세대주)",
      enabled: true,
      maxIncome: 6000,
      maxPrice: 30000,
      maxLoan: 15000,
      ltvPct: 70,
      ratePct: 3.5,
      termYears: 30,
      ratioPct: 60,
      stressPct: 0,
      note: "전용 60㎡ 이하. 생애최초면 소득·한도 기준이 더 넉넉해.",
    },
    {
      id: "bogeumjari",
      name: "보금자리론",
      enabled: true,
      maxIncome: 7000,
      maxPrice: 60000,
      maxLoan: 36000,
      ltvPct: 70,
      ratePct: 4.2,
      termYears: 40,
      ratioPct: 60,
      stressPct: 0,
      note: "생애최초면 한도 4.2억.",
    },
    {
      id: "bank",
      name: "은행 주담대",
      enabled: true,
      maxIncome: 0,
      maxPrice: 0,
      maxLoan: 60000,
      ltvPct: 70,
      ratePct: 4.2,
      termYears: 30,
      ratioPct: 40,
      stressPct: 1.5,
      note: "수도권 기준. 한도는 스트레스 금리를 더해서 계산해.",
    },
  ];
}

function monthAfter(years: number, now = new Date()): string {
  return `${now.getFullYear() + years}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function defaultData(): DashboardData {
  return {
    lines: [
      { id: "l-cash", name: "통장·예적금", amount: 0, forHome: true },
      { id: "l-invest", name: "투자", amount: 0, forHome: true },
      { id: "l-sub", name: "청약", amount: 0, forHome: true },
      { id: "l-pension", name: "연금", amount: 0, forHome: false },
    ],
    records: [],
    plan: {
      targetMonth: monthAfter(5),
      monthlySaving: 0,
      income: 0,
      raisePct: 3,
      closingCostPct: 3.5,
      otherDebtAnnual: 0,
      products: defaultProducts(),
      productsCheckedAt: "",
    },
  };
}
