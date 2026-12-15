/**
 * Cola entre o app e a sincronização. Este arquivo é leve (não importa o Firebase de forma estática);
 * o SDK só é baixado quando existe uma configuração salva.
 */
import { useSyncExternalStore } from "react";
import { applyRemote, DEFAULT_SETTINGS, getState, setChangeHook, uid } from "../store";
import { COL_NAMES, type ColName, type Settings } from "../types";
import { SyncEngine, type MetaState, type MetaStore, type Port, type SyncStatus } from "./engine";
import type { FirebaseAdapter, FirebaseConfig } from "./firebase";

const CFG_KEY = "lifeos-sync-config";
const META_KEY = "lifeos-sync-meta";
const DEV_KEY = "lifeos-device";
/** campos de configuração que ficam só neste aparelho (permissão de notificação é por aparelho) */
const LOCAL_ONLY = new Set(["id", "notifications"]);

export interface SyncConfig { firebase: FirebaseConfig; email?: string }

// ---------------- status (para a interface) ----------------
let status: SyncStatus = { state: "off", pending: 0, lastSync: null };
const subs = new Set<() => void>();
const setStatus = (s: SyncStatus) => { status = s; subs.forEach((f) => f()); };
export const getSyncStatus = () => status;
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => status, () => status);
}

// ---------------- configuração salva ----------------
export function getSyncConfig(): SyncConfig | null {
  try { const c = JSON.parse(localStorage.getItem(CFG_KEY) || "null"); return c?.firebase?.apiKey && c.firebase.projectId ? c : null; } catch { return null; }
}
const saveCfg = (c: SyncConfig | null) => { try { c ? localStorage.setItem(CFG_KEY, JSON.stringify(c)) : localStorage.removeItem(CFG_KEY); } catch { /* ignore */ } };
export const isSyncConfigured = () => !!getSyncConfig();

/** Aceita o trecho copiado do console do Firebase (const firebaseConfig = { apiKey: "…", … }) ou JSON. */
export function parseFirebaseConfig(text: string): FirebaseConfig {
  const pick = (k: string) => new RegExp(`["']?${k}["']?\\s*:\\s*["'\`]([^"'\`]+)["'\`]`).exec(text)?.[1];
  const cfg: FirebaseConfig = { apiKey: pick("apiKey") ?? "", projectId: pick("projectId") ?? "", authDomain: pick("authDomain"), appId: pick("appId"), storageBucket: pick("storageBucket"), messagingSenderId: pick("messagingSenderId") };
  if (!cfg.apiKey || !cfg.projectId) throw new Error("Não encontrei apiKey e projectId. Cole o bloco firebaseConfig inteiro, como aparece no console do Firebase.");
  if (!cfg.authDomain) cfg.authDomain = `${cfg.projectId}.firebaseapp.com`;
  return cfg;
}

// ---------------- armazenamento da meta ----------------
const metaStore: MetaStore = {
  load(): MetaState | null { try { return JSON.parse(localStorage.getItem(META_KEY) || "null"); } catch { return null; } },
  save(m) { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* sem espaço: segue em memória */ } },
};
const deviceId = () => {
  try { let d = localStorage.getItem(DEV_KEY); if (!d) { d = uid(); localStorage.setItem(DEV_KEY, d); } return d; } catch { return uid(); }
};

// ---------------- ponte com o store ----------------
export const storePort: Port = {
  snapshot() {
    const s = getState();
    const m = new Map<string, string>();
    for (const col of COL_NAMES) {
      if (col === "settings") continue;
      for (const it of s[col] as any[]) m.set(`${col}/${it.id}`, JSON.stringify(it));
    }
    const st: any = s.settings[0] ?? DEFAULT_SETTINGS;
    for (const f of Object.keys(DEFAULT_SETTINGS)) if (!LOCAL_ONLY.has(f)) m.set(`settings/main.${f}`, JSON.stringify(st[f] ?? null));
    return m;
  },
  apply(ups, dels) {
    const items: { col: ColName; item: any }[] = [];
    const rm: { col: ColName; id: string }[] = [];
    const patch: any = {};
    for (const u of ups) {
      if (u.key.startsWith("settings/main.")) { const f = u.key.slice("settings/main.".length); if (!LOCAL_ONLY.has(f)) patch[f] = JSON.parse(u.json); continue; }
      const i = u.key.indexOf("/");
      const col = u.key.slice(0, i) as ColName;
      if (COL_NAMES.includes(col) && col !== "settings") items.push({ col, item: JSON.parse(u.json) });
    }
    for (const k of dels) {
      if (k.startsWith("settings/")) continue;
      const i = k.indexOf("/");
      const col = k.slice(0, i) as ColName;
      if (COL_NAMES.includes(col) && col !== "settings") rm.push({ col, id: k.slice(i + 1) });
    }
    applyRemote(items, rm, patch as Partial<Settings>);
  },
  isDefault(key, json) {
    if (!key.startsWith("settings/main.")) return false;
    return JSON.stringify((DEFAULT_SETTINGS as any)[key.slice(14)] ?? null) === json;
  },
  neverDelete: (k) => k.startsWith("settings/"),
};

