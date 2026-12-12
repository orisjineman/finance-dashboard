import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { backupNow, listBackups, readData, replaceAll, restoreBackup, updateData } from "./store.js";
import { isLegacy } from "./legacy.js";
import type { DashboardData } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 화면에서 섹션 단위로 저장하는 항목과, 각 항목이 배열이어야 하는지(객체여야 하는지)
const SECTIONS = {
  lines: "array",
  records: "array",
  plan: "object",
} as const satisfies Record<keyof DashboardData, "array" | "object">;
type Section = keyof typeof SECTIONS;

// 이 PC의 브라우저에서 온 요청만 받는다. Host 검사는 DNS 리바인딩(외부 도메인을 127.0.0.1로 돌려 접근)을,
// Origin 검사는 다른 사이트가 폼 전송 등으로 몰래 보내는 요청을 막는다. (Origin이 없으면 curl 같은 같은 PC의 도구)
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

function isLocalOrigin(origin: string): boolean {
  try {
    return LOCAL_HOST.test(new URL(origin).host);
  } catch {
    return false; // "null" 등 해석할 수 없는 Origin
  }
}

function validShape(kind: "array" | "object", body: unknown): boolean {
  return kind === "array" ? Array.isArray(body) : typeof body === "object" && body !== null && !Array.isArray(body);
}

export function createApp() {
  const app = express();
  app.use((req, res, next) => {
    const origin = req.header("origin");
    if (!LOCAL_HOST.test(req.header("host") ?? "") || (origin && !isLocalOrigin(origin))) {
      res.status(403).json({ error: "이 PC에서 연 화면에서만 쓸 수 있어." });
      return;
    }
    next();
  });
  app.use(express.json({ limit: "5mb" }));

  // 섹션별 버전. 다른 탭·화면이 먼저 저장했는데 오래된 화면이 덮어쓰려 하면 409로 막는다.
  // 서버를 다시 켜면 버전이 바뀌므로 그 전에 열어 둔 화면도 한 번은 새로고침을 요구한다.
  const boot = Date.now().toString(36);
  const counters = new Map<Section, number>();
  const tokenOf = (s: Section) => `${boot}.${counters.get(s) ?? 0}`;
  const allTokens = () => Object.fromEntries((Object.keys(SECTIONS) as Section[]).map((s) => [s, tokenOf(s)]));

  const bumpAll = () => (Object.keys(SECTIONS) as Section[]).forEach((s) => counters.set(s, (counters.get(s) ?? 0) + 1));

  app.get("/api/data", async (_req, res) => {
    try {
      res.json({ ...(await readData()), _versions: allTokens() });
    } catch {
      res.status(500).json({ error: "데이터를 읽지 못했어." });
    }
  });

  for (const section of Object.keys(SECTIONS) as Section[]) {
    app.put(`/api/${section}`, async (req, res) => {
      if (!validShape(SECTIONS[section], req.body)) {
        res.status(400).json({ error: `${section} 형식이 올바르지 않아.` });
        return;
      }
      const ifMatch = req.header("if-match");
      if (ifMatch && ifMatch !== tokenOf(section)) {
        res.status(409).json({ error: "다른 화면에서 먼저 바뀌었어. 새로고침한 뒤 다시 시도해줘.", version: tokenOf(section) });
        return;
      }
      try {
        await updateData((data) => {
          (data as unknown as Record<string, unknown>)[section] = req.body;
        });
      } catch {
        res.status(500).json({ error: "저장하지 못했어." });
        return;
      }
      counters.set(section, (counters.get(section) ?? 0) + 1);
      res.setHeader("X-Version", tokenOf(section));
      res.json(req.body);
    });
  }

  // 백업·복원·내보내기·가져오기
  app.get("/api/backups", async (_req, res) => {
    res.json({ backups: await listBackups() });
  });

  app.post("/api/backups", async (_req, res) => {
    const name = await backupNow();
    res.json({ name });
  });

  app.post("/api/backups/restore", async (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name : "";
    const data = await restoreBackup(name);
    if (!data) {
      res.status(404).json({ error: "그 백업을 찾을 수 없어." });
      return;
    }
    bumpAll();
    res.json({ ok: true });
  });

  const dateTag = () => new Date().toISOString().slice(0, 10).replace(/-/g, "");

  app.get("/api/export", async (_req, res) => {
    res.setHeader("Content-Disposition", `attachment; filename="finance-dashboard-${dateTag()}.json"`);
    res.json(await readData());
  });

  app.post("/api/import", async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const known = Object.keys(SECTIONS) as Section[];
    const present = known.filter((k) => body && k in body);
    // 예전 대시보드에서 내보낸 파일도 받는다 (migrate가 새 형식으로 옮긴다)
    const ok = isLegacy(body) || (present.length > 0 && present.every((k) => validShape(SECTIONS[k], body[k])));
    if (!ok) {
      res.status(400).json({ error: "가져올 수 없는 파일이야. 이 앱에서 내보낸 JSON 파일인지 확인해줘." });
      return;
    }
    await replaceAll(body);
    bumpAll();
    res.json({ ok: true });
  });

  // Serve the built client in production.
  const clientDist = path.resolve(__dirname, "../../client/dist");
  app.use(express.static(clientDist));
  app.get("/{*splat}", (_req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });

  return app;
}
