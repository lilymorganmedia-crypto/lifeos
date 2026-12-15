import type { Collections, Goal, Habit, HabitLog, Priority, Task, Transaction } from "./types";
import { addDays, daysBetween, dow, fromKey, monthKey, rangeDays, toKey, weekStart } from "./dates";

// ============ HÁBITOS ============
export function isScheduled(h: Habit, date: string): boolean {
  if (h.freq === "daily") return true;
  if (h.freq === "weekdays") return h.days.includes(dow(date));
  return false; // weekly: sem dia fixo
}
export const doneSetOf = (logs: HabitLog[], habitId: string) => new Set(logs.filter((l) => l.habitId === habitId).map((l) => l.date));

export interface Streak { current: number; best: number; unit: "dias" | "semanas" }

export function habitStreak(h: Habit, done: Set<string>, today: string): Streak {
  if (h.freq === "weekly") return weeklyStreak(h, done, today);
  const first = [...done].sort()[0];
  const start = first && first < h.createdAt ? first : h.createdAt;
  let best = 0, run = 0;
  for (let d = start; d <= today; d = addDays(d, 1)) {
    if (!isScheduled(h, d)) continue;
    if (done.has(d)) { run++; best = Math.max(best, run); }
    else if (d !== today) run = 0;
  }
  // atual: de hoje para trás; hoje pendente não quebra
  let current = 0;
  for (let d = today, guard = 0; d >= start && guard < 4000; d = addDays(d, -1), guard++) {
    if (!isScheduled(h, d)) continue;
    if (done.has(d)) current++;
    else if (d === today) continue;
    else break;
  }
  return { current, best: Math.max(best, current), unit: "dias" };
}
function weeklyStreak(h: Habit, done: Set<string>, today: string): Streak {
  const counts = new Map<string, number>();
  for (const d of done) counts.set(weekStart(d), (counts.get(weekStart(d)) ?? 0) + 1);
  const thisWeek = weekStart(today);
  const first = weekStart([...done].sort()[0] ?? h.createdAt) < weekStart(h.createdAt) ? weekStart([...done].sort()[0]) : weekStart(h.createdAt);
  let best = 0, run = 0;
  for (let w = first; w <= thisWeek; w = addDays(w, 7)) {
    if ((counts.get(w) ?? 0) >= h.timesPerWeek) { run++; best = Math.max(best, run); }
    else if (w !== thisWeek) run = 0;
  }
  let current = 0;
  for (let w = thisWeek, guard = 0; w >= first && guard < 600; w = addDays(w, -7), guard++) {
    if ((counts.get(w) ?? 0) >= h.timesPerWeek) current++;
    else if (w === thisWeek) continue;
    else break;
  }
  return { current, best: Math.max(best, current), unit: "semanas" };
}
/** Taxa de cumprimento (0–1) no intervalo [from, to] */
export function habitRate(h: Habit, done: Set<string>, from: string, to: string): number {
  const start = from < h.createdAt ? h.createdAt : from;
  if (start > to) return 0;
  if (h.freq === "weekly") {
    const days = daysBetween(start, to) + 1;
    let c = 0;
    for (let d = start; d <= to; d = addDays(d, 1)) if (done.has(d)) c++;
    return Math.min(1, c / Math.max(1, (h.timesPerWeek * days) / 7));
  }
  let sched = 0, ok = 0;
  for (let d = start; d <= to; d = addDays(d, 1)) {
    if (!isScheduled(h, d)) continue;
    sched++;
    if (done.has(d)) ok++;
  }
  return sched ? ok / sched : 0;
}
export function weekCount(done: Set<string>, date: string) {
  const ws = weekStart(date);
  let c = 0;
  for (let i = 0; i < 7; i++) if (done.has(addDays(ws, i))) c++;
  return c;
}
/** Hábitos devidos em `date` (semanais aparecem sempre) */
export function habitsDue(habits: Habit[], date: string) {
  return habits.filter((h) => !h.archived && h.createdAt <= date && (h.freq === "weekly" || isScheduled(h, date)));
}
export function freqLabel(h: Habit): string {
  if (h.freq === "daily") return "Todos os dias";
  if (h.freq === "weekly") return `${h.timesPerWeek}x por semana`;
  const names = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  return [...h.days].sort().map((d) => names[d]).join(" · ");
}

