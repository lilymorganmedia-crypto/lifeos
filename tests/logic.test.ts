import { describe, expect, it } from "vitest";
import { addDays, weekStart, daysBetween, shiftMonth, daysInMonth } from "../src/lib/dates";
import { expenseByCategory, goalProgress, habitRate, habitStreak, levelFromXp, levelInfo, monthSummary, nextDue, totalBalance, xpForLevel, isScheduled, estimateTdee, dayStreak, weeklyChallenges, round2 } from "../src/lib/logic";
import { parseNumber } from "../src/lib/format";
import { buildBuckets } from "../src/pages/Stats";
import { buildDemo } from "../src/lib/demo";
import type { Goal, Habit, Transaction } from "../src/lib/types";

const T = "2026-12-10"; // quinta-feira
const habit = (o: Partial<Habit> = {}): Habit => ({ id: "h", name: "x", icon: "🔥", color: "accent", freq: "daily", days: [1, 2, 3, 4, 5], timesPerWeek: 3, reminder: "", createdAt: "2026-11-01", ...o });
const days = (n: number, from = T) => Array.from({ length: n }, (_, i) => addDays(from, -i));

describe("datas", () => {
  it("semana começa na segunda", () => { expect(weekStart("2026-12-10")).toBe("2026-12-07"); expect(weekStart("2026-12-06")).toBe("2026-11-30"); });
  it("aritmética de dias e meses", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01"); expect(daysBetween("2026-12-01", "2026-12-10")).toBe(9);
    expect(shiftMonth("2026-01", -1)).toBe("2025-12"); expect(daysInMonth("2028-02")).toBe(29);
  });
});

describe("hábitos: sequências", () => {
  it("diário: conta dias consecutivos incluindo hoje", () => {
    expect(habitStreak(habit(), new Set(days(5)), T)).toMatchObject({ current: 5, best: 5 });
  });
  it("hoje pendente não quebra a sequência", () => {
    expect(habitStreak(habit(), new Set(days(4, addDays(T, -1))), T).current).toBe(4);
  });
  it("um dia faltado zera a sequência atual mas mantém o recorde", () => {
    const done = new Set([...days(2), ...days(6, addDays(T, -3))]); // buraco em T-2
    const s = habitStreak(habit(), done, T);
    expect(s.current).toBe(2); expect(s.best).toBe(6);
  });
  it("dias da semana: ignora dias não agendados", () => {
    const h = habit({ freq: "weekdays", days: [1, 3, 5] }); // seg, qua, sex
    const done = new Set(["2026-12-09", "2026-12-07", "2026-12-04"]); // qua, seg, sex anterior
    expect(isScheduled(h, "2026-12-08")).toBe(false);
    expect(habitStreak(h, done, T).current).toBe(3);
  });
  it("semanal (X por semana): conta semanas que bateram a meta", () => {
    const h = habit({ freq: "weekly", timesPerWeek: 2, createdAt: "2026-11-16" });
    const done = new Set(["2026-11-17", "2026-11-19", "2026-11-24", "2026-11-26", "2026-12-01", "2026-12-03"]); // 3 semanas ok; semana atual vazia
    const s = habitStreak(h, done, T);
    expect(s.unit).toBe("semanas"); expect(s.current).toBe(3);
  });
  it("taxa de cumprimento", () => {
    expect(habitRate(habit(), new Set(days(5)), addDays(T, -9), T)).toBeCloseTo(0.5);
    expect(habitRate(habit({ createdAt: T }), new Set([T]), addDays(T, -9), T)).toBe(1); // ignora antes da criação
  });
});

