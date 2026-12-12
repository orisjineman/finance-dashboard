// 금액은 모두 만원 단위.

// 자산 기록의 한 줄 (예: "통장", "투자", "연금"). 계좌를 하나하나 적지 않고 몇 줄로 묶어 적는다.
export interface AssetLine {
  id: string;
  name: string;
  amount: number; // 지금 잔액
  forHome: boolean; // 집 살 때 쓸 수 있는 돈인지 (연금처럼 못 빼는 돈은 false)
}

// 한 달에 한 번 남기는 기록. 그때의 줄들을 통째로 복사해 둔다.
export interface MonthRecord {
  month: string; // YYYY-MM
  total: number; // 전체 자산
  home: number; // 그중 집 자금
  lines: { name: string; amount: number; forHome: boolean }[];
}

// 대출 상품 하나의 조건. 정책이 자주 바뀌어서 화면에서 고칠 수 있게 둔다. 0은 '제한 없음'.
export interface LoanProduct {
  id: string;
  name: string;
  enabled: boolean;
  maxIncome: number; // 연소득 상한 (만원)
  maxPrice: number; // 집값 상한 (만원)
  maxLoan: number; // 대출 한도 (만원)
  ltvPct: number; // 집값 대비 대출 비율 상한 (%)
  ratePct: number; // 금리 (%)
  termYears: number; // 만기 (년)
  ratioPct: number; // 연소득 대비 연 상환액 상한 (%, 은행은 DSR, 정책대출은 DTI)
  stressPct: number; // 한도 계산 때만 금리에 더하는 값 (%p, 스트레스 DSR)
  note: string;
}

export interface HomePlan {
  targetMonth: string; // YYYY-MM, 언제 살지
  monthlySaving: number; // 매달 집 자금으로 모으는 돈
  income: number; // 연봉 (대출 심사 기준, 원천징수영수증 총급여)
  raisePct: number; // 연봉 상승률 (%/년)
  closingCostPct: number; // 취득세·중개·이사 등 부대비용 (집값 대비 %)
  otherDebtAnnual: number; // 다른 대출의 연 상환액 (DSR에 같이 잡힘)
  products: LoanProduct[];
  productsCheckedAt: string; // 대출 조건 숫자를 마지막으로 확인한 날 (YYYY-MM-DD)
}

export interface DashboardData {
  lines: AssetLine[];
  records: MonthRecord[];
  plan: HomePlan;
}