// ============ METAS ============
export function goalProgress(g: Goal): number {
  if (!g.steps.length) return Math.max(0, Math.min(100, Math.round(g.manualProgress)));
  const parts = g.steps.map((s) => (s.subs.length ? s.subs.filter((x) => x.done).length / s.subs.length : s.done ? 1 : 0));
  return Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100);
}
export const TERM_LABEL = { short: "Curto prazo", medium: "Médio prazo", long: "Longo prazo" } as const;

// ============ TAREFAS ============
export const PRIORITY_LABEL: Record<Priority, string> = { low: "Baixa", med: "Média", high: "Alta" };
export const PRIORITY_XP: Record<Priority, number> = { low: 10, med: 20, high: 30 };
export function nextDue(base: string, r: Task["recurrence"]): string {
  if (r === "daily") return addDays(base, 1);
  if (r === "weekly") return addDays(base, 7);
  if (r === "monthly") {
    const d = fromKey(base);
    const day = d.getDate();
    const n = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
    n.setDate(Math.min(day, last));
    return toKey(n);
  }
  return base;
}
export const isOverdue = (t: Task, today: string) => !t.done && !!t.due && t.due < today;

// ============ FINANÇAS ============
export function monthSummary(tx: Transaction[], ym: string) {
  let income = 0, expense = 0;
  for (const t of tx) {
    if (monthKey(t.date) !== ym) continue;
    if (t.type === "income") income += t.amount; else expense += t.amount;
  }
  return { income, expense, balance: round2(income - expense) };
}
export const totalBalance = (tx: Transaction[]) => round2(tx.reduce((a, t) => a + (t.type === "income" ? t.amount : -t.amount), 0));
export function expenseByCategory(tx: Transaction[], ym: string) {
  const m = new Map<string, number>();
  for (const t of tx) if (t.type === "expense" && monthKey(t.date) === ym) m.set(t.category, round2((m.get(t.category) ?? 0) + t.amount));
  return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const INCOME_CATS = ["Salário", "Freelance", "Investimentos", "Presente", "Outros"];
export const EXPENSE_CATS = ["Moradia", "Alimentação", "Transporte", "Saúde", "Lazer", "Educação", "Compras", "Assinaturas", "Outros"];

// ============ GAMIFICAÇÃO ============
export const xpForLevel = (lvl: number) => 60 * (lvl - 1) ** 2;
export const levelFromXp = (xp: number) => Math.floor(Math.sqrt(Math.max(0, xp) / 60)) + 1;
export function levelInfo(xp: number) {
  const level = levelFromXp(xp);
  const base = xpForLevel(level), next = xpForLevel(level + 1);
  return { level, base, next, pct: Math.round(((xp - base) / (next - base)) * 100), into: xp - base, need: next - base };
}
export const LEVEL_TITLES = ["Iniciante", "Aprendiz", "Constante", "Focado", "Disciplinado", "Imparável", "Mestre", "Lenda", "Titã", "Ícone"];
export const levelTitle = (l: number) => LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.floor((l - 1) / 2))];
export const earnedXp = (c: Collections) => c.xpLog.filter((x) => x.amount > 0).reduce((a, x) => a + x.amount, 0);
export const spentXp = (c: Collections) => -c.xpLog.filter((x) => x.amount < 0).reduce((a, x) => a + x.amount, 0);

export interface Badge { id: string; icon: string; title: string; desc: string; tier: "bronze" | "prata" | "ouro"; test: (c: Collections, ctx: BadgeCtx) => boolean; progress?: (c: Collections, ctx: BadgeCtx) => [number, number] }
export interface BadgeCtx { bestStreak: number; level: number; perfectDays: number }

export function bestStreakOverall(c: Collections, today: string) {
  let best = 0;
  for (const h of c.habits) best = Math.max(best, habitStreak(h, doneSetOf(c.habitLogs, h.id), today).best);
  return best;
}
export function perfectDays(c: Collections) {
  const act = c.habits.filter((h) => !h.archived && h.freq !== "weekly");
  if (act.length < 3) return 0;
  const byDate = new Map<string, Set<string>>();
  for (const l of c.habitLogs) { if (!byDate.has(l.date)) byDate.set(l.date, new Set()); byDate.get(l.date)!.add(l.habitId); }
  let n = 0;
  for (const [d, set] of byDate) {
    const due = act.filter((h) => h.createdAt <= d && isScheduled(h, d));
    if (due.length >= 3 && due.every((h) => set.has(h.id))) n++;
  }
  return n;
}
const doneTasks = (c: Collections) => c.tasks.filter((t) => t.done).length;
const mealDays = (c: Collections) => new Set(c.meals.map((m) => m.date)).size;