describe("metas", () => {
  const g = (o: Partial<Goal>): Goal => ({ id: "g", title: "", description: "", term: "short", deadline: "", steps: [], manualProgress: 0, history: [], createdAt: T, ...o });
  it("manual sem etapas", () => { expect(goalProgress(g({ manualProgress: 35 }))).toBe(35); expect(goalProgress(g({ manualProgress: 140 }))).toBe(100); });
  it("etapas simples", () => {
    expect(goalProgress(g({ steps: [{ id: "1", title: "a", done: true, subs: [] }, { id: "2", title: "b", done: false, subs: [] }] }))).toBe(50);
  });
  it("submetas contam como fração da etapa", () => {
    const steps = [{ id: "1", title: "a", done: true, subs: [] }, { id: "2", title: "b", done: false, subs: [{ id: "s1", title: "", done: true }, { id: "s2", title: "", done: false }, { id: "s3", title: "", done: false }, { id: "s4", title: "", done: false }] }];
    expect(goalProgress(g({ steps }))).toBe(63); // (1 + 0.25)/2 = 62,5%
  });
});

describe("finanças", () => {
  const tx = (type: "income" | "expense", amount: number, category: string, date: string): Transaction => ({ id: Math.random() + "", type, amount, category, date, note: "" });
  const list = [tx("income", 5000, "Salário", "2026-12-05"), tx("expense", 1800.5, "Moradia", "2026-12-06"), tx("expense", 200.25, "Lazer", "2026-12-08"), tx("expense", 99.9, "Lazer", "2026-12-09"), tx("income", 300, "Freelance", "2026-11-20"), tx("expense", 100, "Lazer", "2026-11-21")];
  it("resumo do mês e saldo", () => {
    expect(monthSummary(list, "2026-12")).toEqual({ income: 5000, expense: 2100.65, balance: 2899.35 });
    expect(monthSummary(list, "2026-11").balance).toBe(200);
    expect(totalBalance(list)).toBe(3099.35);
  });
  it("despesas por categoria ordenadas", () => {
    expect(expenseByCategory(list, "2026-12")).toEqual([{ name: "Moradia", value: 1800.5 }, { name: "Lazer", value: 300.15 }]);
  });
  it("sem erro de ponto flutuante", () => { expect(round2(0.1 + 0.2)).toBe(0.3); expect(monthSummary([tx("expense", 0.1, "a", "2026-12-01"), tx("expense", 0.2, "a", "2026-12-01")], "2026-12").expense).toBeCloseTo(0.3, 10); });
  it("interpreta números em formato brasileiro", () => {
    expect(parseNumber("1.234,56")).toBe(1234.56); expect(parseNumber("12,5")).toBe(12.5); expect(parseNumber("1234.5")).toBe(1234.5); expect(parseNumber("R$ 10")).toBe(10); expect(parseNumber("1.000")).toBe(1000); expect(parseNumber("1.234.567")).toBe(1234567); expect(parseNumber("0.5")).toBe(0.5); expect(parseNumber("12abc")).toBeNaN(); expect(parseNumber("")).toBeNaN(); expect(parseNumber("abc")).toBeNaN();
  });
});

describe("tarefas recorrentes", () => {
  it("próximas datas", () => {
    expect(nextDue("2026-12-10", "daily")).toBe("2026-12-11"); expect(nextDue("2026-12-10", "weekly")).toBe("2026-12-17");
    expect(nextDue("2026-01-31", "monthly")).toBe("2026-02-28"); expect(nextDue("2026-12-15", "monthly")).toBe("2027-01-15");
  });
});

describe("gamificação", () => {
  it("níveis crescentes e consistentes", () => {
    expect(levelFromXp(0)).toBe(1); expect(levelFromXp(59)).toBe(1); expect(levelFromXp(60)).toBe(2); expect(levelFromXp(240)).toBe(3);
    for (let l = 1; l < 20; l++) expect(levelFromXp(xpForLevel(l))).toBe(l);
    const li = levelInfo(150); expect(li.level).toBe(2); expect(li.pct).toBe(50);
  });
  it("desafios semanais derivam dos dados", () => {
    const demo = buildDemo("T");
    const ch = weeklyChallenges(demo, new Date().toISOString().slice(0, 10));
    expect(ch).toHaveLength(5); ch.forEach((c) => { expect(c.value).toBeGreaterThanOrEqual(0); expect(c.claimed).toBe(false); });
  });
});

