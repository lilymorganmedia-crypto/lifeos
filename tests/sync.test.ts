import { describe, expect, it } from "vitest";
import { SyncEngine, type Backend, type Doc, type MetaState, type MetaStore, type Port } from "../src/lib/sync/engine";

// ---- servidor simulado: mesmo contrato do Firestore (set sobrescreve, sem checar carimbo) ----
class Server {
  docs = new Map<string, Doc & { st: number }>();
  n = 0;
  offline = new Set<string>();
  listeners: { dev: string; cb: (d: Doc[], c: number) => void }[] = [];
  pushes = 0;
  backend(dev: string): Backend {
    return {
      push: async (docs) => {
        if (this.offline.has(dev)) throw new Error("network unavailable");
        this.pushes++;
        const out: (Doc & { st: number })[] = [];
        for (const d of docs) { const x = { ...d, st: ++this.n }; this.docs.set(d.key, x); out.push(x); }
        queueMicrotask(() => this.listeners.forEach((l) => !this.offline.has(l.dev) && l.cb(out, this.n)));
      },
      listen: (cursor, cb) => {
        const l = { dev, cb };
        this.listeners.push(l);
        const init = [...this.docs.values()].filter((d) => d.st > cursor);
        queueMicrotask(() => cb(init, this.n));
        return () => { this.listeners = this.listeners.filter((x) => x !== l); };
      },
    };
  }
}
class MemMeta implements MetaStore { m: MetaState | null = null; load() { return this.m ? JSON.parse(JSON.stringify(this.m)) : null; } save(m: MetaState) { this.m = JSON.parse(JSON.stringify(m)); } }
class FakePort implements Port {
  data = new Map<string, string>();
  onApply?: () => void;
  snapshot() { return new Map(this.data); }
  apply(u: { key: string; json: string }[], d: string[]) { u.forEach((x) => this.data.set(x.key, x.json)); d.forEach((k) => this.data.delete(k)); this.onApply?.(); }
  isDefault(k: string, j: string) { return k.startsWith("settings/") && j === '"default"'; }
  neverDelete(k: string) { return k.startsWith("settings/"); }
  set(k: string, v: unknown) { this.data.set(k, JSON.stringify(v)); }
}
const settle = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 3)); };
function device(server: Server, dev: string, clock: { t: number }, meta = new MemMeta(), port = new FakePort()) {
  const eng = new SyncEngine({ dev, uid: "u1", backend: server.backend(dev), port, store: meta, now: () => clock.t, debounceMs: 0, retryBaseMs: 1 });
  port.onApply = () => eng.changed();
  return { eng, port, meta, dev };
}
const val = (p: FakePort, k: string) => (p.data.has(k) ? JSON.parse(p.data.get(k)!) : undefined);