export const BADGES: Badge[] = [
  { id: "first", icon: "🌱", title: "Primeiro passo", desc: "Conclua seu primeiro hábito", tier: "bronze", test: (c) => c.habitLogs.length >= 1, progress: (c) => [Math.min(1, c.habitLogs.length), 1] },
  { id: "streak7", icon: "🔥", title: "Semana de fogo", desc: "7 dias seguidos em um hábito", tier: "bronze", test: (_, x) => x.bestStreak >= 7, progress: (_, x) => [Math.min(7, x.bestStreak), 7] },
  { id: "streak30", icon: "⚡", title: "Trinta sem parar", desc: "30 dias seguidos em um hábito", tier: "prata", test: (_, x) => x.bestStreak >= 30, progress: (_, x) => [Math.min(30, x.bestStreak), 30] },
  { id: "streak100", icon: "💎", title: "Centurião", desc: "100 dias seguidos em um hábito", tier: "ouro", test: (_, x) => x.bestStreak >= 100, progress: (_, x) => [Math.min(100, x.bestStreak), 100] },
  { id: "habits100", icon: "✅", title: "Cem check-ins", desc: "100 hábitos concluídos no total", tier: "prata", test: (c) => c.habitLogs.length >= 100, progress: (c) => [Math.min(100, c.habitLogs.length), 100] },
  { id: "perfect", icon: "🎯", title: "Dia perfeito", desc: "Complete todos os hábitos do dia (mín. 3 hábitos)", tier: "bronze", test: (_, x) => x.perfectDays >= 1, progress: (_, x) => [Math.min(1, x.perfectDays), 1] },
  { id: "tasks10", icon: "📋", title: "Executor", desc: "10 tarefas concluídas", tier: "bronze", test: (c) => doneTasks(c) >= 10, progress: (c) => [Math.min(10, doneTasks(c)), 10] },
  { id: "tasks50", icon: "🏗️", title: "Máquina de produzir", desc: "50 tarefas concluídas", tier: "prata", test: (c) => doneTasks(c) >= 50, progress: (c) => [Math.min(50, doneTasks(c)), 50] },
  { id: "goal1", icon: "🏁", title: "Meta batida", desc: "Conclua sua primeira meta", tier: "prata", test: (c) => c.goals.some((g) => g.completedAt), progress: (c) => [Math.min(1, c.goals.filter((g) => g.completedAt).length), 1] },
  { id: "goal5", icon: "🏆", title: "Realizador", desc: "Conclua 5 metas", tier: "ouro", test: (c) => c.goals.filter((g) => g.completedAt).length >= 5, progress: (c) => [Math.min(5, c.goals.filter((g) => g.completedAt).length), 5] },
  { id: "fin10", icon: "💰", title: "Finanças em dia", desc: "Registre 10 lançamentos financeiros", tier: "bronze", test: (c) => c.transactions.length >= 10, progress: (c) => [Math.min(10, c.transactions.length), 10] },
  { id: "saver", icon: "🏦", title: "Poupador", desc: "Complete uma meta financeira", tier: "prata", test: (c) => c.finGoals.some((f) => f.target > 0 && f.saved >= f.target), progress: (c) => [Math.min(1, c.finGoals.filter((f) => f.target > 0 && f.saved >= f.target).length), 1] },
  { id: "meal7", icon: "🥗", title: "Prato cheio de dados", desc: "Registre refeições em 7 dias diferentes", tier: "bronze", test: (c) => mealDays(c) >= 7, progress: (c) => [Math.min(7, mealDays(c)), 7] },
  { id: "lvl5", icon: "⭐", title: "Nível 5", desc: "Alcance o nível 5", tier: "prata", test: (_, x) => x.level >= 5, progress: (_, x) => [Math.min(5, x.level), 5] },
  { id: "lvl10", icon: "👑", title: "Nível 10", desc: "Alcance o nível 10", tier: "ouro", test: (_, x) => x.level >= 10, progress: (_, x) => [Math.min(10, x.level), 10] },
];
export function badgeCtx(c: Collections, today: string): BadgeCtx {
  return { bestStreak: bestStreakOverall(c, today), level: levelFromXp(earnedXp(c)), perfectDays: perfectDays(c) };
}

