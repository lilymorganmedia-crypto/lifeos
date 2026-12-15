import { useMemo, useState } from "react";
import { Area, AreaChart, Bar as RBar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Bar, ChartTip, Empty, PageHeader, Section, Segmented, Stat, tone } from "../components/ui";
import { useStore } from "../lib/store";
import { dailySeries, doneSetOf, earnedXp, habitRate, habitStreak, monthSummary } from "../lib/logic";
import { MONTHS, addDays, fmtDateShort, monthKey, shiftMonth, todayKey, weekStart, daysInMonth } from "../lib/dates";

type Mode = "day" | "week" | "month";
interface Bucket { label: string; from: string; to: string }

export function buildBuckets(mode: Mode, today: string): Bucket[] {
  if (mode === "day") return Array.from({ length: 14 }, (_, i) => { const d = addDays(today, i - 13); return { label: fmtDateShort(d), from: d, to: d }; });
  if (mode === "week") return Array.from({ length: 12 }, (_, i) => { const f = addDays(weekStart(today), (i - 11) * 7); return { label: fmtDateShort(f), from: f, to: addDays(f, 6) }; });
  return Array.from({ length: 6 }, (_, i) => { const ym = shiftMonth(monthKey(today), i - 5); return { label: MONTHS[Number(ym.slice(5)) - 1].slice(0, 3), from: `${ym}-01`, to: `${ym}-${String(daysInMonth(ym)).padStart(2, "0")}` }; });
}