describe("dados de exemplo e estatísticas", () => {
  it("demo é coerente", () => {
    const d = buildDemo("Ana");
    expect(d.habits.length).toBeGreaterThan(3); expect(d.habitLogs.length).toBeGreaterThan(50); expect(d.settings[0].name).toBe("Ana");
    const ids = new Set(d.habits.map((h) => h.id)); d.habitLogs.forEach((l) => expect(ids.has(l.habitId)).toBe(true));
    const refs = d.xpLog.map((x) => x.ref); expect(new Set(refs).size).toBe(refs.length); // XP não duplicado
  });
  it("buckets de período", () => {
    expect(buildBuckets("day", T)).toHaveLength(14); expect(buildBuckets("week", T)).toHaveLength(12); expect(buildBuckets("month", T)).toHaveLength(6);
    expect(buildBuckets("month", T).at(-1)).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(buildBuckets("week", T).at(-1)).toMatchObject({ from: "2026-12-07", to: "2026-12-13" });
  });
});

describe("dayStreak (sequência do dia)", () => {
  const mk = (id: string, extra: Partial<Habit> = {}): Habit => ({ id, name: id, icon: "x", color: "accent", freq: "daily", days: [], timesPerWeek: 0, reminder: "", createdAt: "2026-12-01", ...extra });
  const log = (habitId: string, date: string) => ({ id: `${habitId}_${date}`, habitId, date });
  const today = "2026-12-10";
  it("sem hábitos = 0", () => expect(dayStreak([], [], today)).toBe(0));
  it("conta dias consecutivos com TODOS os hábitos feitos", () => {
    const hs = [mk("a"), mk("b")];
    const logs = ["2026-12-09", "2026-12-08", "2026-12-07"].flatMap((d) => [log("a", d), log("b", d)]);
    expect(dayStreak(hs, logs, today)).toBe(3);
  });
  it("hoje incompleto não quebra; hoje completo soma", () => {
    const hs = [mk("a"), mk("b")];
    const base = ["2026-12-09", "2026-12-08"].flatMap((d) => [log("a", d), log("b", d)]);
    expect(dayStreak(hs, [...base, log("a", today)], today)).toBe(2);
    expect(dayStreak(hs, [...base, log("a", today), log("b", today)], today)).toBe(3);
  });
  it("faltar um hábito num dia passado zera a contagem anterior", () => {
    const hs = [mk("a"), mk("b")];
    const logs = [log("a", "2026-12-09"), log("b", "2026-12-09"), log("a", "2026-12-08"), log("a", "2026-12-07"), log("b", "2026-12-07")];
    expect(dayStreak(hs, logs, today)).toBe(1);
  });
  it("hábito semanal e arquivado não entram na conta", () => {
    const hs = [mk("a"), mk("w", { freq: "weekly", timesPerWeek: 3 }), mk("z", { archived: true })];
    expect(dayStreak(hs, [log("a", "2026-12-09"), log("a", "2026-12-08")], today)).toBe(2);
  });
});

describe("estimateTdee (gasto diário estimado)", () => {
  it("bate com o exemplo de referência (M, 25, 178 cm, 78 kg, muito ativo)", () => {
    expect(estimateTdee("m", 25, 178, 78, 1.725)).toEqual({ bmr: 1773, tdee: 3058 });
  });
  it("feminino usa -161", () => expect(estimateTdee("f", 30, 165, 60, 1.2)!.bmr).toBe(1320));
  it("dados inválidos retornam null", () => { expect(estimateTdee("m", 0, 178, 78, 1.2)).toBeNull(); expect(estimateTdee("m", 25, 178, NaN, 1.2)).toBeNull(); });
});