// ---------------- ciclo de vida ----------------
let adapter: FirebaseAdapter | null = null;
let engine: SyncEngine | null = null;
let unsubUser: (() => void) | null = null;
let netBound = false;
let testMode = false; // gancho de testes ativo: o login real do Firebase não deve interferir

async function loadAdapter(cfg: FirebaseConfig) {
  const mod = await import("./firebase");
  if (testMode) return null;
  unsubUser?.(); unsubUser = null;
  stopEngine();
  if (adapter) await adapter.dispose();
  adapter = new mod.FirebaseAdapter(cfg);
  return { adapter, mod };
}
function bindNet() {
  if (netBound || typeof window === "undefined") return;
  netBound = true;
  const kick = () => engine?.retryNow();
  window.addEventListener("online", kick);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") kick(); });
}
function startEngine(a: FirebaseAdapter, userId: string) {
  engine?.stop();
  engine = new SyncEngine({ dev: deviceId(), uid: userId, backend: a.backend(userId), port: storePort, store: metaStore, onStatus: setStatus });
  setChangeHook(() => engine?.changed());
  bindNet();
  engine.start();
}
function stopEngine() {
  setChangeHook(null);
  engine?.stop(); engine = null;
}

/** Chamado ao abrir o app: se já existe configuração, reconecta sozinho (a sessão fica salva no aparelho). */
export async function autoStart() {
  const cfg = getSyncConfig();
  if (!cfg) return;
  setStatus({ ...status, state: "connecting" });
  try {
    const loaded = await loadAdapter(cfg.firebase);
    if (!loaded || testMode) return;
    const a = loaded.adapter;
    unsubUser?.();
    unsubUser = a.onUser((u) => { if (u) startEngine(a, u.uid); else { stopEngine(); setStatus({ state: "signedout", pending: 0, lastSync: status.lastSync }); } });
  } catch (e: any) {
    setStatus({ state: "error", pending: 0, lastSync: null, error: String(e?.message ?? e) });
  }
}

export async function testConfig(text: string) {
  const cfg = parseFirebaseConfig(text);
  const mod = await import("./firebase");
  const a = new mod.FirebaseAdapter(cfg);
  try { return await a.checkConfig(); } finally { await a.dispose(); }
}
/** Teste completo com a conta já conectada. */
export async function testConnection() {
  if (!adapter?.user) return { ok: false, message: "Entre na sua conta primeiro." };
  return adapter.checkWrite(adapter.user.uid);
}

export async function connect(opts: { configText: string; email: string; password: string; mode: "login" | "signup" }) {
  const cfg = parseFirebaseConfig(opts.configText);
  const { adapter: a, mod } = (await loadAdapter(cfg))!;
  try {
    if (opts.mode === "signup") await a.signUp(opts.email.trim(), opts.password);
    else await a.signIn(opts.email.trim(), opts.password);
  } catch (e) {
    await a.dispose(); adapter = null;
    throw new Error(mod.authError(e));
  }
  saveCfg({ firebase: cfg, email: opts.email.trim() });
  unsubUser?.();
  unsubUser = a.onUser((u) => { if (u) startEngine(a, u.uid); else { stopEngine(); setStatus({ state: "signedout", pending: 0, lastSync: status.lastSync }); } });
}
export async function resetPassword(email: string) {
  const cfg = getSyncConfig();
  if (!cfg) throw new Error("Configure o Firebase primeiro.");
  const { adapter: a, mod } = (await loadAdapter(cfg.firebase))!;
  try { await a.resetPassword(email.trim()); } catch (e) { throw new Error(mod.authError(e)); }
}
export function syncNow() { engine?.retryNow(); }

/** Sai da conta e apaga a configuração e a memória de sincronização deste aparelho (os dados locais ficam). */
export async function disconnect() {
  unsubUser?.(); unsubUser = null;
  stopEngine();
  try { await adapter?.signOut(); } catch { /* ignore */ }
  await adapter?.dispose(); adapter = null;
  saveCfg(null);
  try { localStorage.removeItem(META_KEY); } catch { /* ignore */ }
  setStatus({ state: "off", pending: 0, lastSync: null });
}

/** Gancho para testes automatizados: liga o motor real a um backend simulado (sem Firebase). */
if (typeof window !== "undefined") {
  (window as any).__lifeosSync = {
    getState,
    startWithBackend(backend: import("./engine").Backend, userId = "test-user") {
      testMode = true;
      unsubUser?.(); unsubUser = null;
      stopEngine();
      engine = new SyncEngine({ dev: deviceId(), uid: userId, backend, port: storePort, store: metaStore, onStatus: setStatus, retryBaseMs: 500 });
      setChangeHook(() => engine?.changed());
      bindNet();
      engine.start();
    },
  };
}
