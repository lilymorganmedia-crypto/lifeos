import { useSyncExternalStore } from "react";
import * as DB from "./db";
import type { Collections, ColName, Settings } from "./types";
import { COL_NAMES } from "./types";

export const uid = () =>
  (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 12);

export const DEFAULT_SETTINGS: Settings = {
  id: "main",
  name: "",
  photo: "",
  theme: "dark",
  notifications: false,
  currency: "BRL",
  kcalGoal: 2200,
  proteinGoal: 140,
  carbsGoal: 250,
  fatGoal: 70,
  onboarded: false,
};

export interface State extends Collections {
  ready: boolean;
}

const empty = (): Collections => Object.fromEntries(COL_NAMES.map((n) => [n, []])) as unknown as Collections;
let state: State = { ...empty(), ready: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let changeHook: (() => void) | null = null;
/** Gancho usado pela sincronização para saber que algo mudou (não faz nada se a sincronização estiver desligada). */
export const setChangeHook = (f: (() => void) | null) => { changeHook = f; };
const set = (next: State) => {
  state = next;
  emit();
  changeHook?.();
};

export const getState = () => state;
export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => selector(state),
    () => selector(state)
  );
}

export async function initStore() {
  await DB.replayWal();
  const data = await DB.loadAll();
  if (!data.settings.length) {
    data.settings = [DEFAULT_SETTINGS];
    await DB.putItem("settings", DEFAULT_SETTINGS);
  }
  set({ ...data, ready: true });
}

// ---------- mutações básicas (persistem no IndexedDB) ----------
export function add<K extends ColName>(col: K, item: Collections[K][number]) {
  set({ ...state, [col]: [...state[col], item] } as State);
  void DB.putItem(col, item as any);
  return item;
}
export function addMany<K extends ColName>(col: K, items: Collections[K]) {
  if (!items.length) return;
  set({ ...state, [col]: [...state[col], ...items] } as State);
  void DB.putMany(col, items as any);
}
export function update<K extends ColName>(col: K, id: string, patch: Partial<Collections[K][number]>) {
  let updated: any = null;
  const list = (state[col] as any[]).map((it) => {
    if (it.id !== id) return it;
    updated = { ...it, ...patch };
    return updated;
  });
  if (!updated) return;
  set({ ...state, [col]: list } as State);
  void DB.putItem(col, updated);
}
export function remove(col: ColName, id: string) {
  set({ ...state, [col]: (state[col] as any[]).filter((it) => it.id !== id) } as State);
  void DB.deleteItem(col, id);
}
export function removeWhere(col: ColName, pred: (it: any) => boolean) {
  const ids = (state[col] as any[]).filter(pred).map((i) => i.id);
  if (!ids.length) return;
  set({ ...state, [col]: (state[col] as any[]).filter((it) => !ids.includes(it.id)) } as State);
  void DB.deleteMany(col, ids);
}
export function updateSettings(patch: Partial<Settings>) {
  update("settings", "main", patch);
}

// ---------- backup / dados ----------
export function exportData() {
  const { ready, ...data } = state;
  return JSON.stringify({ app: "LIFEOS", version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
}
export async function importData(json: string) {
  const parsed = JSON.parse(json);
  if (!parsed || parsed.app !== "LIFEOS" || typeof parsed.data !== "object") throw new Error("Arquivo de backup inválido.");
  const data = { ...empty(), ...parsed.data } as Collections;
  for (const n of COL_NAMES) if (!Array.isArray((data as any)[n])) throw new Error(`Backup corrompido: ${n}`);
  if (!data.settings.length) data.settings = [DEFAULT_SETTINGS];
  await DB.replaceAll(data);
  set({ ...data, ready: true });
}
export async function resetAll() {
  await DB.clearAll();
  const fresh: Settings = { ...DEFAULT_SETTINGS, onboarded: true };
  await DB.putItem("settings", fresh);
  set({ ...empty(), settings: [fresh], ready: true });
}
export async function loadSnapshot(data: Collections) {
  await DB.replaceAll(data);
  set({ ...data, ready: true });
}

/** Aplica alterações vindas de outro aparelho (sincronização). Grava no IndexedDB como qualquer outra mutação. */
export function applyRemote(ups: { col: ColName; item: any }[], dels: { col: ColName; id: string }[], settingsPatch: Partial<Settings>) {
  let next: any = { ...state };
  for (const col of COL_NAMES) {
    if (col === "settings") continue;
    const u = ups.filter((x) => x.col === col).map((x) => x.item);
    const d = new Set(dels.filter((x) => x.col === col).map((x) => x.id));
    if (!u.length && !d.size) continue;
    const byId = new Map<string, any>((state[col] as any[]).map((i) => [i.id, i]));
    d.forEach((id) => byId.delete(id));
    u.forEach((i) => byId.set(i.id, i));
    next[col] = [...byId.values()];
    if (u.length) void DB.putMany(col, u);
    if (d.size) void DB.deleteMany(col, [...d]);
  }
  if (Object.keys(settingsPatch).length) {
    const cur = state.settings[0] ?? DEFAULT_SETTINGS;
    const merged = { ...cur, ...settingsPatch, id: "main" as const };
    next.settings = [merged];
    void DB.putItem("settings", merged);
  }
  set(next as State);
}

export const useSettings = () => useStore((s) => s.settings[0] ?? DEFAULT_SETTINGS);
