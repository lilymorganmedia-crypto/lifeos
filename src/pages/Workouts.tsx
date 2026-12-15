import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Dumbbell, Pause, Pencil, Play, Plus, RotateCcw, Timer, Trash2, Utensils, X } from "lucide-react";
import { Check, Empty, Field, PageHeader, Section, Segmented, Sheet, confirmDialog, toast } from "../components/ui";
import { uid, useStore } from "../lib/store";
import { fmtDateShort } from "../lib/dates";
import { blankWorkout, deleteWorkout, finishWorkout, fmtDuration, saveWorkout, toDraft, type WorkoutDraft } from "../lib/workouts";
import type { Workout, WorkoutLog } from "../lib/types";
import Nutrition from "./Nutrition";

type Tab = "treinos" | "dieta";

export default function Workouts() {
  const [tab, setTab] = useState<Tab>(() => (location.hash.includes("tab=dieta") ? "dieta" : "treinos"));
  const [run, setRun] = useState<Workout | null>(null);
  if (run) return <Runner w={run} onExit={() => setRun(null)} />;
  return (
    <div>
      <Segmented value={tab} onChange={setTab} variant="tabs" full className="mb-5" options={[{ value: "treinos", label: "Treinos", icon: <Dumbbell size={15} /> }, { value: "dieta", label: "Dieta", icon: <Utensils size={15} /> }]} />
      {tab === "treinos" ? <List onStart={setRun} /> : <Nutrition embedded />}
    </div>
  );
}

