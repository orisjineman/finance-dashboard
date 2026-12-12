import { useEffect, useRef, useState } from "react";
import type { DashboardData } from "./types";
import { ConflictError, fetchData, saveLines, savePlan, saveRecords } from "./api";
import HomePanel from "./components/HomePanel";
import AssetsPanel from "./components/AssetsPanel";
import SettingsPanel from "./components/SettingsPanel";

const TABS = [
  { key: "home", label: "내 집 마련" },
  { key: "assets", label: "자산 기록" },
  { key: "settings", label: "설정" },
] as const;

const SAVE_DELAY_MS = 400;

const SAVERS: { [K in keyof DashboardData]: (value: DashboardData[K]) => Promise<unknown> } = {
  lines: saveLines,
  records: saveRecords,
  plan: savePlan,
};

type TabKey = (typeof TABS)[number]["key"];
type Theme = "light" | "dark";

// 라이트/다크 전환 아이콘 (현재 테마를 보여준다)
function ThemeIcon({ dark }: { dark: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {dark ? (
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      ) : (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      )}
    </svg>
  );
}

function todayTag(): string {
  const t = new Date();
  return `${t.getFullYear()}.${String(t.getMonth() + 1).padStart(2, "0")}.${String(t.getDate()).padStart(2, "0")}`;
}

// 새로고침해도 보던 탭을 그대로 연다 (저장된 값이 없거나 지금 없는 탭이면 내 집 마련)
const TAB_STORAGE_KEY = "fd_tab";

function initialTab(): TabKey {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(TAB_STORAGE_KEY);
  } catch {
    // 저장소를 못 쓰면 첫 탭부터
  }
  return TABS.find((t) => t.key === saved)?.key ?? "home";
}

function initialTheme(): Theme {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem("fd_theme");
  } catch {
    // 저장소를 못 쓰면 시스템 설정을 따른다
  }
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function App() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [theme, setTheme] = useState<Theme>(initialTheme);

  useEffect(() => {
    try {
      localStorage.setItem(TAB_STORAGE_KEY, tab);
    } catch {
      // 저장 못 해도 동작에는 문제없다
    }
  }, [tab]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("fd_theme", theme);
    } catch {
      // 무시
    }
  }, [theme]);

  useEffect(() => {
    fetchData()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "데이터를 불러오지 못했어."));
  }, []);

  // 섹션별로 400ms 뒤 서버에 저장한다. 화면 상태는 함수형 갱신이라 같은 이벤트에서 여러 섹션을 바꿔도 서로 덮어쓰지 않는다.
  const timers = useRef<Partial<Record<keyof DashboardData, ReturnType<typeof setTimeout>>>>({});
  const pending = useRef(0);

  function update<K extends keyof DashboardData>(key: K, value: DashboardData[K]) {
    setData((prev) => (prev ? { ...prev, [key]: value } : prev));
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => {
      pending.current += 1;
      setSaving(true);
      setSaveFailed(false);
      (SAVERS[key] as (v: DashboardData[K]) => Promise<unknown>)(value)
        .catch((e) => {
          if (e instanceof ConflictError) setConflict(true);
          else setSaveFailed(true);
        })
        .finally(() => {
          pending.current -= 1;
          if (pending.current === 0) setSaving(false);
        });
    }, SAVE_DELAY_MS);
  }

  if (error) {
    return (
      <div style={{ padding: 40, textAlign: "center" }}>
        <p>{error}</p>
        <p className="note">서버(npm run dev)가 켜져 있는지 확인해줘.</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{ padding: 40, textAlign: "center" }}>
        <p>불러오는 중…</p>
      </div>
    );
  }

  return (
    <>
      <header className="top">
        <div className="brand">
          <h1 className="brand-title">내 집 마련</h1>
          <div className="brand-right">
            <div className="sub">
              {todayTag()}
              {saving ? " · 저장 중…" : ""}
              {saveFailed && !saving ? " · 저장 실패 (서버가 켜져 있는지 확인해줘)" : ""}
            </div>
            <button
              className="theme-toggle"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              aria-label="라이트/다크 모드 전환"
              title="라이트/다크 모드 전환"
            >
              <ThemeIcon dark={theme === "dark"} />
            </button>
          </div>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.key} className={tab === t.key ? "active" : ""} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {conflict && (
        <div className="conflict-banner" role="alert">
          다른 화면(탭)에서 먼저 저장한 내용이 있어서, 이 화면의 수정은 저장되지 않았어. 최신 내용을 불러오려면 새로고침해줘.
          <button className="btn sm" onClick={() => window.location.reload()}>
            새로고침
          </button>
        </div>
      )}

      <main>
        {tab === "home" && (
          <HomePanel
            plan={data.plan}
            onChange={(v) => update("plan", v)}
            lines={data.lines}
            records={data.records}
            onGoAssets={() => setTab("assets")}
            onGoSettings={() => setTab("settings")}
          />
        )}
        {tab === "assets" && (
          <AssetsPanel lines={data.lines} onLinesChange={(v) => update("lines", v)} records={data.records} onRecordsChange={(v) => update("records", v)} />
        )}
        {tab === "settings" && <SettingsPanel plan={data.plan} onChange={(v) => update("plan", v)} />}
      </main>

      <footer className="foot">개인 참고용 계산 · 실제로 살 때는 그때의 금리·대출 규제를 꼭 다시 확인해</footer>
    </>
  );
}
