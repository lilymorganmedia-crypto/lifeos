import { useMemo, useState } from "react";
import { CalendarDays, List, Plus, Repeat, Trash2, TriangleAlert } from "lucide-react";
import { Check, Chip, Empty, Field, PageHeader, Segmented, Sheet, Stat, confirmDialog, toast } from "../components/ui";
import { MonthCalendar } from "../components/Calendar";
import { useStore } from "../lib/store";
import { deleteTask, saveTask, toggleTask } from "../lib/actions";
import { PRIORITY_LABEL, PRIORITY_ORDER, isOverdue } from "../lib/logic";
import { fmtDateLong, monthKey, relDay, todayKey } from "../lib/dates";
import type { Priority, Recurrence, Task } from "../lib/types";

const CATS = ["Pessoal", "Trabalho", "Casa", "Saúde", "Estudos", "Carreira", "Finanças"];
const REC: { value: Recurrence; label: string }[] = [{ value: "none", label: "Não repete" }, { value: "daily", label: "Todo dia" }, { value: "weekly", label: "Toda semana" }, { value: "monthly", label: "Todo mês" }];
type Filter = "today" | "upcoming" | "overdue" | "all" | "done";
type Draft = Omit<Task, "id" | "createdAt" | "done"> & { id?: string };
const blank = (): Draft => ({ title: "", notes: "", due: todayKey(), priority: "med", category: "Pessoal", recurrence: "none" });
const prioColor = { high: "bad", med: "warn", low: "info" } as const;