function List({ onStart }: { onStart: (w: Workout) => void }) {
  const workouts = useStore((s) => s.workouts);
  const logsAll = useStore((s) => s.workoutLogs);
  const logs = useMemo(() => [...logsAll].sort((a, b) => b.date.localeCompare(a.date)), [logsAll]);
  const [form, setForm] = useState<WorkoutDraft | null>(null);
  const submit = () => { if (!form) return; const err = saveWorkout(form); if (err) { toast(err, "⚠️"); return; } setForm(null); toast("Treino salvo", "💪"); };
  const patchEx = (i: number, p: Partial<WorkoutDraft["exercises"][0]>) => form && setForm({ ...form, exercises: form.exercises.map((e, k) => (k === i ? { ...e, ...p } : e)) });

  return (
    <div>
      <PageHeader title="Treinos" sub="Monte suas fichas e execute com o cronômetro." action={<button className="btn-ghost !h-10 !px-3.5" onClick={() => setForm(blankWorkout())}><Plus size={16} />Novo treino</button>} />
      {workouts.length === 0 ? (
        <Empty icon="🏋️" title="Nenhum treino ainda" text="Crie uma ficha com exercícios, séries, carga e repetições." action={<button className="btn-primary" onClick={() => setForm(blankWorkout())}><Plus size={16} />Criar treino</button>} />
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 stagger">
          {workouts.map((w) => {
            const last = logs.find((l) => l.workoutId === w.id);
            return (
              <li key={w.id} className="card p-4" aria-label={w.name}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-[17px] font-bold truncate">{w.name}</h3>
                    <p className="text-xs text-mute mt-0.5">{w.exercises.length} exercício{w.exercises.length === 1 ? "" : "s"} · {w.exercises.reduce((a, e) => a + e.sets.length, 0)} séries{last ? ` · último: ${fmtDateShort(last.date)}` : ""}</p>
                  </div>
                  <button className="h-9 w-9 rounded-full text-mute hover:text-ink flex items-center justify-center shrink-0" aria-label={`Editar ${w.name}`} onClick={() => setForm(toDraft(w))}><Pencil size={16} /></button>
                </div>
                <ul className="mt-3 text-[13px] text-mute space-y-0.5">{w.exercises.slice(0, 4).map((e) => <li key={e.id} className="truncate">• {e.name} <span className="text-faint">({e.sets.length}x)</span></li>)}{w.exercises.length > 4 && <li className="text-faint">+ {w.exercises.length - 4} exercício(s)</li>}</ul>
                <button className="btn-primary w-full mt-4" onClick={() => onStart(w)} aria-label={`Iniciar ${w.name}`}><Play size={15} />Iniciar treino</button>
              </li>
            );
          })}
        </ul>
      )}

      {logs.length > 0 && (
        <Section title="Histórico" className="mt-6">
          <ul className="divide-y divide-line">
            {logs.slice(0, 8).map((l) => (
              <li key={l.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0"><div className="font-semibold truncate">{l.name}</div><div className="text-xs text-mute">{fmtDateShort(l.date)} · {l.exercises.filter((e) => e.done).length}/{l.exercises.length} exercícios</div></div>
                <span className="text-mute tabular-nums shrink-0">{fmtDuration(l.seconds)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar treino" : "Novo treino"}
        footer={<>{form?.id && <button className="btn-danger mr-auto" onClick={async () => { if (await confirmDialog(`Excluir o treino "${form.name}"?`)) { deleteWorkout(form.id!); setForm(null); toast("Treino excluído"); } }}><Trash2 size={16} />Excluir</button>}<button className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button><button className="btn-primary" onClick={submit}>Salvar</button></>}>
        {form && (<>
          <Field label="Nome *"><input className="input" placeholder="Ex.: Treino A - Peito/Tríceps" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
          {form.exercises.map((ex, i) => (
            <div key={ex.id} className="rounded-xl border border-line p-3 space-y-2.5" role="group" aria-label={`Exercício ${i + 1}`}>
              <div className="flex gap-2">
                <input className="input" placeholder="Nome do exercício" aria-label={`Nome do exercício ${i + 1}`} value={ex.name} onChange={(e) => patchEx(i, { name: e.target.value })} />
                <button className="h-12 w-10 text-faint hover:text-bad shrink-0" aria-label={`Remover exercício ${i + 1}`} onClick={() => setForm({ ...form, exercises: form.exercises.filter((_, k) => k !== i) })}><Trash2 size={16} /></button>
              </div>
              <div className="grid grid-cols-[28px_1fr_1fr_28px] gap-2 text-[10px] uppercase tracking-wider text-faint px-0.5"><span>Sér.</span><span>Kg</span><span>Reps</span><span /></div>
              {ex.sets.map((s, k) => (
                <div key={k} className="grid grid-cols-[28px_1fr_1fr_28px] gap-2 items-center">
                  <span className="text-sm font-bold text-mute">{k + 1}</span>
                  <input className="input !h-10 text-center" inputMode="decimal" aria-label={`Kg série ${k + 1} do exercício ${i + 1}`} value={s.kg} onChange={(e) => patchEx(i, { sets: ex.sets.map((x, j) => (j === k ? { ...x, kg: e.target.value } : x)) })} />
                  <input className="input !h-10 text-center" inputMode="numeric" aria-label={`Reps série ${k + 1} do exercício ${i + 1}`} value={s.reps} onChange={(e) => patchEx(i, { sets: ex.sets.map((x, j) => (j === k ? { ...x, reps: e.target.value } : x)) })} />
                  <button className="text-faint hover:text-bad" aria-label={`Remover série ${k + 1} do exercício ${i + 1}`} onClick={() => patchEx(i, { sets: ex.sets.filter((_, j) => j !== k) })}><X size={15} /></button>
                </div>
              ))}
              <button className="text-xs text-mute hover:text-ink font-medium" onClick={() => patchEx(i, { sets: [...ex.sets, { ...(ex.sets[ex.sets.length - 1] ?? { kg: "0", reps: "10" }) }] })}>+ Série</button>
            </div>
          ))}
          <button className="w-full h-11 rounded-xl border border-dashed border-line text-mute hover:text-ink text-sm" onClick={() => setForm({ ...form, exercises: [...form.exercises, { id: uid(), name: "", sets: [{ kg: "0", reps: "10" }] }] })}>+ Exercício</button>
        </>)}
      </Sheet>
    </div>
  );
}

// ---------------- modo execução ----------------
type RunEx = WorkoutLog["exercises"][0];
function Runner({ w, onExit }: { w: Workout; onExit: () => void }) {
  const [ex, setEx] = useState<RunEx[]>(() => w.exercises.map((e) => ({ name: e.name, done: false, sets: e.sets.map((s) => ({ ...s })) })));
  const [clock, setClock] = useState(false);
  const start = useRef(Date.now());
  const done = ex.filter((e) => e.done).length;
  const setVal = (i: number, k: number, f: "kg" | "reps", v: string) => {
    const n = Number(v.replace(",", "."));
    setEx((cur) => cur.map((e, a) => (a === i ? { ...e, sets: e.sets.map((s, b) => (b === k ? { ...s, [f]: Number.isFinite(n) && n >= 0 ? n : 0 } : s)) } : e)));
  };
  const finish = async () => {
    if (done < ex.length && !(await confirmDialog(`Você concluiu ${done} de ${ex.length} exercícios. Finalizar mesmo assim?`, "Finalizar"))) return;
    finishWorkout(w, ex, (Date.now() - start.current) / 1000);
    toast("Treino finalizado", "💪");
    onExit();
  };
  return (
    <div className="pb-28">
      <div className="flex items-center gap-2 mb-1">
        <button className="h-10 w-10 -ml-2 rounded-full hover:bg-raised flex items-center justify-center" aria-label="Voltar" onClick={async () => { if (done === 0 || await confirmDialog("Sair sem salvar este treino?", "Sair")) onExit(); }}><ArrowLeft size={20} /></button>
        <h1 className="flex-1 text-[17px] font-bold truncate">{w.name}</h1>
        <button className="h-10 w-10 rounded-full hover:bg-raised flex items-center justify-center text-mute" aria-label="Cronômetro" onClick={() => setClock(true)}><Timer size={19} /></button>
      </div>
      <p className="text-xs text-mute ml-1">Modo execução</p>
      <div className="flex items-center gap-3 mt-2 mb-4" role="progressbar" aria-valuemin={0} aria-valuemax={ex.length} aria-valuenow={done} aria-label="Progresso do treino">
        <div className="flex-1 h-1 rounded-full bg-raised overflow-hidden"><div className="h-full bg-ink rounded-full transition-all" style={{ width: `${(done / Math.max(1, ex.length)) * 100}%` }} /></div>
        <span className="text-xs text-mute tabular-nums">{done}/{ex.length}</span>
      </div>
      <div className="space-y-3">
        {ex.map((e, i) => (
          <section key={i} aria-label={e.name} className={`rounded-2xl border p-4 transition ${e.done ? "border-good/30 bg-good/5" : "border-line bg-surface"}`}>
            <div className="flex items-center gap-3 mb-3">
              <Check checked={e.done} onChange={() => setEx((c) => c.map((x, k) => (k === i ? { ...x, done: !x.done } : x)))} label={`Concluir ${e.name}`} color="good" />
              <h3 className="font-semibold text-[15px]">{e.name}</h3>
            </div>
            <div className="grid grid-cols-[1fr_1fr_1fr] gap-2 text-[10px] uppercase tracking-wider text-faint mb-1.5 px-1"><span>Série</span><span>Kg</span><span>Reps</span></div>
            {e.sets.map((s, k) => (
              <div key={k} className="grid grid-cols-[1fr_1fr_1fr] gap-2 items-center py-1 px-1 rounded-lg odd:bg-raised/40">
                <span className="font-bold text-[15px]">{k + 1}</span>
                <input className="bg-transparent h-9 w-full text-[15px] outline-none focus:border-b focus:border-ink tabular-nums" inputMode="decimal" aria-label={`Kg série ${k + 1} de ${e.name}`} defaultValue={String(s.kg)} onBlur={(ev) => setVal(i, k, "kg", ev.target.value)} />
                <input className="bg-transparent h-9 w-full text-[15px] outline-none focus:border-b focus:border-ink tabular-nums" inputMode="numeric" aria-label={`Reps série ${k + 1} de ${e.name}`} defaultValue={String(s.reps)} onBlur={(ev) => setVal(i, k, "reps", ev.target.value)} />
              </div>
            ))}
          </section>
        ))}
      </div>
      <div className="fixed left-0 right-0 bottom-[76px] z-30 px-4 pointer-events-none">
        <button className="btn-primary w-full max-w-[640px] mx-auto flex pointer-events-auto !h-14 !rounded-2xl shadow-2xl" onClick={finish}>Finalizar treino</button>
      </div>
      {clock && <Stopwatch onClose={() => setClock(false)} />}
    </div>
  );
}

function Stopwatch({ onClose }: { onClose: () => void }) {
  const [ms, setMs] = useState(0);
  const [running, setRunning] = useState(true);
  const base = useRef({ acc: 0, t0: Date.now() });
  useEffect(() => {
    if (!running) return;
    base.current.t0 = Date.now();
    const id = setInterval(() => setMs(base.current.acc + Date.now() - base.current.t0), 40);
    return () => { clearInterval(id); base.current.acc += Date.now() - base.current.t0; };
  }, [running]);
  const reset = () => { base.current = { acc: 0, t0: Date.now() }; setMs(0); };
  const t = Math.floor(ms / 1000), mm = String(Math.floor(t / 60)).padStart(2, "0"), ss = String(t % 60).padStart(2, "0"), cs = String(Math.floor((ms % 1000) / 10)).padStart(2, "0");
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[60] bg-bg/[0.98] backdrop-blur flex flex-col items-center justify-center animate-fade" role="dialog" aria-label="Cronômetro">
      <button className="absolute top-5 right-5 h-10 w-10 rounded-full hover:bg-raised flex items-center justify-center" aria-label="Fechar cronômetro" onClick={onClose}><X size={22} /></button>
      <div className="label tracking-[0.3em] mb-8">CRONÔMETRO</div>
      <div className="h-[230px] w-[230px] rounded-full border border-line flex items-center justify-center">
        <div className="font-mono text-[44px] leading-none tabular-nums" aria-live="off"><span aria-label="tempo">{mm}:{ss}</span><span className="text-[22px] text-mute">.{cs}</span></div>
      </div>
      <div className="flex items-center gap-5 mt-12">
        <button className="h-14 w-14 rounded-full border border-line flex items-center justify-center text-mute hover:text-ink" aria-label="Zerar" onClick={reset}><RotateCcw size={20} /></button>
        <button className="h-[72px] w-[72px] rounded-full bg-raised flex items-center justify-center" aria-label={running ? "Pausar" : "Continuar"} onClick={() => setRunning((r) => !r)}>{running ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" />}</button>
      </div>
    </div>,
    document.body
  );
}
