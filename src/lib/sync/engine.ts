/**
 * Motor de sincronização do LIFEOS (independente de backend).
 *
 * Modelo: cada "registro" (um hábito, uma tarefa, um campo de configuração…) tem uma chave
 * ("habits/ab12", "settings/main.theme") e um carimbo (ts, dev). Vale o carimbo MAIOR
 * (último escritor vence, por registro; empate desempata pelo id do aparelho), de modo que dois
 * aparelhos editando coisas diferentes nunca se sobrescrevem, e a mesma coisa editada nos dois
 * converge para o mesmo valor em ambos. Exclusões viram "lápides" (del=true) para propagar.
 *
 * Alterações locais são detectadas comparando o estado atual com um hash guardado por registro
 * (assim funciona também para mudanças feitas offline com o app fechado).
 */

export interface Doc { key: string; d: string | null; del: boolean; ts: number; dev: string }

export interface Backend {
  push(docs: Doc[]): Promise<void>;
  /** Escuta documentos novos/alterados desde `cursor`. Devolve a função que cancela a escuta. */
  listen(cursor: number, onDocs: (docs: Doc[], cursor: number) => void, onError: (e: Error) => void): () => void;
}
export interface Port {
  /** chave -> JSON do valor atual */
  snapshot(): Map<string, string>;
  apply(upserts: { key: string; json: string }[], deletes: string[]): void;
  /** valor ainda é o padrão de fábrica (perde para qualquer valor já sincronizado) */
  isDefault?(key: string, json: string): boolean;
  /** chaves que nunca devem gerar exclusão (ex.: campos de configuração) */
  neverDelete?(key: string): boolean;
}
export interface Rec { ts: number; dev: string; del: boolean; dirty: boolean; h: number }
export interface MetaState { uid: string; cursor: number; started: boolean; recs: Record<string, Rec> }
export interface MetaStore { load(): MetaState | null; save(m: MetaState): void }

export type SyncState = "off" | "connecting" | "synced" | "syncing" | "offline" | "error" | "signedout";
export interface SyncStatus { state: SyncState; pending: number; lastSync: number | null; error?: string }