export default function Tasks() {
  const tasks = useStore((s) => s.tasks);
  const [filter, setFilter] = useState<Filter>("today");
  const [view, setView] = useState<"list" | "cal">("list");
  const [cat, setCat] = useState("");
  const [form, setForm] = useState<Draft | null>(null);
  const [ym, setYm] = useState(monthKey(todayKey()));
  const [selDay, setSelDay] = useState(todayKey());
  const today = todayKey();

  const cats = useMemo(() => [...new Set([...CATS, ...tasks.map((t) => t.category)])].filter(Boolean), [tasks]);
  const counts = useMemo(() => ({
    today: tasks.filter((t) => !t.done && t.due && t.due <= today).length,
    overdue: tasks.filter((t) => isOverdue(t, today)).length,
    pending: tasks.filter((t) => !t.done).length,
    done: tasks.filter((t) => t.done).length,
    doneToday: tasks.filter((t) => t.done && t.doneAt === today).length,
  }), [tasks, today]);

  const list = useMemo(() => {
    let l = tasks.filter((t) => !cat || t.category === cat);
    if (filter === "today") l = l.filter((t) => (!t.done && t.due && t.due <= today) || (t.done && t.doneAt === today));
    if (filter === "upcoming") l = l.filter((t) => !t.done && (!t.due || t.due > today));
    if (filter === "overdue") l = l.filter((t) => isOverdue(t, today));
    if (filter === "done") l = l.filter((t) => t.done);
    const sorter = filter === "done" ? (a: Task, b: Task) => (b.doneAt ?? "").localeCompare(a.doneAt ?? "") : (a: Task, b: Task) => Number(a.done) - Number(b.done) || (a.due || "9999").localeCompare(b.due || "9999") || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    return [...l].sort(sorter);
  }, [tasks, filter, cat, today]);

  const submit = () => {
    if (!form || !form.title.trim()) return toast("Dê um título à tarefa", "⚠️");
    saveTask({ ...form, title: form.title.trim() });
    toast(form.id ? "Tarefa atualizada" : "Tarefa criada", "✅");
    setForm(null);
  };

  const Item = ({ t }: { t: Task }) => (
    <li className="card p-3.5 flex items-center gap-3 animate-rise">
      <Check checked={t.done} color={prioColor[t.priority]} label={`${t.done ? "Reabrir" : "Concluir"} ${t.title}`} onChange={() => { toggleTask(t.id); if (!t.done) toast("Tarefa concluída", "⚡"); }} />
      <button className="flex-1 min-w-0 text-left" onClick={() => setForm({ ...t })} aria-label={`Editar ${t.title}`}>
        <div className={`font-medium truncate ${t.done ? "line-through text-mute decoration-faint" : ""}`}>{t.title}</div>
        <div className="flex items-center gap-1.5 flex-wrap mt-1">
          <Chip color={prioColor[t.priority]}>{PRIORITY_LABEL[t.priority]}</Chip>
          <Chip>{t.category}</Chip>
          {t.due && <Chip color={isOverdue(t, today) ? "bad" : undefined}>{t.done && t.doneAt ? `Feita ${relDay(t.doneAt)}` : relDay(t.due)}</Chip>}
          {t.recurrence !== "none" && <Chip><Repeat size={10} />{REC.find((r) => r.value === t.recurrence)?.label}</Chip>}
        </div>
      </button>
    </li>
  );

  const dayTasks = tasks.filter((t) => t.due === selDay).sort((a, b) => Number(a.done) - Number(b.done) || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

  return (
    <div>
      <PageHeader title="Tarefas" sub={`${counts.pending} pendentes · ${counts.doneToday} concluídas hoje`} action={<button className="btn-primary" onClick={() => setForm(blank())}><Plus size={18} />Nova</button>} />
      <div className="grid grid-cols-3 gap-3 mb-5">
        <Stat label="Para hoje" value={counts.today} color="info" />
        <Stat label="Atrasadas" value={<span className={counts.overdue ? "text-bad" : ""}>{counts.overdue}</span>} color="bad" />
        <Stat label="Concluídas" value={counts.done} color="good" />
      </div>
      <div className="flex items-center justify-between gap-3 mb-3 overflow-x-auto pb-1">
        <Segmented value={filter} onChange={(f) => { setFilter(f); setView("list"); }} options={[{ value: "today", label: "Hoje" }, { value: "upcoming", label: "Próximas" }, { value: "overdue", label: "Atrasadas" }, { value: "all", label: "Todas" }, { value: "done", label: "Histórico" }]} />
        <Segmented value={view} onChange={setView} options={[{ value: "list", label: "Lista" }, { value: "cal", label: "Calendário" }]} />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-3 -mx-1 px-1">
        <button className={`chip shrink-0 ${!cat ? "!bg-accent !text-accent-ink !border-accent" : ""}`} onClick={() => setCat("")}>Todas categorias</button>
        {cats.map((c) => <button key={c} className={`chip shrink-0 ${cat === c ? "!bg-accent !text-accent-ink !border-accent" : ""}`} onClick={() => setCat(cat === c ? "" : c)}>{c}</button>)}
      </div>

      {view === "list" ? (
        list.length === 0 ? <div className="card"><Empty icon={filter === "done" ? "📜" : "✨"} title={filter === "done" ? "Nenhuma tarefa concluída ainda" : "Nada por aqui"} text={filter === "today" ? "Sem tarefas para hoje. Aproveite ou adicione uma nova." : undefined} action={<button className="btn-primary" onClick={() => setForm(blank())}><Plus size={18} />Adicionar tarefa</button>} /></div>
          : filter === "today" && !cat ? (
            <div className="space-y-6">
              {[
                { key: "hoje", title: "Hoje", items: list.filter((t) => !t.done && t.due === today) },
                { key: "venc", title: "Vencidas", warn: true, items: list.filter((t) => !t.done && !!t.due && t.due < today) },
                { key: "done", title: "Concluídas (hoje)", items: list.filter((t) => t.done) },
              ].filter((g) => g.items.length).map((g) => (
                <section key={g.key} aria-label={g.title}>
                  <h2 className="title-caps mb-2.5 flex items-center gap-1.5">{g.warn && <TriangleAlert size={13} />}{g.title}</h2>
                  <ul className="space-y-2.5">{g.items.map((t) => <Item key={t.id} t={t} />)}</ul>
                </section>
              ))}
            </div>
          ) : <ul className="space-y-2.5">{list.map((t) => <Item key={t.id} t={t} />)}</ul>
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="card p-4">
            <MonthCalendar ym={ym} onChange={setYm} selected={selDay} onDay={setSelDay} cell={(d) => {
              const ts = tasks.filter((t) => t.due === d); const pend = ts.filter((t) => !t.done).length;
              return { label: `${d}: ${ts.length} tarefas`, className: ts.length ? (pend ? "bg-info/15 text-ink" : "bg-good/15 text-ink") : "bg-raised text-mute", content: ts.length ? <span className="absolute bottom-1 text-[9px] font-bold text-mute">{ts.length}</span> : null };
            }} />
          </div>
          <div>
            <div className="label mb-2 flex items-center gap-2"><CalendarDays size={14} />{fmtDateLong(selDay)}</div>
            {dayTasks.length === 0 ? <div className="card"><Empty icon="📅" title="Sem tarefas neste dia" action={<button className="btn-ghost" onClick={() => setForm({ ...blank(), due: selDay })}><Plus size={16} />Adicionar</button>} /></div> : <ul className="space-y-2.5">{dayTasks.map((t) => <Item key={t.id} t={t} />)}</ul>}
          </div>
        </div>
      )}

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar tarefa" : "Nova tarefa"}
        footer={<>
          {form?.id && <button className="btn-danger mr-auto" onClick={async () => { if (await confirmDialog("Excluir esta tarefa?")) { deleteTask(form.id!); setForm(null); toast("Tarefa excluída"); } }}><Trash2 size={16} />Excluir</button>}
          <button className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button><button className="btn-primary" onClick={submit}>Salvar</button></>}>
        {form && (<>
          <Field label="Título"><input className="input" placeholder="O que precisa ser feito?" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && submit()} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Prazo"><input className="input" type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></Field>
            <Field label="Prioridade"><select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}><option value="high">Alta (+30 XP)</option><option value="med">Média (+20 XP)</option><option value="low">Baixa (+10 XP)</option></select></Field>
            <Field label="Categoria"><input className="input" list="cats" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /><datalist id="cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></Field>
            <Field label="Recorrência"><select className="input" value={form.recurrence} onChange={(e) => setForm({ ...form, recurrence: e.target.value as Recurrence })}>{REC.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></Field>
          </div>
          <Field label="Notas"><textarea className="input" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          {form.recurrence !== "none" && <p className="text-xs text-mute flex items-center gap-1.5"><List size={12} />Ao concluir, a próxima ocorrência é criada automaticamente.</p>}
        </>)}
      </Sheet>
    </div>
  );
}
