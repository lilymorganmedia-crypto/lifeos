import { add, getState, remove, removeWhere, uid, update } from "./store";
import { addDays, todayKey } from "./dates";
import { goalProgress, nextDue, PRIORITY_XP } from "./logic";
import type { Goal, Habit, Task } from "./types";

export function awardXp(amount: number, reason: string, ref: string, date = todayKey()) {
  if (getState().xpLog.some((x) => x.ref === ref && x.amount > 0)) return;
  add("xpLog", { id: `x_${ref}`, date, amount, reason, ref }); // id determinístico: o mesmo ato em 2 aparelhos não duplica
}
export const revokeXp = (ref: string) => removeWhere("xpLog", (x) => x.ref === ref && x.amount > 0);
const dailyCount = (prefix: string, date: string) => getState().xpLog.filter((x) => x.ref.startsWith(prefix) && x.date === date).length;

// ---------- hábitos ----------
export function toggleHabit(habitId: string, date = todayKey()) {
  const s = getState();
  const log = s.habitLogs.find((l) => l.habitId === habitId && l.date === date);
  const h = s.habits.find((x) => x.id === habitId);
  const ref = `habit:${habitId}:${date}`;
  if (log) {
    remove("habitLogs", log.id);
    revokeXp(ref);
    return false;
  }
  add("habitLogs", { id: `${habitId}_${date}`, habitId, date }); // id determinístico (sincronização)
  awardXp(10, `Hábito: ${h?.name ?? ""}`, ref, date);
  return true;
}
export function saveHabit(data: Omit<Habit, "id" | "createdAt"> & { id?: string }) {
  if (data.id) update("habits", data.id, data);
  else add("habits", { ...data, id: uid(), createdAt: todayKey() } as Habit);
}
export function deleteHabit(id: string) {
  removeWhere("habitLogs", (l) => l.habitId === id);
  removeWhere("xpLog", (x) => x.ref.startsWith(`habit:${id}:`));
  remove("habits", id);
}

// ---------- tarefas ----------
export function saveTask(data: Omit<Task, "id" | "createdAt" | "done"> & { id?: string }) {
  if (data.id) update("tasks", data.id, data);
  else add("tasks", { ...data, id: uid(), done: false, createdAt: todayKey() } as Task);
}
export function toggleTask(id: string) {
  const t = getState().tasks.find((x) => x.id === id);
  if (!t) return;
  const ref = `task:${id}`;
  if (t.done) {
    update("tasks", id, { done: false, doneAt: undefined });
    revokeXp(ref);
    return;
  }
  const today = todayKey();
  update("tasks", id, { done: true, doneAt: today });
  awardXp(PRIORITY_XP[t.priority], `Tarefa: ${t.title}`, ref, today);
  if (t.recurrence !== "none") {
    let due = nextDue(t.due || today, t.recurrence);
    while (due <= today) due = nextDue(due, t.recurrence); // não cria instâncias já vencidas
    const nid = `${t.id}~${due}`; // determinístico: 2 aparelhos concluindo a mesma tarefa geram a mesma próxima
    if (!getState().tasks.some((x) => x.id === nid)) add("tasks", { ...t, id: nid, done: false, doneAt: undefined, due, createdAt: today });
  }
}
export function deleteTask(id: string) {
  revokeXp(`task:${id}`);
  remove("tasks", id);
}

