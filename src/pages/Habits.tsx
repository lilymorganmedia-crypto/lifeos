import { useMemo, useState } from "react";
import { Bell, Flame, Pencil, Plus, Trash2 } from "lucide-react";
import { Bar, Check, Chip, Empty, Field, PageHeader, Ring, Section, Segmented, Sheet, Stat, TONES, confirmDialog, toast, tone } from "../components/ui";
import { MonthCalendar } from "../components/Calendar";
import { useStore } from "../lib/store";
import { deleteHabit, saveHabit, toggleHabit } from "../lib/actions";
import { doneSetOf, freqLabel, habitRate, habitStreak, habitsDue, isScheduled, weekCount } from "../lib/logic";
import { WEEKDAYS_ABBR, WEEKDAYS_SHORT, addDays, fmtDateLong, monthKey, todayKey } from "../lib/dates";
import type { Habit } from "../lib/types";

const EMOJIS = ["🔥", "🏋️", "📚", "💧", "🧘", "⏰", "🚫", "🏃", "🥗", "😴", "✍️", "🎯", "💊", "🧹", "🎸", "🌞"];
const blank = (): Omit<Habit, "id" | "createdAt"> => ({ name: "", icon: "🔥", color: "accent", freq: "daily", days: [1, 2, 3, 4, 5], timesPerWeek: 3, reminder: "" });