export interface Challenge { id: string; icon: string; title: string; desc: string; target: number; xp: number; value: number; claimed: boolean; claimId: string }
export function weeklyChallenges(c: Collections, today: string): Challenge[] {
  const ws = weekStart(today), we = addDays(ws, 6);
  const inWeek = (d: string) => d >= ws && d <= we;
  const habits = c.habitLogs.filter((l) => inWeek(l.date)).length;
  const tasks = c.tasks.filter((t) => t.done && t.doneAt && inWeek(t.doneAt)).length;
  const mealD = new Set(c.meals.filter((m) => inWeek(m.date)).map((m) => m.date)).size;
  const tx = c.transactions.filter((t) => inWeek(t.date)).length;
  const steps = c.xpLog.filter((x) => inWeek(x.date) && x.ref.startsWith("step:")).length;
  const mk = (key: string, icon: string, title: string, desc: string, target: number, xp: number, value: number): Challenge => {
    const claimId = `${key}:${ws}`;
    return { id: key, icon, title, desc, target, xp, value, claimId, claimed: c.claims.some((x) => x.id === claimId) };
  };
  return [
    mk("ch-habits", "🔥", "Semana de ferro", "Conclua 25 hábitos nesta semana", 25, 100, habits),
    mk("ch-tasks", "🧱", "Zerando a fila", "Conclua 10 tarefas nesta semana", 10, 80, tasks),
    mk("ch-meals", "🍽️", "Foco nutricional", "Registre refeições em 5 dias", 5, 60, mealD),
    mk("ch-fin", "💸", "Olho no dinheiro", "Registre 5 lançamentos financeiros", 5, 40, tx),
    mk("ch-steps", "🪜", "Passo a passo", "Conclua 3 etapas de metas", 3, 60, steps),
  ];
}

// ============ SÉRIES PARA GRÁFICOS ============
export function dailySeries(c: Collections, end: string, n: number) {
  return rangeDays(end, n).map((d) => {
    const due = habitsDue(c.habits, d);
    const done = due.filter((h) => c.habitLogs.some((l) => l.habitId === h.id && l.date === d)).length;
    const tasks = c.tasks.filter((t) => t.done && t.doneAt === d).length;
    const xp = c.xpLog.filter((x) => x.date === d && x.amount > 0).reduce((a, x) => a + x.amount, 0);
    return { date: d, habitsDue: due.length, habitsDone: done, rate: due.length ? Math.round((done / due.length) * 100) : 0, tasks, xp };
  });
}
export const PRIORITY_ORDER: Record<Priority, number> = { high: 0, med: 1, low: 2 };

// ============ SEQUÊNCIA GERAL DO DIA (anel do Início) ============
/** Hábitos com dia fixo (diários / dias da semana) previstos em `date`. Os "X por semana" não entram: não têm dia obrigatório. */
export const scheduledHabits = (habits: Habit[], date: string) => habits.filter((h) => !h.archived && h.createdAt <= date && h.freq !== "weekly" && isScheduled(h, date));

/**
 * Dias seguidos em que TODOS os hábitos com dia fixo foram concluídos.
 * Dias sem hábito previsto não quebram nem contam; o dia de hoje ainda incompleto não quebra a sequência.
 */
export function dayStreak(habits: Habit[], logs: HabitLog[], today: string): number {
  const active = habits.filter((h) => !h.archived);
  if (!active.length) return 0;
  const minCreated = active.reduce((m, h) => (h.createdAt < m ? h.createdAt : m), active[0].createdAt);
  const byDate = new Map<string, Set<string>>();
  for (const l of logs) { if (!byDate.has(l.date)) byDate.set(l.date, new Set()); byDate.get(l.date)!.add(l.habitId); }
  let n = 0;
  for (let d = today, guard = 0; d >= minCreated && guard < 1500; d = addDays(d, -1), guard++) {
    const due = scheduledHabits(habits, d);
    if (!due.length) continue;
    const done = byDate.get(d);
    if (done && due.every((h) => done.has(h.id))) n++;
    else if (d !== today) break;
  }
  return n;
}

// ---------- gasto diário estimado (Mifflin-St Jeor) ----------
export const ACTIVITY_LEVELS = [
  { value: "1.2", label: "Sedentário" }, { value: "1.375", label: "Leve" }, { value: "1.55", label: "Moderado" },
  { value: "1.725", label: "Muito ativo" }, { value: "1.9", label: "Extremamente ativo" },
];
/** BMR (metabolismo basal) e TDEE (gasto diário) estimados; null se faltar algum dado válido. */
export function estimateTdee(sex: "m" | "f", age: number, heightCm: number, weightKg: number, factor: number) {
  if (!(age > 0 && heightCm > 0 && weightKg > 0 && factor > 0)) return null;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "m" ? 5 : -161);
  return { bmr: Math.round(bmr), tdee: Math.round(bmr * factor) };
}
