import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// DATA_DIR은 모듈을 읽을 때 정해지므로 임시 폴더를 환경변수로 지정한 뒤 불러온다. (실제 data/는 건드리지 않는다)
const dir = mkdtempSync(path.join(tmpdir(), "fd-store-"));
let store: typeof import("../src/store");
const file = path.join(dir, "finance-dashboard.json");

beforeAll(async () => {
  process.env.FD_DATA_DIR = dir;
  store = await import("../src/store");
});

afterAll(() => {
  delete process.env.FD_DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

// 예전 대시보드 형식의 일부
const legacy = {
  rows: [
    { id: "r1", account: "ISA", item: "S&P500", category: "risk", amount: 3000, housingEligible: true },
    { id: "r2", account: "ISA", item: "채권", category: "safe", amount: 1000, housingEligible: true },
    { id: "r3", account: "IRP", item: "펀드", category: "safe", amount: 800, housingEligible: false },
    { id: "r4", account: "통장", item: "전세 보증금", category: "cash", amount: 5000, housingEligible: true },
  ],
  history: [
    { id: "h1", date: "2026-08-25", totalValue: 9000, totalAssets: 14000, housingLiquid: 9000, accounts: [{ account: "ISA", amount: 3900 }] },
    { id: "h2", date: "2026-09-02", totalValue: 9100, totalAssets: 14100, housingLiquid: 9100 },
    { id: "h3", date: "2026-09-28", totalValue: 9500, totalAssets: 14500, housingLiquid: 9300 },
  ],
  strategy: { housePurchaseDate: "2030-03-01" },
  loan: { price: 50000, ratePct: 3.9 },
  budget: { monthlyNetIncome: 400, annualRaisePct: 2.5, expenseCategories: [{ id: "b", name: "생활비", amount: 150 }], pensionAnnualContribution: 600 },
  home: {
    includeDeposit: false,
    currentIncome: 5200,
    policy: { bogeumjari: { maxHousePrice: 60000, maxIncome: 7000, maxLoanFirstTime: 42000, ltv: 0.8 }, didimdolSingle: { maxHousePrice: 30000, maxLoanFirstTime: 20000 }, updatedAt: "2026-09-25" },
  },
  simulation: { years: 10 },
};

describe("migrate", () => {
  it("새 형식에서 빠진 필드는 기본값으로 채우고 값은 유지한다", () => {
    const d = store.migrate({ plan: { income: 5000, products: [{ id: "bank", ratePct: 5 }] } });
    expect(d.plan.income).toBe(5000);
    expect(d.plan.closingCostPct).toBe(3.5);
    expect(d.plan.products).toHaveLength(1);
    expect(d.plan.products[0].ratePct).toBe(5);
    expect(d.plan.products[0].ltvPct).toBe(70);
    expect(d.lines.length).toBeGreaterThan(0);
    expect(d.records).toEqual([]);
  });

  it("예전 대시보드 파일은 쓸 만한 것만 새 형식으로 옮긴다", () => {
    const d = store.migrate(structuredClone(legacy));
    expect(d).not.toHaveProperty("rows");
    expect(d).not.toHaveProperty("simulation");
    // 계좌별로 묶고, 집 자금이 아닌 행(연금)·보증금(includeDeposit=false)은 집 자금에서 뺀다
    expect(d.lines.map((l) => [l.name, l.amount, l.forHome])).toEqual([
      ["ISA", 4000, true],
      ["IRP", 800, false],
      ["통장", 5000, false],
    ]);
    // 같은 달 기록은 마지막 것만
    expect(d.records.map((r) => [r.month, r.total, r.home])).toEqual([
      ["2026-08", 14000, 9000],
      ["2026-09", 14500, 9300],
    ]);
    expect(d.records[0].lines).toEqual([{ name: "ISA", amount: 3900, forHome: true }]);
    expect(d.plan.targetMonth).toBe("2030-03");
    expect(d.plan.income).toBe(5200);
    expect(d.plan.raisePct).toBe(2.5);
    expect(d.plan.monthlySaving).toBe(200); // 400 − 150 − 600/12
    expect(d.plan.productsCheckedAt).toBe("2026-09-25");
    const bog = d.plan.products.find((p) => p.id === "bogeumjari")!;
    expect([bog.maxLoan, bog.ltvPct]).toEqual([42000, 80]);
    expect(d.plan.products.find((p) => p.id === "didimdol")!.maxLoan).toBe(20000);
    expect(d.plan.products.find((p) => p.id === "bank")!.ratePct).toBe(3.9);
  });

  it("같은 계좌에 집 자금과 아닌 돈이 섞여 있으면 이름으로 구분한다", () => {
    const d = store.migrate({
      rows: [
        { account: "증권", amount: 10, housingEligible: true },
        { account: "증권", amount: 5, housingEligible: false },
      ],
    });
    expect(d.lines.map((l) => l.name)).toEqual(["증권", "증권 (집 자금 아님)"]);
  });
});

it("예전 버전 서버가 새 파일에 예전 섹션을 덧붙여 저장해도 새 섹션을 그대로 쓴다", () => {
  const mixed = { ...structuredClone(legacy), lines: [{ id: "x", name: "새 줄", amount: 1, forHome: true }], records: [], plan: { income: 1 } };
  const d = store.migrate(mixed);
  expect(d.lines.map((l) => l.name)).toEqual(["새 줄"]);
  expect(d.plan.income).toBe(1);
  expect(d).not.toHaveProperty("rows");
});

describe("store", () => {
  it("데이터 파일이 없으면 기본값으로 만든다", async () => {
    expect(existsSync(file)).toBe(false);
    const data = await store.readData();
    expect(existsSync(file)).toBe(true);
    expect(data.plan.products.length).toBeGreaterThan(0);
  });

  it("저장하면 다시 읽을 때 같은 값이 나온다", async () => {
    const data = await store.readData();
    data.lines = [{ id: "a", name: "통장", amount: 1, forHome: true }];
    await store.writeData(data);
    expect((await store.readData()).lines).toEqual(data.lines);
  });

  it("예전 형식 파일을 읽으면 원본을 legacy 파일로 한 번만 남긴다", async () => {
    writeFileSync(file, JSON.stringify(legacy));
    const data = await store.readData();
    expect(data.plan.income).toBe(5200);
    expect(JSON.parse(readFileSync(store.LEGACY_FILE, "utf-8")).rows).toHaveLength(4);
    // 다시 예전 형식 파일이 들어와도 처음 보관한 원본은 덮어쓰지 않는다
    writeFileSync(file, JSON.stringify({ ...legacy, rows: [] }));
    await store.readData();
    expect(JSON.parse(readFileSync(store.LEGACY_FILE, "utf-8")).rows).toHaveLength(4);
    await store.writeData(data);
    expect(JSON.parse(readFileSync(file, "utf-8"))).not.toHaveProperty("rows");
  });

  it("동시에 여러 번 저장해도 파일이 깨지지 않고 마지막 값이 남는다", async () => {
    const data = await store.readData();
    await Promise.all(Array.from({ length: 20 }, (_, i) => store.writeData({ ...data, plan: { ...data.plan, income: i + 1 } })));
    expect(() => JSON.parse(readFileSync(file, "utf-8"))).not.toThrow();
    expect((await store.readData()).plan.income).toBe(20);
    expect(existsSync(`${file}.tmp`)).toBe(false);
  });
});

describe("backups", () => {
  it("보관 개수를 넘으면 오래된 백업부터 지운다", async () => {
    for (let i = 0; i < 35; i++) await store.backupNow();
    const list = await store.listBackups();
    expect(list.length).toBeLessThanOrEqual(30);
    const names = list.map((b) => b.name);
    expect([...names].sort().reverse()).toEqual(names); // 최신순
  });
});