describe("sincronização entre dois aparelhos", () => {
  it("propaga criação, edição e exclusão nos dois sentidos", async () => {
    const s = new Server(); const c = { t: 1000 };
    const A = device(s, "A", c), B = device(s, "B", c);
    A.eng.start(); B.eng.start(); await settle();
    c.t = 2000; A.port.set("tasks/t1", { id: "t1", title: "Comprar pão" }); A.eng.changed(); await settle();
    expect(val(B.port, "tasks/t1")).toEqual({ id: "t1", title: "Comprar pão" });
    c.t = 3000; B.port.set("tasks/t1", { id: "t1", title: "Comprar pão e leite" }); B.eng.changed(); await settle();
    expect(val(A.port, "tasks/t1").title).toBe("Comprar pão e leite");
    c.t = 4000; A.port.data.delete("tasks/t1"); A.eng.changed(); await settle();
    expect(B.port.data.has("tasks/t1")).toBe(false);
  });

  it("edições em registros diferentes nunca se sobrescrevem", async () => {
    const s = new Server(); const c = { t: 1000 };
    const A = device(s, "A", c), B = device(s, "B", c);
    A.eng.start(); B.eng.start(); await settle();
    s.offline.add("A"); s.offline.add("B"); // os dois offline editando coisas diferentes
    c.t = 2000; A.port.set("habits/h1", { id: "h1", name: "Correr" }); A.eng.changed();
    c.t = 2100; B.port.set("goals/g1", { id: "g1", title: "Viajar" }); B.eng.changed(); await settle();
    s.offline.clear(); A.eng.retryNow(); B.eng.retryNow(); await settle(12);
    for (const p of [A.port, B.port]) { expect(val(p, "habits/h1").name).toBe("Correr"); expect(val(p, "goals/g1").title).toBe("Viajar"); }
  });

  it("conflito no mesmo registro: vence o mais recente e os dois convergem", async () => {
    const s = new Server(); const c = { t: 1000 };
    const A = device(s, "A", c), B = device(s, "B", c);
    A.port.set("tasks/x", { id: "x", title: "original" });
    A.eng.start(); B.eng.start(); await settle();
    s.offline.add("A"); s.offline.add("B");
    c.t = 5000; A.port.set("tasks/x", { id: "x", title: "versão A" }); A.eng.changed();
    c.t = 6000; B.port.set("tasks/x", { id: "x", title: "versão B (mais nova)" }); B.eng.changed(); await settle();
    s.offline.delete("B"); B.eng.retryNow(); await settle();
    s.offline.delete("A"); A.eng.retryNow(); await settle(12); // A (mais antiga) chega depois e sobrescreve o servidor
    expect(val(A.port, "tasks/x").title).toBe("versão B (mais nova)");
    expect(val(B.port, "tasks/x").title).toBe("versão B (mais nova)");
    expect(s.docs.get("tasks/x")!.d).toContain("versão B"); // servidor reparado
  });

  it("exclusão em um aparelho e edição mais nova no outro: a edição ressuscita o item", async () => {
    const s = new Server(); const c = { t: 1000 };
    const A = device(s, "A", c), B = device(s, "B", c);
    A.port.set("tasks/y", { id: "y", title: "y" });
    A.eng.start(); B.eng.start(); await settle();
    s.offline.add("A");
    c.t = 2000; A.port.data.delete("tasks/y"); A.eng.changed(); await settle();
    c.t = 3000; B.port.set("tasks/y", { id: "y", title: "y editada" }); B.eng.changed(); await settle();
    s.offline.clear(); A.eng.retryNow(); await settle(12);
    expect(val(A.port, "tasks/y").title).toBe("y editada");
    expect(val(B.port, "tasks/y").title).toBe("y editada");
  });

  it("offline: alterações ficam pendentes e são enviadas quando a rede volta", async () => {
    const s = new Server(); const c = { t: 1000 };
    const A = device(s, "A", c), B = device(s, "B", c);
    A.eng.start(); B.eng.start(); await settle();
    s.offline.add("A");
    c.t = 2000; A.port.set("meals/m1", { id: "m1", name: "Almoço" }); A.eng.changed(); await settle();
    expect(A.eng.status.state).toBe("offline"); expect(A.eng.pendingCount).toBe(1);
    expect(B.port.data.has("meals/m1")).toBe(false);
    s.offline.clear(); await settle(30); // retry automático com backoff
    expect(val(B.port, "meals/m1").name).toBe("Almoço"); expect(A.eng.pendingCount).toBe(0);
  });

  it("alterações feitas com o app fechado são detectadas ao reabrir", async () => {
    const s = new Server(); const c = { t: 1000 };
    const A = device(s, "A", c), B = device(s, "B", c);
    A.eng.start(); B.eng.start(); await settle();
    c.t = 2000; A.port.set("tasks/z", { id: "z", title: "antes" }); A.eng.changed(); await settle();
    A.eng.stop();
    c.t = 3000; A.port.set("tasks/z", { id: "z", title: "editada fechada" }); A.port.set("tasks/n", { id: "n", title: "nova" }); // app fechado
    const A2 = device(s, "A", c, A.meta, A.port); A2.eng.start(); await settle();
    expect(val(B.port, "tasks/z").title).toBe("editada fechada");
    expect(val(B.port, "tasks/n").title).toBe("nova");
  });

  it("aparelho novo (configurações padrão) não sobrescreve as do aparelho já usado", async () => {
    const s = new Server(); const c = { t: 1000 };
    const A = device(s, "A", c);
    A.port.set("settings/main.name", "Rafael"); A.port.set("settings/main.theme", "light"); A.port.set("habits/h1", { id: "h1" });
    A.eng.start(); await settle();
    const B = device(s, "B", c); // celular novo: tudo padrão
    B.port.set("settings/main.name", "default"); B.port.set("settings/main.theme", "default");
    B.eng.start(); await settle();
    expect(val(B.port, "settings/main.name")).toBe("Rafael");
    expect(val(B.port, "settings/main.theme")).toBe("light");
    expect(val(A.port, "settings/main.name")).toBe("Rafael");
    expect(val(B.port, "habits/h1")).toEqual({ id: "h1" });
  });

  it("mesma marcação nos dois aparelhos (id determinístico) não duplica", async () => {
    const s = new Server(); const c = { t: 1000 };
    const A = device(s, "A", c), B = device(s, "B", c);
    A.eng.start(); B.eng.start(); await settle();
    s.offline.add("A"); s.offline.add("B");
    c.t = 2000; A.port.set("habitLogs/h1_2026-12-13", { id: "h1_2026-12-13" }); A.eng.changed();
    c.t = 2500; B.port.set("habitLogs/h1_2026-12-13", { id: "h1_2026-12-13" }); B.eng.changed(); await settle();
    s.offline.clear(); A.eng.retryNow(); B.eng.retryNow(); await settle(12);
    expect([...A.port.data.keys()].filter((k) => k.startsWith("habitLogs/"))).toHaveLength(1);
    expect([...B.port.data.keys()].filter((k) => k.startsWith("habitLogs/"))).toHaveLength(1);
  });

  it("converge e para de enviar (sem laço de eco)", async () => {
    const s = new Server(); const c = { t: 1000 };
    const A = device(s, "A", c), B = device(s, "B", c);
    A.eng.start(); B.eng.start(); await settle();
    for (let i = 0; i < 5; i++) { c.t += 100; A.port.set(`tasks/${i}`, { id: String(i) }); A.eng.changed(); c.t += 100; B.port.set(`budgets/${i}`, { id: String(i) }); B.eng.changed(); }
    await settle(15);
    const before = s.pushes; await settle(15);
    expect(s.pushes).toBe(before);
    expect([...A.port.data.keys()].sort()).toEqual([...B.port.data.keys()].sort());
    expect(A.eng.pendingCount + B.eng.pendingCount).toBe(0);
  });

  it("reabrir sem mudanças não reenvia nada", async () => {
    const s = new Server(); const c = { t: 1000 };
    const A = device(s, "A", c);
    A.port.set("tasks/q", { id: "q" }); A.eng.start(); await settle(); A.eng.stop();
    const before = s.pushes;
    const A2 = device(s, "A", c, A.meta, A.port); A2.eng.start(); await settle();
    expect(s.pushes).toBe(before);
  });

  it("gravação atrasada de outro aparelho sobrescreve o servidor com versão antiga: o aparelho com a mais nova repara", async () => {
    const s = new Server(); const c = { t: 1000 };
    const B = device(s, "B", c);
    B.eng.start(); await settle();
    c.t = 6000; B.port.set("tasks/r", { id: "r", title: "nova" }); B.eng.changed(); await settle();
    // o servidor passa a guardar uma versão mais antiga (ts 5000, aparelho A) e a entrega ao B
    const stale = { key: "tasks/r", d: JSON.stringify({ id: "r", title: "velha" }), del: false, ts: 5000, dev: "A" };
    s.docs.set("tasks/r", { ...stale, st: ++s.n });
    B.eng.receive([stale]); await settle(10);
    expect(val(B.port, "tasks/r").title).toBe("nova"); // não regrediu
    expect(s.docs.get("tasks/r")!.d).toContain("nova"); // servidor reparado
  });
});