export default function Stats() {
  const s = useStore((x) => x);
  const [mode, setMode] = useState<Mode>("week");
  const today = todayKey();

  const data = useMemo(() => {
    const buckets = buildBuckets(mode, today);
    const first = buckets[0].from, last = buckets[buckets.length - 1].to > today ? today : buckets[buckets.length - 1].to;
    const days = dailySeries(s, last, Math.round((new Date(last + "T12:00:00").getTime() - new Date(first + "T12:00:00").getTime()) / 86400000) + 1);
    const rows = buckets.map((b) => {
      const ds = days.filter((d) => d.date >= b.from && d.date <= b.to);
      const due = ds.reduce((a, d) => a + d.habitsDue, 0), done = ds.reduce((a, d) => a + d.habitsDone, 0);
      return {
        label: b.label, Hábitos: due ? Math.round((done / due) * 100) : 0, Tarefas: ds.reduce((a, d) => a + d.tasks, 0), XP: ds.reduce((a, d) => a + d.xp, 0),
        Metas: s.goals.filter((g) => g.completedAt && g.completedAt >= b.from && g.completedAt <= b.to).length,
        Saldo: monthSummary(s.transactions, b.from.slice(0, 7)).balance, due, done,
      };
    });
    const totalDue = rows.reduce((a, r) => a + r.due, 0), totalDone = rows.reduce((a, r) => a + r.done, 0);
    const perHabit = s.habits.filter((h) => !h.archived).map((h) => {
      const set = doneSetOf(s.habitLogs, h.id);
      return { h, rate: habitRate(h, set, first, last), streak: habitStreak(h, set, today), total: set.size };
    }).sort((a, b) => b.rate - a.rate);
    return { rows, perHabit, rate: totalDue ? Math.round((totalDone / totalDue) * 100) : 0, tasks: rows.reduce((a, r) => a + r.Tarefas, 0), xp: rows.reduce((a, r) => a + r.XP, 0), goals: rows.reduce((a, r) => a + r.Metas, 0) };
  }, [s, mode, today]);

  const gen = { habitsLogged: s.habitLogs.length, tasksDone: s.tasks.filter((t) => t.done).length, goalsDone: s.goals.filter((g) => g.completedAt).length, meals: s.meals.length, tx: s.transactions.length, xp: earnedXp(s) };
  const hasData = s.habitLogs.length + s.tasks.length + s.goals.length > 0;
  const label = mode === "day" ? "14 dias" : mode === "week" ? "12 semanas" : "6 meses";
  const axis = { axisLine: false, tickLine: false } as const;

  return (
    <div className="space-y-5">
      <PageHeader title="Estatísticas" sub={`Evolução nos últimos ${label}.`} />
      <Segmented value={mode} onChange={setMode} full className="mb-5" options={[{ value: "day", label: "Diário" }, { value: "week", label: "Semanal" }, { value: "month", label: "Mensal" }]} />
      {!hasData ? <div className="card"><Empty icon="📈" title="Ainda sem dados" text="Registre hábitos, tarefas e metas para ver sua evolução aqui." /></div> : (<>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Cumprimento de hábitos" value={`${data.rate}%`} color="accent" sub={`no período`} />
          <Stat label="Tarefas concluídas" value={data.tasks} color="info" />
          <Stat label="Metas concluídas" value={data.goals} color="violet" />
          <Stat label="XP ganho" value={data.xp} color="warn" />
        </div>
        <div className="grid lg:grid-cols-2 gap-4">
          <Section title="Hábitos · % de cumprimento">
            <div className="h-[210px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.rows} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><defs><linearGradient id="sa" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={tone("accent")} stopOpacity={0.35} /><stop offset="100%" stopColor={tone("accent")} stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} /><XAxis dataKey="label" {...axis} interval="preserveStartEnd" /><YAxis {...axis} domain={[0, 100]} ticks={[0, 50, 100]} /><Tooltip content={<ChartTip fmt={(v: number) => `${v}%`} />} /><Area type="monotone" dataKey="Hábitos" stroke={tone("accent")} strokeWidth={2.5} fill="url(#sa)" /></AreaChart></ResponsiveContainer></div>
          </Section>
          <Section title="Produtividade · tarefas concluídas">
            <div className="h-[210px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.rows} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid vertical={false} /><XAxis dataKey="label" {...axis} interval="preserveStartEnd" /><YAxis {...axis} allowDecimals={false} /><Tooltip content={<ChartTip />} cursor={{ fill: "rgb(var(--raised))" }} /><RBar dataKey="Tarefas" fill={tone("info")} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
          </Section>
          <Section title="XP ganho">
            <div className="h-[210px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.rows} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid vertical={false} /><XAxis dataKey="label" {...axis} interval="preserveStartEnd" /><YAxis {...axis} /><Tooltip content={<ChartTip />} /><Line type="monotone" dataKey="XP" stroke={tone("warn")} strokeWidth={2.5} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
          </Section>
          <Section title="Metas concluídas">
            <div className="h-[210px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.rows} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid vertical={false} /><XAxis dataKey="label" {...axis} interval="preserveStartEnd" /><YAxis {...axis} allowDecimals={false} /><Tooltip content={<ChartTip />} cursor={{ fill: "rgb(var(--raised))" }} /><RBar dataKey="Metas" fill={tone("violet")} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
          </Section>
        </div>
        <Section title="Evolução por hábito">
          {data.perHabit.length === 0 ? <p className="text-sm text-mute">Sem hábitos.</p> : (
            <ul className="space-y-4">{data.perHabit.map(({ h, rate, streak, total }) => (
              <li key={h.id}><div className="flex items-center justify-between text-sm mb-1.5"><span className="font-medium">{h.icon} {h.name}</span><span className="text-xs text-mute tabular-nums">{Math.round(rate * 100)}% · 🔥 {streak.current} · recorde {streak.best} {streak.unit} · {total} check-ins</span></div><Bar value={rate * 100} color={h.color} /></li>
            ))}</ul>
          )}
        </Section>
        <Section title="Histórico geral">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
            {[["Check-ins de hábitos", gen.habitsLogged], ["Tarefas concluídas", gen.tasksDone], ["Metas concluídas", gen.goalsDone], ["Refeições registradas", gen.meals], ["Lançamentos financeiros", gen.tx], ["XP total", gen.xp]].map(([l, v]) => (
              <div key={l as string} className="rounded-xl bg-raised border border-line p-3"><div className="text-xs text-mute">{l as string}</div><div className="font-display text-xl font-bold mt-1 tabular-nums">{v as number}</div></div>
            ))}
          </div>
        </Section>
      </>)}
    </div>
  );
}