/** hash de 53 bits (cyrb53) */
export function hash(s: string): number {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
const newer = (a: { ts: number; dev: string }, b: { ts: number; dev: string }) => a.ts > b.ts || (a.ts === b.ts && a.dev > b.dev);
const BATCH = 400;

export interface EngineOpts {
  dev: string;
  uid: string;
  backend: Backend;
  port: Port;
  store: MetaStore;
  onStatus?: (s: SyncStatus) => void;
  now?: () => number;
  /** atrasos (ms); nos testes valem 0 */
  debounceMs?: number;
  retryBaseMs?: number;
}

export class SyncEngine {
  private o: EngineOpts;
  private meta!: MetaState;
  private lastTs = 0;
  private unlisten: (() => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retries = 0;
  private flushing = false;
  private again = false;
  private stopped = true;
  private saveQueued = false;
  status: SyncStatus = { state: "off", pending: 0, lastSync: null };

  constructor(o: EngineOpts) { this.o = o; }

  private now() { return (this.o.now ?? Date.now)(); }
  private tick() { this.lastTs = Math.max(this.now(), this.lastTs + 1); return this.lastTs; }
  private setStatus(p: Partial<SyncStatus>) {
    this.status = { ...this.status, ...p };
    this.o.onStatus?.(this.status);
  }
  private save() {
    if (this.saveQueued) return;
    this.saveQueued = true;
    queueMicrotask(() => { this.saveQueued = false; this.o.store.save(this.meta); });
  }
  private dirtyCount() { let n = 0; for (const k in this.meta.recs) if (this.meta.recs[k].dirty) n++; return n; }

  start() {
    this.stopped = false;
    const m = this.o.store.load();
    this.meta = m && m.uid === this.o.uid ? m : { uid: this.o.uid, cursor: 0, started: false, recs: {} };
    for (const k in this.meta.recs) this.lastTs = Math.max(this.lastTs, this.meta.recs[k].ts);
    this.scan();
    this.meta.started = true;
    this.save();
    this.setStatus({ state: "connecting", pending: this.dirtyCount(), error: undefined });
    this.listen();
    void this.flush();
  }
  stop() {
    this.stopped = true;
    this.unlisten?.(); this.unlisten = null;
    if (this.timer) clearTimeout(this.timer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.timer = this.retryTimer = null;
    this.setStatus({ state: "off" });
  }
  /** Chamado a cada alteração local do app. */
  changed() {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; this.scan(); void this.flush(); }, this.o.debounceMs ?? 250);
  }
  /** "Sincronizar agora" / voltou a internet. */
  retryNow() {
    if (this.stopped) return;
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
    this.retries = 0;
    this.scan();
    if (this.status.state === "error" || this.status.state === "offline") this.listen();
    void this.flush();
  }

  /** Detecta o que mudou localmente desde a última vez e carimba como "sujo". */
  scan() {
    const snap = this.o.port.snapshot();
    const recs = this.meta.recs;
    const legacy = !this.meta.started; // primeira conexão: dados já existentes não "vencem" nada
    for (const [k, json] of snap) {
      const h = hash(json);
      const r = recs[k];
      if (!r) {
        const ts = legacy ? (this.o.port.isDefault?.(k, json) ? 0 : 1) : this.tick();
        recs[k] = { ts, dev: this.o.dev, del: false, dirty: true, h };
      } else if (r.h !== h || r.del) {
        recs[k] = { ts: this.tick(), dev: this.o.dev, del: false, dirty: true, h };
      }
    }
    for (const k in recs) {
      const r = recs[k];
      if (!snap.has(k) && !r.del && !this.o.port.neverDelete?.(k)) {
        recs[k] = { ts: this.tick(), dev: this.o.dev, del: true, dirty: true, h: 0 };
      }
    }
    this.save();
  }

  private listen() {
    this.unlisten?.();
    this.unlisten = this.o.backend.listen(
      this.meta.cursor,
      (docs, cursor) => { this.receive(docs); if (cursor > this.meta.cursor) { this.meta.cursor = cursor; this.save(); } this.afterOk(); },
      (e) => this.fail(e)
    );
  }

  /** Aplica documentos vindos do servidor. */
  receive(docs: Doc[]) {
    if (this.stopped || !docs.length) return;
    this.scan(); // garante que edições locais ainda não carimbadas sejam comparadas de forma justa
    const recs = this.meta.recs;
    const ups: { key: string; json: string }[] = [];
    const dels: string[] = [];
    let repair = false;
    for (const d of docs) {
      const r = recs[d.key];
      this.lastTs = Math.max(this.lastTs, d.ts);
      if (r && !newer(d, r)) {
        if (r.dirty && r.ts === d.ts && r.dev === d.dev) r.dirty = false; // eco do que enviamos
        else if (newer(r, d) && !r.dirty) { r.dirty = true; repair = true; } // o servidor ficou com uma versão mais antiga (gravação atrasada de outro aparelho): reenvia a nossa
        continue;
      }
      if (d.del || d.d == null) {
        dels.push(d.key);
        recs[d.key] = { ts: d.ts, dev: d.dev, del: true, dirty: false, h: 0 };
      } else {
        ups.push({ key: d.key, json: d.d });
        recs[d.key] = { ts: d.ts, dev: d.dev, del: false, dirty: false, h: hash(d.d) };
      }
    }
    this.save();
    if (ups.length || dels.length) this.o.port.apply(ups, dels);
    if (repair) void this.flush();
  }

  private afterOk() {
    this.retries = 0;
    const pending = this.dirtyCount();
    this.setStatus({ state: pending ? "syncing" : "synced", pending, lastSync: this.now(), error: undefined });
  }
  private fail(e: Error) {
    if (this.stopped) return;
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    const msg = String((e as any)?.message ?? e);
    const net = offline || /network|unavailable|offline|timeout|failed to fetch/i.test(msg);
    this.setStatus({ state: net ? "offline" : "error", pending: this.dirtyCount(), error: net ? undefined : msg });
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const wait = Math.min(60000, (this.o.retryBaseMs ?? 2000) * 2 ** this.retries++);
    this.retryTimer = setTimeout(() => { this.retryTimer = null; this.retryNow(); }, wait);
  }

  /** Envia o que está sujo, em lotes. */
  async flush() {
    if (this.stopped) return;
    if (this.flushing) { this.again = true; return; }
    this.flushing = true;
    try {
      do {
        this.again = false;
        this.scan();
        const dirty = Object.keys(this.meta.recs).filter((k) => this.meta.recs[k].dirty);
        if (!dirty.length) { this.afterOk(); continue; }
        this.setStatus({ state: "syncing", pending: dirty.length });
        const snap = this.o.port.snapshot();
        const docs: Doc[] = dirty.map((k) => {
          const r = this.meta.recs[k];
          return { key: k, d: r.del ? null : (snap.get(k) ?? null), del: r.del, ts: r.ts, dev: r.dev };
        });
        for (let i = 0; i < docs.length; i += BATCH) {
          const part = docs.slice(i, i + BATCH);
          await this.o.backend.push(part);
          for (const d of part) { const r = this.meta.recs[d.key]; if (r && r.ts === d.ts && r.dev === d.dev) r.dirty = false; }
          this.save();
        }
        this.afterOk();
      } while (this.again && !this.stopped);
    } catch (e) {
      this.fail(e as Error);
    } finally {
      this.flushing = false;
    }
  }

  /** só para testes/diagnóstico */
  get pendingCount() { return this.dirtyCount(); }
  get cursor() { return this.meta?.cursor ?? 0; }
}
