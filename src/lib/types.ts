export type ID = string;

export interface Habit {
  id: ID;
  name: string;
  icon: string; // emoji
  color: string; // token: accent|good|info|violet|warn|bad
  freq: "daily" | "weekdays" | "weekly";
  days: number[]; // 0-6 (dom..sáb) quando freq = weekdays
  timesPerWeek: number; // quando freq = weekly
  reminder: string; // "HH:MM" ou ""
  createdAt: string; // yyyy-mm-dd
  archived?: boolean;
}
export interface HabitLog { id: ID; habitId: ID; date: string }

export interface Step { id: ID; title: string; done: boolean; subs: { id: ID; title: string; done: boolean }[] }
export interface Goal {
  id: ID;
  title: string;
  description: string;
  term: "short" | "medium" | "long";
  deadline: string; // yyyy-mm-dd ou ""
  steps: Step[];
  manualProgress: number; // 0-100, usado quando não há etapas
  image?: string; // capa opcional (dataURL reduzido)
  history: { date: string; pct: number }[];
  createdAt: string;
  completedAt?: string;
}

export type Priority = "low" | "med" | "high";
export type Recurrence = "none" | "daily" | "weekly" | "monthly";
export interface Task {
  id: ID;
  title: string;
  notes: string;
  due: string; // yyyy-mm-dd ou ""
  priority: Priority;
  category: string;
  recurrence: Recurrence;
  done: boolean;
  doneAt?: string; // yyyy-mm-dd
  createdAt: string;
}

export interface Transaction { id: ID; type: "income" | "expense"; amount: number; category: string; date: string; note: string }
export interface Budget { id: ID; category: string; limit: number }
export interface FinGoal { id: ID; title: string; target: number; saved: number; deadline: string; image?: string }

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export interface Meal { id: ID; date: string; type: MealType; name: string; kcal: number; protein: number; carbs: number; fat: number }

export interface XpEvent { id: ID; date: string; amount: number; reason: string; ref: string }
export interface Reward { id: ID; title: string; cost: number; icon: string; redeemed: string[] } // datas de resgate
export interface ChallengeClaim { id: ID; claimedAt: string }

export interface Settings {
  id: "main";
  name: string;
  photo: string; // dataURL ou ""
  theme: "dark" | "light" | "system";
  notifications: boolean;
  currency: string;
  kcalGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  onboarded: boolean;
}

/** Modelo de treino (ficha): exercícios com séries planejadas (kg × repetições). */
export interface WorkoutSet { kg: number; reps: number }
export interface WorkoutExercise { id: ID; name: string; sets: WorkoutSet[] }
export interface Workout { id: ID; name: string; exercises: WorkoutExercise[]; createdAt: string }
/** Treino realizado (histórico). */
export interface WorkoutLogExercise { name: string; sets: (WorkoutSet & { done?: boolean })[]; done: boolean }
export interface WorkoutLog { id: ID; workoutId: ID; name: string; date: string; seconds: number; exercises: WorkoutLogExercise[] }

export interface Collections {
  habits: Habit[];
  habitLogs: HabitLog[];
  goals: Goal[];
  tasks: Task[];
  transactions: Transaction[];
  budgets: Budget[];
  finGoals: FinGoal[];
  meals: Meal[];
  xpLog: XpEvent[];
  rewards: Reward[];
  claims: ChallengeClaim[];
  settings: Settings[];
  workouts: Workout[];
  workoutLogs: WorkoutLog[];
}
export type ColName = keyof Collections;
export const COL_NAMES: ColName[] = ["habits", "habitLogs", "goals", "tasks", "transactions", "budgets", "finGoals", "meals", "xpLog", "rewards", "claims", "settings", "workouts", "workoutLogs"];