export default function Habits() {
  const allHabits = useStore((s) => s.habits);
  const habits = useMemo(() => allHabits.filter((h) => !h.archived), [allHabits]);
  const logs = useStore((s) => s.habitLogs);
  const [form, setForm] = useState<(Omit<Habit, "id" | "createdAt"> & { id?: string }) | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const today = todayKey();

  const rows = useMemo(() => habits.map((h) => {
    const done = doneSetOf(logs, h.id);
    return { h, done, streak: habitStreak(h, done, today), rate30: habitRate(h, done, addDays(today, -29), today), wk: weekCount(done, today) };
  }), [habits, logs, today]);
  const due = habitsDue(habits, today);
  const doneToday = due.filter((h) => logs.some((l) => l.habitId === h.id && l.date === today)).length;
  const bestCurrent = rows.reduce((a, r) => Math.max(a, r.streak.unit === "dias" ? r.streak.current : 0), 0);
  const avg = rows.length ? Math.round((rows.reduce((a, r) => a + r.rate30, 0) / rows.length) * 100) : 0;
  const detailRow = rows.find((r) => r.h.id === detail);

  const submit = () => {
    if (!form || !form.name.trim()) return toast("Dê um nome ao hábito", "⚠️");
    if (form.freq === "weekdays" && form.days.length === 0) return toast("Escolha ao menos um dia", "⚠️");
    saveHabit({ ...form, name: form.name.trim() });
    toast(form.id ? "Hábito atualizado" : "Hábito criado", "✅");
    setForm(null);
  };

  return (
    <div>
      <PageHeader title="Hábitos" sub="Consistência é o que separa quem fala de quem faz." action={<button className="btn-primary" onClick={() => setForm(blank())}><Plus size={18} />Novo hábito</button>} />
      <div className="grid grid-cols-3 gap-3 mb-5">
        <Stat label="Hoje" value={`${doneToday}/${due.length}`} color="accent" />
        <Stat label="Sequência" value={<>{bestCurrent}<span className="text-sm text-mute"> d</span></>} color="warn" icon={<Flame size={16} />} />
        <Stat label="Taxa 30 dias" value={`${avg}%`} color="good" />
      </div>
      {rows.length === 0 ? (
        <div className="card"><Empty icon="🔥" title="Nenhum hábito ainda" text="Crie quantos hábitos quiser, com frequência e lembrete personalizados." action={<button className="btn-primary" onClick={() => setForm(blank())}><Plus size={18} />Criar primeiro hábito</button>} /></div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {rows.map(({ h, done, streak, rate30, wk }) => {
            const isDone = done.has(today);
            const scheduled = h.freq === "weekly" || isScheduled(h, today);
            return (
              <li key={h.id} className="card p-4 animate-rise">
                <div className="flex items-center gap-3">
                  <Check checked={isDone} color={h.color} size={34} label={`${isDone ? "Desmarcar" : "Concluir"} ${h.name}`} onChange={() => { const ok = toggleHabit(h.id); if (ok) toast("+10 XP", "⚡"); }} />
                  <button className="flex-1 min-w-0 text-left" onClick={() => setDetail(h.id)} aria-label={`Abrir detalhes de ${h.name}`}>
                    <div className="flex items-center gap-2"><span className="text-xl" aria-hidden>{h.icon}</span><span className="font-semibold truncate">{h.name}</span></div>
                    <div className="text-xs text-mute mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>{freqLabel(h)}</span>
                      {h.reminder && <span className="flex items-center gap-1"><Bell size={11} />{h.reminder}</span>}
                      {!scheduled && <Chip>Descanso hoje</Chip>}
                    </div>
                  </button>
                  <Chip color={streak.current > 0 ? "warn" : undefined}><Flame size={12} />{streak.current} {streak.unit === "dias" ? "d" : "sem"}</Chip>
                </div>
                <div className="flex gap-1.5 mt-3">
                  {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => (
                    <button key={d} onClick={() => { toggleHabit(h.id, d); }} aria-label={`${h.name} em ${fmtDateLong(d)}: ${done.has(d) ? "feito" : "pendente"}`}
                      className="flex-1 h-8 rounded-lg text-[10px] font-semibold border transition active:scale-95"
                      style={done.has(d) ? { background: tone(h.color), color: "rgb(var(--accent-ink))", borderColor: tone(h.color) } : { background: "rgb(var(--raised))", color: "rgb(var(--faint))", borderColor: "rgb(var(--line))", opacity: h.freq !== "weekly" && !isScheduled(h, d) ? 0.4 : 1 }}>
                      {WEEKDAYS_SHORT[new Date(d + "T12:00:00").getDay()]}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 mt-3">
                  <Bar value={rate30 * 100} color={h.color} h={6} />
                  <span className="text-xs text-mute tabular-nums whitespace-nowrap">{Math.round(rate30 * 100)}% · 30d</span>
                </div>
                {h.freq === "weekly" && <div className="text-xs text-mute mt-2">Esta semana: <b className="text-ink">{wk}/{h.timesPerWeek}</b></div>}
              </li>
            );
          })}
        </ul>
      )}

      {/* Formulário */}
      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar hábito" : "Novo hábito"}
        footer={<><button className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button><button className="btn-primary" onClick={submit}>Salvar</button></>}>
        {form && (
          <>
            <Field label="Nome"><input className="input" placeholder="Ex.: Ler 20 páginas" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            <Field label="Ícone" group>
              <div className="flex flex-wrap gap-2">{EMOJIS.map((e) => <button key={e} type="button" aria-label={`Ícone ${e}`} aria-pressed={form.icon === e} onClick={() => setForm({ ...form, icon: e })} className={`h-10 w-10 rounded-xl text-xl border ${form.icon === e ? "border-accent bg-accent/15" : "border-line bg-raised"}`}>{e}</button>)}</div>
            </Field>
            <Field label="Cor" group>
              <div className="flex gap-2">{TONES.map((c) => <button key={c} type="button" aria-label={`Cor ${c}`} aria-pressed={form.color === c} onClick={() => setForm({ ...form, color: c })} className={`h-8 w-8 rounded-full border-2 ${form.color === c ? "border-ink" : "border-transparent"}`} style={{ background: tone(c) }} />)}</div>
            </Field>
            <Field label="Frequência" group>
              <Segmented value={form.freq} onChange={(v) => setForm({ ...form, freq: v })} options={[{ value: "daily", label: "Diário" }, { value: "weekdays", label: "Dias da semana" }, { value: "weekly", label: "X por semana" }]} />
            </Field>
            {form.freq === "weekdays" && (
              <div className="flex gap-1.5">{WEEKDAYS_ABBR.map((n, i) => { const on = form.days.includes(i); return <button key={i} type="button" aria-pressed={on} onClick={() => setForm({ ...form, days: on ? form.days.filter((x) => x !== i) : [...form.days, i] })} className={`flex-1 h-10 rounded-lg text-xs font-semibold border ${on ? "bg-accent text-accent-ink border-accent" : "bg-raised border-line text-mute"}`}>{n}</button>; })}</div>
            )}
            {form.freq === "weekly" && (
              <Field label="Vezes por semana"><input className="input" type="number" min={1} max={7} value={form.timesPerWeek} onChange={(e) => setForm({ ...form, timesPerWeek: Math.max(1, Math.min(7, Number(e.target.value) || 1)) })} /></Field>
            )}
            <Field label="Lembrete (opcional)" hint="Notifica enquanto o app estiver aberto ou instalado. Ative em Configurações."><input className="input" type="time" value={form.reminder} onChange={(e) => setForm({ ...form, reminder: e.target.value })} /></Field>
          </>
        )}
      </Sheet>

      {/* Detalhe */}
      <HabitDetail row={detailRow} onClose={() => setDetail(null)} onEdit={(h) => { setDetail(null); setForm({ ...h }); }} />
    </div>
  );
}

function HabitDetail({ row, onClose, onEdit }: { row?: { h: Habit; done: Set<string>; streak: ReturnType<typeof habitStreak> }; onClose: () => void; onEdit: (h: Habit) => void }) {
  const [ym, setYm] = useState(monthKey(todayKey()));
  const today = todayKey();
  if (!row) return <Sheet open={false} onClose={onClose} title="" children={null} />;
  const { h, done, streak } = row;
  const total = done.size;
  const r7 = habitRate(h, done, addDays(today, -6), today), r30 = habitRate(h, done, addDays(today, -29), today), r90 = habitRate(h, done, addDays(today, -89), today);
  const history = [...done].sort().reverse().slice(0, 12);
  return (
    <Sheet open onClose={onClose} title={`${h.icon} ${h.name}`}
      footer={<><button className="btn-danger" onClick={async () => { if (await confirmDialog(`Excluir "${h.name}" e todo o histórico?`)) { deleteHabit(h.id); onClose(); toast("Hábito excluído"); } }}><Trash2 size={16} />Excluir</button><button className="btn-ghost" onClick={() => onEdit(h)}><Pencil size={16} />Editar</button></>}>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="card p-3"><div className="label">Atual</div><div className="font-display text-xl font-bold mt-1">{streak.current}<span className="text-xs text-mute"> {streak.unit}</span></div></div>
        <div className="card p-3"><div className="label">Recorde</div><div className="font-display text-xl font-bold mt-1">{streak.best}<span className="text-xs text-mute"> {streak.unit}</span></div></div>
        <div className="card p-3"><div className="label">Total</div><div className="font-display text-xl font-bold mt-1">{total}</div></div>
      </div>
      <div className="flex items-center justify-around">
        {[["7 dias", r7], ["30 dias", r30], ["90 dias", r90]].map(([l, v]) => (
          <div key={l as string} className="text-center"><Ring value={(v as number) * 100} size={64} stroke={7} color={h.color}><span className="text-xs font-bold tabular-nums">{Math.round((v as number) * 100)}%</span></Ring><div className="text-[11px] text-mute mt-1">{l as string}</div></div>
        ))}
      </div>
      <div>
        <div className="label mb-2">Calendário de consistência</div>
        <MonthCalendar ym={ym} onChange={setYm} onDay={(d) => d <= today && toggleHabit(h.id, d)}
          cell={(d) => done.has(d) ? { style: { background: tone(h.color), color: "rgb(var(--accent-ink))" }, className: "", label: `${d}: feito` } : { className: `bg-raised ${d > today || (h.freq !== "weekly" && !isScheduled(h, d)) ? "text-faint/50" : "text-mute"}`, label: `${d}: pendente` }} />
        <p className="text-[11px] text-faint mt-2">Toque em um dia para marcar ou desmarcar.</p>
      </div>
      <div>
        <div className="label mb-2">Histórico recente</div>
        {history.length === 0 ? <p className="text-sm text-mute">Sem registros ainda.</p> : <ul className="text-sm divide-y divide-line">{history.map((d) => <li key={d} className="py-2 flex justify-between"><span>{fmtDateLong(d)}</span><span className="text-good">✓ Concluído</span></li>)}</ul>}
      </div>
    </Sheet>
  );
}
