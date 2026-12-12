export function fmt(n: number | undefined | null): string {
  return Math.round(n || 0).toLocaleString("ko-KR");
}

// 만원 단위 금액을 원 단위 콤마 문자열로 변환 (예: 3.7 -> "37,000")
export function fmtWon(manwon: number | undefined | null): string {
  return Math.round((manwon || 0) * 10000).toLocaleString("ko-KR");
}

// 원 단위 콤마 문자열/숫자 문자열을 만원 단위 숫자로 변환 (예: "37,000" -> 3.7)
export function parseWonToManwon(text: string): number {
  const digits = text.replace(/[^0-9-]/g, "");
  if (!digits || digits === "-") return 0;
  return parseInt(digits, 10) / 10000;
}

// 만원 단위 금액을 "억" 단위로 줄여 쓴다 (예: 23808.6 -> "2.4억")
export function fmtEok(manwon: number | undefined | null): string {
  return `${Math.round(((manwon || 0) / 10000) * 10) / 10}억`;
}

// 만원 단위 금액을 읽기 쉬운 말로 (예: 41500 -> "4억 1,500만", 950 -> "950만", -30 -> "-30만")
export function fmtMan(manwon: number | undefined | null): string {
  const v = Math.round(manwon || 0);
  const sign = v < 0 ? "-" : "";
  const a = Math.abs(v);
  const eok = Math.floor(a / 10000);
  const man = a % 10000;
  if (eok === 0) return `${sign}${man.toLocaleString("ko-KR")}만`;
  return `${sign}${eok}억${man ? ` ${man.toLocaleString("ko-KR")}만` : ""}`;
}

// 증감 표시용: 양수에 + 를 붙인다
export function fmtDelta(manwon: number): string {
  return `${manwon > 0 ? "+" : ""}${fmtMan(manwon)}`;
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// "2030-03" -> "2030년 3월"
export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  return y && m ? `${y}년 ${Number(m)}월` : ym;
}
