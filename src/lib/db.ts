import { openDB, type IDBPDatabase } from "idb";
import { COL_NAMES, type Collections, type ColName } from "./types";

const DB_NAME = "lifeos-db";
const VERSION = 2; // v2: + workouts, workoutLogs (o upgrade só cria o que falta; nada é apagado)
let dbp: Promise<IDBPDatabase> | null = null;
let dbi: IDBPDatabase | null = null; // instância já aberta: permite emitir escritas de forma síncrona

function db() {
  if (!dbp) {
    dbp = openDB(DB_NAME, VERSION, {
      upgrade(d) {
        for (const n of COL_NAMES) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: "id" });
      },
    }).then((d) => (dbi = d));
  }
  return dbp;
}

export async function loadAll(): Promise<Collections> {
  const d = await db();
  const out: any = {};
  for (const n of COL_NAMES) out[n] = await d.getAll(n);
  return out as Collections;
}
// ---------------------------------------------------------------------------------------------
// Diário de escrita (write-ahead log) em localStorage.
// O IndexedDB é assíncrono e o navegador pode descartar uma transação em andamento se a página
// recarregar/fechar logo após uma ação. O localStorage é síncrono: cada alteração é anotada ANTES
// de ir ao IndexedDB e removida quando a gravação conclui; na próxima abertura, o que sobrou é
// reaplicado. Assim nenhuma ação confirmada na tela se perde.
// ---------------------------------------------------------------------------------------------
type Op =
  | { n: number; k: "put"; col: ColName; item: { id: string } }
  | { n: number; k: "putMany"; col: ColName; items: { id: string }[] }
  | { n: number; k: "del"; col: ColName; id: string }
  | { n: number; k: "delMany"; col: ColName; ids: string[] };
type NewOp = Op extends infer O ? (O extends { n: number } ? Omit<O, "n"> : never) : never;

const WAL_KEY = "lifeos-wal";
const readWal = (): Op[] => { try { return JSON.parse(localStorage.getItem(WAL_KEY) || "[]"); } catch { return []; } };
const writeWal = (ops: Op[]) => { try { ops.length ? localStorage.setItem(WAL_KEY, JSON.stringify(ops)) : localStorage.removeItem(WAL_KEY); } catch { /* sem localStorage/quota: segue só com IndexedDB */ } };
let seq = Date.now();
const pending = new Set<Promise<unknown>>();
export const flushWrites = () => Promise.allSettled([...pending]);

async function apply(d: IDBPDatabase, op: NewOp | Op) {
  if (op.k === "put") await d.put(op.col, op.item);
  else if (op.k === "del") await d.delete(op.col, op.id);
  else {
    const tx = d.transaction(op.col, "readwrite");
    if (op.k === "putMany") op.items.forEach((i) => void tx.store.put(i));
    else op.ids.forEach((i) => void tx.store.delete(i));
    await tx.done;
  }
}
function log(op: NewOp): Promise<void> {
  const full = { ...op, n: ++seq } as Op;
  writeWal([...readWal(), full]);
  const p = (dbi ? apply(dbi, full) : db().then((d) => apply(d, full)))
    .then(() => writeWal(readWal().filter((o) => o.n !== full.n)))
    .catch((e) => console.error("Falha ao gravar no IndexedDB (será reaplicado)", e));
  pending.add(p);
  void p.then(() => pending.delete(p));
  return p;
}
/** Reaplica gravações que não chegaram a concluir (ex.: página recarregada no meio da escrita). */
export async function replayWal() {
  const ops = readWal();
  if (!ops.length) return;
  const d = await db();
  for (const op of ops) await apply(d, op);
  writeWal(readWal().filter((o) => !ops.some((x) => x.n === o.n)));
}
export const clearWal = () => writeWal([]);

export const putItem = (col: ColName, item: { id: string }) => log({ k: "put", col, item });
export const putMany = (col: ColName, items: { id: string }[]) => log({ k: "putMany", col, items });
export const deleteItem = (col: ColName, id: string) => log({ k: "del", col, id });
export const deleteMany = (col: ColName, ids: string[]) => log({ k: "delMany", col, ids });
export async function clearAll() {
  clearWal();
  const d = await db();
  for (const n of COL_NAMES) await d.clear(n);
}
export async function replaceAll(data: Partial<Collections>) {
  clearWal();
  const d = await db();
  for (const n of COL_NAMES) {
    const tx = d.transaction(n, "readwrite");
    await tx.store.clear();
    for (const it of (data as any)[n] ?? []) await tx.store.put(it);
    await tx.done;
  }
}
