import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { ArrowRight, ChevronLeft, ChevronRight, Flame, Lock, Target, CheckSquare, Wallet } from "lucide-react";
import { Bar, ChartTip, Check, Chip, Empty, Ring, Section, Segmented, Stat, tone } from "../components/ui";
import { useSettings, useStore } from "../lib/store";
import { toggleHabit, toggleTask } from "../lib/actions";
import { PRIORITY_ORDER, dailySeries, dayStreak, earnedXp, expenseByCategory, goalProgress, habitsDue, monthSummary, scheduledHabits, totalBalance } from "../lib/logic";
import { MONTHS, WEEKDAYS_ABBR, addDays, daysBetween, fromKey, monthKey, relDay, todayKey, weekStart } from "../lib/dates";
import { greeting, money, moneyShort } from "../lib/format";

const PIE = ["accent", "info", "violet", "warn", "good", "bad"];
const mon = (k: string) => { const m = MONTHS[fromKey(k).getMonth()].slice(0, 3); return m[0].toUpperCase() + m.slice(1); };
function weekLabel(ws: string) {
  const we = addDays(ws, 6), a = fromKey(ws), b = fromKey(we);
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${mon(we)}` : `${a.getDate()} ${mon(ws)}–${b.getDate()} ${mon(we)}`;
}

export default function Dashboard() {
  const s = useStore((x) => x);
  const set = useSettings();
  const today = todayKey();
  const ym = monthKey(today);
  const [mode, setMode] = useState<"hoje" | "semana">("semana");
  const [offset, setOffset] = useState(0); // semanas para trás
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById("header-slot")), []);

  const d = useMemo(() => {
    const due = habitsDue(s.habits, today);
    const done = new Set(s.habitLogs.map((l) => `${l.habitId}|${l.date}`));
    const habitsDone = due.filter((h) => done.has(`${h.id}|${today}`)).length;
    const remaining = scheduledHabits(s.habits, today).filter((h) => !done.has(`${h.id}|${today}`)).length;
    const streak = dayStreak(s.habits, s.habitLogs, today);
    const todayTasks = s.tasks.filter((t) => (!t.done && t.due && t.due <= today) || (t.done && t.doneAt === today));
    const tasksDone = todayTasks.filter((t) => t.done).length;
    const pendingTasks = s.tasks.filter((t) => !t.done).length;
    const activeGoals = s.goals.filter((g) => !g.completedAt);
    const sum = monthSummary(s.transactions, ym);
    const cats = expenseByCategory(s.transactions, ym);
    const meals = s.meals.filter((m) => m.date === today);
    const nut = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.protein, c: a.c + m.carbs, f: a.f + m.fat }), { kcal: 0, p: 0, c: 0, f: 0 });
    const trend = dailySeries(s, today, 14).map((x) => ({ ...x, label: `${fromKey(x.date).getDate()}/${fromKey(x.date).getMonth() + 1}` }));
    return { due, done, habitsDone, remaining, streak, todayTasks, tasksDone, pendingTasks, activeGoals, sum, cats, nut, trend };
  }, [s, today, ym]);

  const ws = addDays(weekStart(today), -7 * offset);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const perDay = days.map((date) => {
    const due = date > today ? [] : habitsDue(s.habits, date);
    // no futuro mostramos o que está previsto, mas sem contagem
    const planned = habitsDue(s.habits, date);
    const done = planned.filter((h) => d.done.has(`${h.id}|${date}`)).length;
    return { date, planned, done, pct: due.length ? Math.round((done / due.length) * 100) : 0 };
  });
  const todayIdx = days.indexOf(today);
  const tasksList = [...d.todayTasks].sort((a, b) => Number(a.done) - Number(b.done) || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]).slice(0, 6);
  const todayHabits = d.due;

  // grade semanal: começa mostrando o dia de hoje como segunda coluna visível
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el || mode !== "semana") return;
    const col = el.firstElementChild as HTMLElement | null;
    const target = offset === 0 && todayIdx > 0 ? Math.max(0, todayIdx - 1) : 0;
    const id = requestAnimationFrame(() => { el.scrollLeft = col ? col.offsetWidth * target : 0; });
    return () => cancelAnimationFrame(id);
  }, [mode, offset, todayIdx]);

  const dateObj = fromKey(today);
  const hasHabits = s.habits.some((h) => !h.archived);
  const ringPct = todayHabits.length ? (d.habitsDone / todayHabits.length) * 100 : 0;

  const Tick = ({ x, y, payload }: any) => {
    const i = payload.index as number;
    return <text x={x} y={y + 12} textAnchor="middle" style={{ fontSize: 10, letterSpacing: ".08em", fontWeight: i === todayIdx ? 800 : 500, fill: i === todayIdx ? "rgb(var(--ink))" : "rgb(var(--faint))" }}>{WEEKDAYS_ABBR[fromKey(days[i]).getDay()].toUpperCase()}</text>;
  };
  const Dot = (p: any) => (p.index === todayIdx && todayIdx >= 0 ? <circle key="td" cx={p.cx} cy={p.cy} r={4.5} fill="rgb(var(--ink))" /> : <g key={p.index} />);

  return (
    <div className="grid gap-y-5 items-start">
      {/* ========== Coluna principal: hábitos (tela de referência) ========== */}
      <div className="space-y-5 min-w-0">
        {slot && createPortal(<h1 className="label !tracking-[0.2em] truncate">{greeting()}{set.name ? `, ${set.name.split(" ")[0]}` : ""}</h1>, slot)}

        <section className="flex flex-col items-center text-center animate-rise" aria-label="Sequência e progresso de hoje">
          <Ring value={ringPct} size={236} stroke={5} label={`${Math.round(ringPct)}% dos hábitos de hoje`} track={false}>
            <div>
              <div className="text-[92px] font-extrabold leading-none tabular-nums tracking-tight">{d.streak}</div>
              <div className="mt-2 text-[13px] tracking-[0.32em] text-mute font-medium">{d.streak === 1 ? "DIA" : "DIAS"}</div>
            </div>
          </Ring>
          <h2 className="mt-7 text-[17px] font-extrabold tracking-wide uppercase">{todayHabits.length ? `Hoje: ${d.habitsDone}/${todayHabits.length} hábitos` : "Hoje: sem hábitos"}</h2>
          <p className="text-[13px] text-mute mt-1.5">{!todayHabits.length ? "Crie um hábito para começar a sequência." : d.remaining > 0 ? `Se faltar ${d.remaining}, zera.` : "Sequência garantida hoje."}</p>
          <p className="text-[14px] italic text-mute mt-5">“Sem conforto. Sem desculpas. Execute o dia.”</p>
        </section>

        <div className="flex justify-center animate-rise">
          <Segmented value={mode} onChange={setMode} className="w-[200px] [&>button]:flex-1" options={[{ value: "hoje", label: "Hoje" }, { value: "semana", label: "Semana" }]} />
        </div>

        {mode === "semana" && (
          <div className="flex items-center justify-between px-1 animate-rise">
            <button aria-label="Semana anterior" className="h-8 w-8 flex items-center justify-center text-mute hover:text-ink" onClick={() => setOffset(offset + 1)}><ChevronLeft size={18} /></button>
            <span className="text-[15px] font-bold">{weekLabel(ws)}</span>
            <button aria-label="Próxima semana" disabled={offset === 0} className="h-8 w-8 flex items-center justify-center text-mute hover:text-ink disabled:opacity-25" onClick={() => setOffset(Math.max(0, offset - 1))}><ChevronRight size={18} /></button>
          </div>
        )}

        <section className="card p-4 animate-rise" aria-label={mode === "hoje" ? "Hábitos de hoje" : "Hábitos da semana"}>
          {!hasHabits ? (
            <Empty icon="🔥" title="Nenhum hábito para hoje" text="Crie seu primeiro hábito e comece a sequência." action={<Link className="btn-primary" to="/habitos">Criar hábito</Link>} />
          ) : mode === "hoje" ? (
            todayHabits.length === 0 ? <p className="text-center text-sm text-mute py-6">Nenhum hábito para hoje.</p> : (
              <ul className="stagger divide-y divide-line">
                {todayHabits.map((h) => {
                  const done = d.done.has(`${h.id}|${today}`);
                  return (
                    <li key={h.id} className="flex items-center gap-3 py-3">
                      <Check checked={done} color="accent" size={22} label={`${done ? "Desmarcar" : "Concluir"} ${h.name}`} onChange={() => toggleHabit(h.id)} />
                      <span className="text-lg" aria-hidden>{h.icon}</span>
                      <span className={`text-[15px] ${done ? "line-through text-mute decoration-faint" : "font-medium"}`}>{h.name}</span>
                    </li>
                  );
                })}
              </ul>
            )
          ) : (
            <>
              <p className="text-center text-[10.5px] text-faint mb-3">Arraste para o lado para ver a semana</p>
              <div ref={scroller} className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-1">
                {perDay.map((p, i) => {
                  const isToday = p.date === today, past = p.date < today, future = p.date > today;
                  const dn = fromKey(p.date);
                  return (
                    <div key={p.date} className="snap-start shrink-0 w-[47%] lg:w-[14.2857%] px-2 lg:px-1" data-day={p.date}>
                      <div className="text-center pb-2.5 border-b" style={{ borderColor: isToday ? "rgb(var(--warn))" : "rgb(var(--line))" }}>
                        <div className="text-[11px] font-bold tracking-[0.14em] uppercase" style={{ color: isToday ? "rgb(var(--warn))" : "rgb(var(--mute))" }}>{WEEKDAYS_ABBR[dn.getDay()]}</div>
                        <div className={`text-[24px] font-extrabold leading-tight tabular-nums ${isToday ? "" : "text-mute"}`}>{dn.getDate()}</div>
                        <div className="text-[10.5px] text-faint tabular-nums">{future ? "—" : `${p.done}/${p.planned.length}`}</div>
                      </div>
                      <ul className={`mt-3 space-y-1 ${past || future ? "opacity-55" : ""}`}>
                        {p.planned.length === 0 && <li className="text-[12px] text-faint py-2 text-center">Sem hábitos</li>}
                        {p.planned.map((h) => {
                          const done = d.done.has(`${h.id}|${p.date}`);
                          const lbl = `${h.name} em ${WEEKDAYS_ABBR[dn.getDay()]} ${dn.getDate()}`;
                          return (
                            <li key={h.id} className="flex items-center gap-2 h-8">
                              <Check checked={done} size={18} disabled={!isToday} label={isToday ? `${done ? "Desmarcar" : "Concluir"} ${h.name}` : `${lbl}: ${done ? "feito" : "pendente"}`} onChange={() => toggleHabit(h.id)} />
                              <span className="text-[13px]" aria-hidden>{h.icon}</span>
                              <span className={`text-[13px] truncate ${done ? "line-through text-mute" : isToday ? "font-medium" : ""}`}>{h.name}</span>
                            </li>
                          );
                        })}
                      </ul>
                      {past && <div className="mt-3 text-[10.5px] text-faint flex items-center gap-1 justify-center opacity-70"><Lock size={9} />Encerrado</div>}
                      {isToday && i === todayIdx && null}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <section className="card p-5 animate-rise" aria-label="Desempenho da semana">
          <h2 className="title-caps">Desempenho</h2>
          <div className="h-[128px] mt-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={perDay} margin={{ top: 12, right: 14, left: 14, bottom: 0 }}>
                <defs><linearGradient id="gPerf" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="rgb(255,255,255)" stopOpacity={0.28} /><stop offset="100%" stopColor="rgb(255,255,255)" stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={<Tick />} interval={0} />
                <YAxis hide domain={[0, 100]} />
                <Tooltip content={<ChartTip fmt={(v: number) => `${v}%`} />} cursor={false} />
                <Area type="monotone" dataKey="pct" name="Hábitos" stroke="rgb(var(--ink))" strokeWidth={2} fill="url(#gPerf)" dot={Dot} activeDot={false} baseValue={0} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* ========== Coluna secundária: o restante do resumo da vida ========== */}
      <div className="space-y-5 min-w-0">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Hábitos hoje" value={`${d.habitsDone}/${todayHabits.length}`} sub="concluídos" icon={<Flame size={17} />} />
          <Stat label="Tarefas pendentes" value={d.pendingTasks} sub={`${d.todayTasks.filter((t) => !t.done).length} para hoje`} icon={<CheckSquare size={17} />} />
          <Stat label="Metas ativas" value={d.activeGoals.length} sub={`${s.goals.filter((g) => g.completedAt).length} concluídas`} icon={<Target size={17} />} />
          <Stat label="Saldo do mês" value={<span className={d.sum.balance < 0 ? "text-bad" : ""}>{money(d.sum.balance, set.currency)}</span>} sub={`Total: ${money(totalBalance(s.transactions), set.currency)}`} icon={<Wallet size={17} />} />
        </div>

        <Section title="Tarefas de hoje" action={<Link to="/tarefas" className="text-xs font-semibold text-mute hover:text-ink flex items-center gap-1">Ver todas <ArrowRight size={12} /></Link>}>
          {tasksList.length === 0 ? <Empty icon="✨" title="Dia livre" text="Nenhuma tarefa vence hoje." action={<Link className="btn-primary" to="/tarefas">Adicionar tarefa</Link>} /> : (
            <ul className="stagger divide-y divide-line">
              {tasksList.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <Check checked={t.done} color={t.priority === "high" ? "bad" : t.priority === "med" ? "warn" : "accent"} label={`${t.done ? "Reabrir" : "Concluir"} ${t.title}`} onChange={() => toggleTask(t.id)} />
                  <span className={`flex-1 min-w-0 truncate text-[14px] ${t.done ? "text-mute line-through decoration-faint" : "font-medium"}`}>{t.title}</span>
                  {!t.done && t.due < today && <Chip color="bad">Atrasada</Chip>}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Metas em andamento" action={<Link to="/metas" className="text-xs font-semibold text-mute hover:text-ink flex items-center gap-1">Ver <ArrowRight size={12} /></Link>}>
          {d.activeGoals.length === 0 ? <Empty icon="🎯" title="Sem metas ativas" action={<Link className="btn-primary" to="/metas">Criar meta</Link>} /> : (
            <ul className="space-y-4">
              {d.activeGoals.slice(0, 4).map((g) => {
                const p = goalProgress(g);
                return (
                  <li key={g.id}>
                    <div className="flex items-center justify-between text-sm mb-2"><span className="font-medium truncate pr-2">{g.title}</span><span className="font-bold tabular-nums">{p}%</span></div>
                    <Bar value={p} />
                    {g.deadline && <div className="text-[11px] text-faint mt-1.5">Prazo: {relDay(g.deadline)}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <div className="grid sm:grid-cols-2 gap-5">
          <Section title="Finanças do mês" action={<Link to="/financas" className="text-xs font-semibold text-mute hover:text-ink flex items-center gap-1">Ver <ArrowRight size={12} /></Link>}>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div><div className="label">Receitas</div><div className="font-bold text-good tabular-nums mt-1 text-[15px]">{money(d.sum.income, set.currency)}</div></div>
              <div><div className="label">Despesas</div><div className="font-bold text-bad tabular-nums mt-1 text-[15px]">{money(d.sum.expense, set.currency)}</div></div>
            </div>
            {d.cats.length === 0 ? <p className="text-sm text-mute py-6 text-center">Sem despesas neste mês.</p> : (
              <div className="flex items-center gap-3">
                <div className="h-[110px] w-[110px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={d.cats} dataKey="value" nameKey="name" innerRadius={32} outerRadius={52} paddingAngle={2} stroke="none">{d.cats.map((_, i) => <Cell key={i} fill={tone(PIE[i % PIE.length])} />)}</Pie><Tooltip content={<ChartTip fmt={(v: number) => money(v, set.currency)} />} /></PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="text-xs space-y-1.5 min-w-0 flex-1">
                  {d.cats.slice(0, 4).map((c, i) => <li key={c.name} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full shrink-0" style={{ background: tone(PIE[i % PIE.length]) }} /><span className="truncate text-mute">{c.name}</span><b className="ml-auto tabular-nums">{moneyShort(c.value)}</b></li>)}
                </ul>
              </div>
            )}
          </Section>
          <Section title="Alimentação hoje" action={<Link to="/alimentacao" className="text-xs font-semibold text-mute hover:text-ink flex items-center gap-1">Ver <ArrowRight size={12} /></Link>}>
            <div className="flex items-center gap-4">
              <Ring value={set.kcalGoal ? (d.nut.kcal / set.kcalGoal) * 100 : 0} size={96} stroke={6} color={d.nut.kcal > set.kcalGoal ? "bad" : "accent"}>
                <div><div className="font-extrabold text-lg tabular-nums leading-none">{Math.round(d.nut.kcal)}</div><div className="text-[10px] text-faint mt-0.5">/ {set.kcalGoal} kcal</div></div>
              </Ring>
              <div className="flex-1 space-y-2.5">
                <Macro label="Proteína" v={d.nut.p} goal={set.proteinGoal} color="info" />
                <Macro label="Carbo" v={d.nut.c} goal={set.carbsGoal} color="warn" />
                <Macro label="Gordura" v={d.nut.f} goal={set.fatGoal} color="bad" />
              </div>
            </div>
          </Section>
        </div>

        <Section title="Produtividade · 14 dias">
          <div className="h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.trend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs><linearGradient id="gA" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="rgb(255,255,255)" stopOpacity={0.22} /><stop offset="100%" stopColor="rgb(255,255,255)" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} interval={1} />
                <YAxis axisLine={false} tickLine={false} domain={[0, 100]} ticks={[0, 50, 100]} />
                <Tooltip content={<ChartTip fmt={(v: number) => `${v}%`} />} />
                <Area type="monotone" dataKey="rate" name="Hábitos" stroke="rgb(var(--ink))" strokeWidth={2} fill="url(#gA)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Section>
      </div>
    </div>
  );
}

function Macro({ label, v, goal, color }: { label: string; v: number; goal: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1.5"><span className="text-mute">{label}</span><span className="tabular-nums"><b>{Math.round(v)}</b><span className="text-faint">/{goal}g</span></span></div>
      <Bar value={goal ? (v / goal) * 100 : 0} color={color} />
    </div>
  );
}
void daysBetween; void earnedXp;