// ---------- metas ----------
/** Recalcula conclusão, histórico e XP da meta após qualquer mudança. */
export function syncGoal(id: string) {
  const g = getState().goals.find((x) => x.id === id);
  if (!g) return;
  const pct = goalProgress(g);
  const today = todayKey();
  const history = [...g.history];
  const last = history[history.length - 1];
  if (!last || last.pct !== pct) {
    if (last && last.date === today) history[history.length - 1] = { date: today, pct };
    else history.push({ date: today, pct });
  }
  const patch: Partial<Goal> = { history };
  if (pct >= 100 && !g.completedAt) {
    patch.completedAt = today;
    awardXp(100, `Meta concluída: ${g.title}`, `goal:${id}`, today);
  } else if (pct < 100 && g.completedAt) {
    patch.completedAt = undefined;
    revokeXp(`goal:${id}`);
  }
  update("goals", id, patch);
}
export function saveGoal(data: Partial<Goal> & { title: string }) {
  if (data.id) {
    update("goals", data.id, data);
    syncGoal(data.id);
    return data.id;
  }
  const id = uid();
  add("goals", {
    id, title: data.title, description: data.description ?? "", term: data.term ?? "short", deadline: data.deadline ?? "",
    steps: data.steps ?? [], manualProgress: data.manualProgress ?? 0, history: [{ date: todayKey(), pct: 0 }], createdAt: todayKey(),
    ...(data.image ? { image: data.image } : {}),
  });
  syncGoal(id);
  return id;
}
export function deleteGoal(id: string) {
  removeWhere("xpLog", (x) => x.ref === `goal:${id}` || x.ref.startsWith(`step:${id}:`));
  remove("goals", id);
}
export function toggleStep(goalId: string, stepId: string) {
  const g = getState().goals.find((x) => x.id === goalId);
  if (!g) return;
  const steps = g.steps.map((s) => {
    if (s.id !== stepId) return s;
    const done = !s.done;
    return { ...s, done, subs: s.subs.map((x) => ({ ...x, done })) };
  });
  const s = steps.find((x) => x.id === stepId)!;
  const ref = `step:${goalId}:${stepId}`;
  if (s.done) awardXp(15, `Etapa: ${s.title}`, ref); else revokeXp(ref);
  update("goals", goalId, { steps });
  syncGoal(goalId);
}
export function toggleSub(goalId: string, stepId: string, subId: string) {
  const g = getState().goals.find((x) => x.id === goalId);
  if (!g) return;
  const steps = g.steps.map((s) => {
    if (s.id !== stepId) return s;
    const subs = s.subs.map((x) => (x.id === subId ? { ...x, done: !x.done } : x));
    const done = subs.length > 0 && subs.every((x) => x.done);
    return { ...s, subs, done };
  });
  const s = steps.find((x) => x.id === stepId)!;
  const ref = `step:${goalId}:${stepId}`;
  if (s.done) awardXp(15, `Etapa: ${s.title}`, ref); else revokeXp(ref);
  update("goals", goalId, { steps });
  syncGoal(goalId);
}

// ---------- finanças / alimentação (XP limitado por dia para evitar abuso) ----------
export function awardFinanceXp(txId: string, date: string) {
  if (dailyCount("tx:", date) < 3) awardXp(3, "Lançamento financeiro", `tx:${txId}`, date);
}
export function awardMealXp(mealId: string, date: string) {
  if (dailyCount("meal:", date) < 4) awardXp(5, "Refeição registrada", `meal:${mealId}`, date);
}

// ---------- recompensas / desafios ----------
export function redeemReward(id: string): boolean {
  const s = getState();
  const r = s.rewards.find((x) => x.id === id);
  if (!r) return false;
  const balance = s.xpLog.reduce((a, x) => a + x.amount, 0);
  if (balance < r.cost) return false;
  const today = todayKey();
  add("xpLog", { id: uid(), date: today, amount: -r.cost, reason: `Resgate: ${r.title}`, ref: `spend:${id}:${Date.now()}` });
  update("rewards", id, { redeemed: [...r.redeemed, today] });
  return true;
}
export function claimChallenge(claimId: string, xp: number, title: string) {
  if (getState().claims.some((c) => c.id === claimId)) return;
  add("claims", { id: claimId, claimedAt: todayKey() });
  awardXp(xp, `Desafio: ${title}`, `claim:${claimId}`);
}

export { addDays };
