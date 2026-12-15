import type { Collections, Goal, Habit, HabitLog, Meal, Task, Transaction, XpEvent } from "./types";
import { addDays, todayKey, weekStart, dow, monthKey } from "./dates";
import { DEFAULT_SETTINGS, uid } from "./store";
import { PRIORITY_XP } from "./logic";

export const DEFAULT_REWARDS = () => [
  { id: uid(), title: "Episódio da minha série", cost: 60, icon: "📺", redeemed: [] },
  { id: uid(), title: "Café especial", cost: 120, icon: "☕", redeemed: [] },
  { id: uid(), title: "Noite de jogo sem culpa", cost: 400, icon: "🎮", redeemed: [] },
];


/** Capa abstrata em SVG (leve, offline) usada nos dados de exemplo. */
const cover = (a: string, b: string, shape: "sun" | "lines") => {
  const art = shape === "sun"
    ? `<circle cx="300" cy="170" r="90" fill="${b}" opacity=".55"/><circle cx="300" cy="170" r="150" fill="none" stroke="${b}" stroke-opacity=".25" stroke-width="2"/>`
    : Array.from({ length: 9 }, (_, i) => `<rect x="${40 + i * 62}" y="${340 - i * 24}" width="34" height="${300 + i * 24}" rx="6" fill="${b}" opacity="${0.12 + i * 0.05}"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 860"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="#050505"/></linearGradient></defs><rect width="600" height="860" fill="url(#g)"/>${art}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** Gera um conjunto completo de dados de exemplo, coerente com as regras de XP. */
export function buildDemo(name: string): Collections {
  const today = todayKey();
  const r = rng(42);
  const start = addDays(today, -69);
  const mk = (n: string, icon: string, color: string, freq: Habit["freq"], extra: Partial<Habit> = {}): Habit => ({
    id: uid(), name: n, icon, color, freq, days: [1, 2, 3, 4, 5], timesPerWeek: 3, reminder: "", createdAt: start, ...extra,
  });
  const habits: Habit[] = [
    mk("Acordar às 6h", "⏰", "warn", "weekdays", { days: [1, 2, 3, 4, 5], reminder: "06:00" }),
    mk("Treino", "🏋️", "accent", "weekly", { timesPerWeek: 4 }),
    mk("Ler 20 páginas", "📚", "info", "daily"),
    mk("Beber 3L de água", "💧", "info", "daily"),
    mk("Meditar", "🧘", "violet", "daily", { reminder: "21:30" }),
    mk("Sem açúcar", "🚫", "bad", "daily"),
  ];
  const probs = [0.85, 0.7, 0.8, 0.9, 0.6, 0.65];
  const habitLogs: HabitLog[] = [], xpLog: XpEvent[] = [];
  habits.forEach((h, hi) => {
    for (let d = start; d <= today; d = addDays(d, 1)) {
      if (h.freq === "weekdays" && !h.days.includes(dow(d))) continue;
      if (h.freq === "weekly") { if (![1, 2, 4, 6].includes(dow(d))) continue; }
      const recent = d >= addDays(today, -6);
      const forced = d >= addDays(today, -6) && d < today && h.freq !== "weekly"; // sequência recente completa nos hábitos de dia fixo
      if (forced || r() < probs[hi] + (recent ? 0.1 : 0)) {
        if (d === today && r() < 0.5) continue; // hoje fica parcialmente pendente
        habitLogs.push({ id: uid(), habitId: h.id, date: d });
        xpLog.push({ id: uid(), date: d, amount: 10, reason: `Hábito: ${h.name}`, ref: `habit:${h.id}:${d}` });
      }
    }
  });

  const step = (t: string, done: boolean, subs: string[] = [], subsDone = 0) => ({ id: uid(), title: t, done, subs: subs.map((s, i) => ({ id: uid(), title: s, done: i < subsDone })) });
  const mkGoal = (title: string, term: Goal["term"], deadlineDays: number, steps: Goal["steps"], desc = "", manual = 0, hist: number[] = []): Goal => ({
    id: uid(), title, description: desc, term, deadline: addDays(today, deadlineDays), steps, manualProgress: manual,
    history: hist.map((p, i) => ({ date: addDays(today, -(hist.length - i) * 7), pct: p })), createdAt: addDays(today, -60),
  });
  const goals: Goal[] = [
    { ...mkGoal("Correr 10 km", "short", 30, [step("Correr 3 km sem parar", true), step("Correr 5 km", true), step("Correr 7 km", false, ["Semana 1", "Semana 2", "Semana 3"], 1), step("Prova de 10 km", false)], "Preparação para a prova do mês que vem.", 0, [0, 12, 25, 38, 44]), image: cover("#5b4a2e", "#f2b35e", "sun") },
    mkGoal("Reserva de emergência", "medium", 180, [], "Juntar 6 meses de despesas.", 35, [5, 12, 20, 28, 35]),
    { ...mkGoal("Aprender inglês fluente", "long", 540, [step("Concluir curso B1", true), step("Concluir curso B2", false, ["Módulo 1", "Módulo 2", "Módulo 3", "Módulo 4"], 2), step("Certificação", false)], "", 0, [10, 18, 24, 30]), image: cover("#1f3a4d", "#7cc4e6", "lines") },
  ];
  goals.forEach((g) => g.steps.forEach((s) => { if (s.done) xpLog.push({ id: uid(), date: addDays(today, -10), amount: 15, reason: `Etapa: ${s.title}`, ref: `step:${g.id}:${s.id}` }); }));
  goals.forEach((g) => { g.history.push({ date: today, pct: g.history.at(-1)?.pct ?? 0 }); });

  const t = (title: string, due: number | null, priority: Task["priority"], category: string, done = false, rec: Task["recurrence"] = "none"): Task => ({
    id: uid(), title, notes: "", due: due === null ? "" : addDays(today, due), priority, category, recurrence: rec, done, doneAt: done ? addDays(today, due ?? 0) : undefined, createdAt: addDays(today, -5),
  });
  const tasks: Task[] = [
    t("Enviar relatório semanal", 0, "high", "Trabalho"), t("Pagar conta de luz", 0, "med", "Casa"), t("Marcar dentista", 2, "low", "Saúde"),
    t("Revisar proposta do cliente", 1, "high", "Trabalho"), t("Fazer compras do mês", 3, "med", "Casa", false, "monthly"), t("Estudar 1h de inglês", 0, "med", "Estudos", false, "daily"),
    t("Atualizar currículo", -1, "low", "Carreira"), t("Reunião de planejamento", -2, "high", "Trabalho", true), t("Lavar o carro", -3, "low", "Casa", true), t("Ligar para a família", -1, "med", "Pessoal", true),
    t("Backup do computador", -4, "med", "Trabalho", true), t("Ir à academia", 0, "med", "Saúde", true),
  ];
  tasks.filter((x) => x.done).forEach((x) => xpLog.push({ id: uid(), date: x.doneAt!, amount: PRIORITY_XP[x.priority], reason: `Tarefa: ${x.title}`, ref: `task:${x.id}` }));

  const transactions: Transaction[] = [];
  const cm = monthKey(today);
  for (let m = 0; m < 3; m++) {
    const d = new Date(); d.setMonth(d.getMonth() - m, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const isNow = ym === cm;
    const day = (n: number) => { const k = `${ym}-${String(n).padStart(2, "0")}`; return k > today ? today : k; };
    transactions.push({ id: uid(), type: "income", amount: 6200, category: "Salário", date: day(5), note: "Salário" });
    if (m !== 0) transactions.push({ id: uid(), type: "income", amount: 850 + m * 120, category: "Freelance", date: day(18), note: "Projeto avulso" });
    transactions.push({ id: uid(), type: "expense", amount: 1800, category: "Moradia", date: day(6), note: "Aluguel" });
    transactions.push({ id: uid(), type: "expense", amount: 620 + m * 45, category: "Alimentação", date: day(10), note: "Mercado" });
    transactions.push({ id: uid(), type: "expense", amount: isNow ? 180 : 260, category: "Transporte", date: day(12), note: "Combustível" });
    transactions.push({ id: uid(), type: "expense", amount: 89.9, category: "Assinaturas", date: day(8), note: "Streaming + apps" });
    transactions.push({ id: uid(), type: "expense", amount: 240 + m * 60, category: "Lazer", date: day(14), note: "Restaurante e cinema" });
    transactions.push({ id: uid(), type: "expense", amount: 150, category: "Saúde", date: day(15), note: "Farmácia" });
  }
  const mealsData: Omit<Meal, "id" | "date">[] = [
    { type: "breakfast", name: "Ovos mexidos + pão integral", kcal: 380, protein: 24, carbs: 32, fat: 16 },
    { type: "lunch", name: "Frango grelhado, arroz e feijão", kcal: 650, protein: 48, carbs: 70, fat: 16 },
    { type: "snack", name: "Iogurte com banana", kcal: 220, protein: 12, carbs: 36, fat: 3 },
    { type: "dinner", name: "Omelete de legumes", kcal: 420, protein: 28, carbs: 14, fat: 26 },
  ];
  const meals: Meal[] = [];
  for (let i = 0; i < 8; i++) {
    const date = addDays(today, -i);
    mealsData.slice(0, i === 0 ? 3 : 4).forEach((m) => {
      const k = 0.9 + r() * 0.25;
      const meal = { ...m, kcal: Math.round(m.kcal * k), id: uid(), date };
      meals.push(meal);
      if (i < 5) xpLog.push({ id: uid(), date, amount: 5, reason: "Refeição registrada", ref: `meal:${meal.id}` });
    });
  }
  void weekStart;
  return {
    habits, habitLogs, goals, tasks, transactions,
    budgets: [
      { id: uid(), category: "Alimentação", limit: 800 }, { id: uid(), category: "Lazer", limit: 300 },
      { id: uid(), category: "Transporte", limit: 400 }, { id: uid(), category: "Assinaturas", limit: 120 },
    ],
    finGoals: [
      { id: uid(), title: "Viagem", target: 5000, saved: 1850, deadline: addDays(today, 200), image: cover("#1f3a4d", "#7cc4e6", "lines") },
      { id: uid(), title: "Notebook novo", target: 4500, saved: 3600, deadline: addDays(today, 90), image: cover("#2a2a30", "#9aa0aa", "sun") },
    ],
    meals, xpLog, rewards: DEFAULT_REWARDS(), claims: [],
    workouts: [
      { id: uid(), name: "Treino A - Peito/Tríceps", createdAt: today, exercises: [
        { id: uid(), name: "Supino reto", sets: [{ kg: 40, reps: 10 }, { kg: 50, reps: 8 }, { kg: 60, reps: 6 }, { kg: 60, reps: 6 }] },
        { id: uid(), name: "Supino inclinado", sets: [{ kg: 30, reps: 10 }, { kg: 35, reps: 10 }, { kg: 40, reps: 8 }] },
        { id: uid(), name: "Crucifixo", sets: [{ kg: 14, reps: 12 }, { kg: 16, reps: 10 }, { kg: 16, reps: 10 }] },
      ] },
      { id: uid(), name: "Treino B - Costas/Bíceps", createdAt: today, exercises: [
        { id: uid(), name: "Puxada frontal", sets: [{ kg: 45, reps: 10 }, { kg: 50, reps: 8 }, { kg: 55, reps: 8 }] },
        { id: uid(), name: "Remada curvada", sets: [{ kg: 40, reps: 10 }, { kg: 45, reps: 8 }, { kg: 45, reps: 8 }] },
      ] },
    ],
    workoutLogs: [],
    settings: [{ ...DEFAULT_SETTINGS, name, onboarded: true }],
  };
}
