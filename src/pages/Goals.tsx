import { useState } from "react";
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarDays, ImagePlus, Pencil, Plus, Trash2, X } from "lucide-react";
import { ChartTip, Check, Chip, Empty, Field, PageHeader, Quote, Ring, Segmented, Sheet, confirmDialog, toast, tone } from "../components/ui";
import { ImagePicker } from "../components/ImagePicker";
import { uid, update, useStore } from "../lib/store";
import { deleteGoal, saveGoal, syncGoal, toggleStep, toggleSub } from "../lib/actions";
import { TERM_LABEL, goalProgress } from "../lib/logic";
import { MONTHS, daysBetween, fmtDateShort, fromKey, todayKey } from "../lib/dates";
import type { Goal } from "../lib/types";

type Tab = "active" | "done";
type Term = Goal["term"] | "all";
const termColor = { short: "good", medium: "info", long: "violet" } as const;
type Form = { id?: string; title: string; description: string; term: Goal["term"]; deadline: string; image: string };
const untilLabel = (k: string) => { const d = fromKey(k); return `até ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3).toUpperCase()}`; };

function GoalCard({ g, onOpen }: { g: Goal; onOpen: () => void }) {
  const today = todayKey();
  const p = goalProgress(g);
  const left = g.deadline ? daysBetween(today, g.deadline) : null;
  const img = !!g.image;
  const txt = img ? "text-white" : "text-ink";
  const sub = img ? "text-white/65" : "text-mute";
  return (
    <button onClick={onOpen} aria-label={`Abrir meta ${g.title}`} className="relative block w-full aspect-[7/10] rounded-2xl overflow-hidden border border-line bg-surface text-left hover:border-faint transition animate-rise">
      {img ? <img src={g.image} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <div className="absolute inset-0 flex items-center justify-center text-faint/70"><ImagePlus size={26} strokeWidth={1.5} /></div>}
      {img && <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/0" />}
      <span className={`absolute top-3 left-3 px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider border ${img ? "bg-black/55 text-white/85 border-white/15 backdrop-blur" : "bg-raised text-mute border-line"}`}>{TERM_LABEL[g.term].replace(" prazo", "")}</span>
      <div className="absolute inset-x-0 bottom-0 p-3.5">
        <div className={`text-[16px] font-extrabold leading-tight ${txt}`}>{g.title}</div>
        {g.deadline && <div className={`flex items-center gap-1.5 text-[11px] mt-1 ${sub}`}><CalendarDays size={11} />{untilLabel(g.deadline)}</div>}
        <div className="mt-3 h-[3px] rounded-full overflow-hidden" style={{ background: img ? "rgba(255,255,255,.22)" : "rgb(var(--ink) / .1)" }}>
          <div className="h-full rounded-full" style={{ width: `${p}%`, background: img ? "#fff" : "rgb(var(--ink))", transition: "width .6s" }} />
        </div>
        <div className="flex items-end justify-between mt-2 gap-2 text-[11px]">
          <b className={`tabular-nums text-[13px] ${txt}`}>{p}%</b>
          <span className={sub}>{g.completedAt ? "Concluída" : left == null ? "" : left >= 0 ? `Faltam ${left} dia${left === 1 ? "" : "s"}` : `Venceu há ${-left} d`}</span>
        </div>
      </div>
    </button>
  );
}

export default function Goals() {
  const goals = useStore((s) => s.goals);
  const [tab, setTab] = useState<Tab>("active");
  const [term, setTerm] = useState<Term>("all");
  const [form, setForm] = useState<Form | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const blank = (t: Goal["term"] = "short"): Form => ({ title: "", description: "", term: t, deadline: "", image: "" });

  const list = goals.filter((g) => (tab === "active" ? !g.completedAt : !!g.completedAt) && (term === "all" || g.term === term))
    .sort((a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999"));
  const submit = () => {
    if (!form || !form.title.trim()) return toast("Dê um título à meta", "⚠️");
    const base = { title: form.title.trim(), description: form.description, term: form.term, deadline: form.deadline, image: form.image };
    if (form.id) saveGoal({ id: form.id, ...base });
    else { const id = saveGoal(base); setOpen(id); }
    toast(form.id ? "Meta atualizada" : "Meta criada", "🎯");
    setForm(null);
  };

  return (
    <div>
      <PageHeader title="Metas" sub="Alvo, prazo e progresso em um só lugar." action={<button className="btn-ghost !h-10 !px-3.5" onClick={() => setForm(blank(term === "all" ? "short" : term))}><Plus size={16} />Nova meta</button>} />
      <Quote>Quem divide a meta em passos, chega.</Quote>
      <Segmented value={tab} onChange={setTab} full className="mb-3" options={[{ value: "active", label: "Ativas" }, { value: "done", label: "Concluídas" }]} />
      <div className="flex gap-2 mb-4 overflow-x-auto no-scrollbar" role="group" aria-label="Filtrar por horizonte">
        {([["all", "Todas"], ["short", "Curto prazo"], ["medium", "Médio prazo"], ["long", "Longo prazo"]] as [Term, string][]).map(([v, l]) => (
          <button key={v} aria-pressed={term === v} onClick={() => setTerm(v)} className={`shrink-0 px-3.5 h-8 rounded-full text-[12px] font-semibold border transition ${term === v ? "bg-ink text-bg border-ink" : "bg-surface text-mute border-line hover:text-ink"}`}>{l}</button>
        ))}
      </div>
      {list.length === 0 ? <div className="card"><Empty icon="🎯" title={tab === "done" ? "Nenhuma meta concluída ainda" : "Nenhuma meta aqui"} text="Defina metas de curto, médio e longo prazo, com etapas e submetas." action={<button className="btn-primary" onClick={() => setForm(blank(term === "all" ? "short" : term))}><Plus size={18} />Criar meta</button>} /></div> : (
        <ul className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {list.map((g) => <li key={g.id}><GoalCard g={g} onOpen={() => setOpen(g.id)} /></li>)}
        </ul>
      )}

      <GoalDetail id={open} onClose={() => setOpen(null)} onEdit={(g) => { setOpen(null); setForm({ id: g.id, title: g.title, description: g.description, term: g.term, deadline: g.deadline, image: g.image ?? "" }); }} />

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar meta" : "Nova meta"}
        footer={<><button className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button><button className="btn-primary" onClick={submit}>Salvar</button></>}>
        {form && (<>
          <Field label="Título *"><input className="input" placeholder="Ex.: Correr 10 km" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
          <Field label="Horizonte *" group>
            <div className="flex gap-2 flex-wrap">
              {(["short", "medium", "long"] as const).map((t) => (
                <button key={t} type="button" aria-pressed={form.term === t} onClick={() => setForm({ ...form, term: t })}
                  className={`px-3.5 h-9 rounded-full text-[12px] font-bold uppercase tracking-wide border transition ${form.term === t ? "bg-accent text-accent-ink border-accent" : "bg-surface text-mute border-line hover:text-ink"}`}>{TERM_LABEL[t]}</button>
              ))}
            </div>
          </Field>
          <Field label="Imagem" group><ImagePicker value={form.image} onChange={(image) => setForm({ ...form, image })} /></Field>
          <Field label="Descrição"><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Prazo"><input className="input" type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></Field>
        </>)}
      </Sheet>
    </div>
  );
}

function GoalDetail({ id, onClose, onEdit }: { id: string | null; onClose: () => void; onEdit: (g: Goal) => void }) {
  const g = useStore((s) => s.goals.find((x) => x.id === id));
  const [newStep, setNewStep] = useState("");
  const [subFor, setSubFor] = useState<string | null>(null);
  const [newSub, setNewSub] = useState("");
  if (!g) return null;
  const p = goalProgress(g);
  const today = todayKey();
  const mutate = (steps: Goal["steps"]) => { update("goals", g.id, { steps }); syncGoal(g.id); };
  const addStep = () => { if (!newStep.trim()) return; mutate([...g.steps, { id: uid(), title: newStep.trim(), done: false, subs: [] }]); setNewStep(""); };
  const addSub = (sid: string) => { if (!newSub.trim()) return; mutate(g.steps.map((s) => s.id === sid ? { ...s, done: false, subs: [...s.subs, { id: uid(), title: newSub.trim(), done: false }] } : s)); setNewSub(""); setSubFor(null); };
  const hist = g.history.map((h) => ({ label: fmtDateShort(h.date), pct: h.pct }));
  const left = g.deadline ? daysBetween(today, g.deadline) : null;
  return (
    <Sheet open onClose={onClose} title={g.title}
      footer={<><button className="btn-danger mr-auto" onClick={async () => { if (await confirmDialog(`Excluir a meta "${g.title}"?`)) { deleteGoal(g.id); onClose(); toast("Meta excluída"); } }}><Trash2 size={16} />Excluir</button><button className="btn-ghost" onClick={() => onEdit(g)}><Pencil size={16} />Editar</button></>}>
      {g.image && <img src={g.image} alt="Capa da meta" className="w-full h-32 object-cover rounded-xl border border-line" />}
      {g.description && <p className="text-sm text-mute">{g.description}</p>}
      <div className="flex items-center gap-4">
        <Ring value={p} size={88} stroke={7} color={g.completedAt ? "good" : "accent"}><span className="text-xl font-extrabold tabular-nums">{p}%</span></Ring>
        <div className="space-y-1.5 text-sm">
          <Chip color={termColor[g.term]}>{TERM_LABEL[g.term]}</Chip>
          {g.deadline && <div className="text-mute">{left! >= 0 ? `Faltam ${left} dia${left === 1 ? "" : "s"}` : `Atrasada há ${-left!} dia${left === -1 ? "" : "s"}`} · {fmtDateShort(g.deadline)}</div>}
          {g.completedAt && <div className="text-good font-semibold">✓ Concluída em {fmtDateShort(g.completedAt)} · +100 XP</div>}
        </div>
      </div>

      {g.steps.length === 0 && (
        <Field label={`Progresso manual: ${g.manualProgress}%`} hint="Adicione etapas para que o progresso seja calculado automaticamente.">
          <input type="range" min={0} max={100} step={5} value={g.manualProgress} className="w-full accent-[rgb(var(--accent))]" aria-label="Progresso manual" onChange={(e) => { update("goals", g.id, { manualProgress: Number(e.target.value) }); syncGoal(g.id); }} />
        </Field>
      )}

      <div>
        <div className="label mb-2">Etapas e submetas</div>
        <ul className="space-y-2">
          {g.steps.map((s) => (
            <li key={s.id} className="rounded-xl bg-raised border border-line p-3">
              <div className="flex items-center gap-3">
                <Check checked={s.done} size={22} color="accent" label={`Etapa ${s.title}`} onChange={() => { toggleStep(g.id, s.id); }} />
                <span className={`flex-1 text-sm font-medium ${s.done ? "line-through text-mute" : ""}`}>{s.title}</span>
                <button className="text-xs text-mute hover:text-ink font-semibold" onClick={() => setSubFor(subFor === s.id ? null : s.id)}>+ sub</button>
                <button aria-label={`Remover etapa ${s.title}`} className="text-faint hover:text-bad" onClick={() => mutate(g.steps.filter((x) => x.id !== s.id))}><X size={16} /></button>
              </div>
              {s.subs.length > 0 && (
                <ul className="mt-2 ml-9 space-y-1.5">
                  {s.subs.map((sub) => (
                    <li key={sub.id} className="flex items-center gap-2.5">
                      <Check checked={sub.done} size={18} color="accent" label={`Submeta ${sub.title}`} onChange={() => toggleSub(g.id, s.id, sub.id)} />
                      <span className={`flex-1 text-sm ${sub.done ? "line-through text-mute" : ""}`}>{sub.title}</span>
                      <button aria-label={`Remover submeta ${sub.title}`} className="text-faint hover:text-bad" onClick={() => mutate(g.steps.map((x) => x.id === s.id ? { ...x, subs: x.subs.filter((y) => y.id !== sub.id), done: x.subs.filter((y) => y.id !== sub.id).length > 0 && x.subs.filter((y) => y.id !== sub.id).every((y) => y.done) } : x))}><X size={14} /></button>
                    </li>
                  ))}
                </ul>
              )}
              {subFor === s.id && (
                <div className="mt-2 ml-9 flex gap-2"><input className="input !h-9" placeholder="Nova submeta" value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addSub(s.id)} autoFocus /><button className="btn-primary !h-9 !px-3" onClick={() => addSub(s.id)}>Add</button></div>
              )}
            </li>
          ))}
        </ul>
        <div className="flex gap-2 mt-3"><input className="input" placeholder="Nova etapa" value={newStep} onChange={(e) => setNewStep(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addStep()} /><button className="btn-ghost !px-3.5" onClick={addStep} aria-label="Adicionar etapa"><Plus size={18} /></button></div>
      </div>

      {hist.length > 1 && (
        <div>
          <div className="label mb-2">Histórico de evolução</div>
          <div className="h-[150px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hist} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid vertical={false} /><XAxis dataKey="label" axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} axisLine={false} tickLine={false} ticks={[0, 50, 100]} />
                <Tooltip content={<ChartTip fmt={(v: number) => `${v}%`} />} />
                <Line type="monotone" dataKey="pct" name="Progresso" stroke={tone("accent")} strokeWidth={2.2} dot={{ r: 3, fill: "rgb(var(--ink))" }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </Sheet>
  );
}
