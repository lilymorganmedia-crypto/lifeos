import { add, getState, remove, uid, update } from "./store";
import { todayKey } from "./dates";
import type { Workout, WorkoutLog } from "./types";

export type WorkoutDraft = { id?: string; name: string; exercises: { id: string; name: string; sets: { kg: string; reps: string }[] }[] };
const num = (s: string) => { const n = Number(String(s).replace(",", ".")); return Number.isFinite(n) && n >= 0 ? n : 0; };

export const blankWorkout = (): WorkoutDraft => ({ name: "", exercises: [{ id: uid(), name: "", sets: [{ kg: "0", reps: "10" }] }] });
export const toDraft = (w: Workout): WorkoutDraft => ({ id: w.id, name: w.name, exercises: w.exercises.map((e) => ({ id: e.id, name: e.name, sets: e.sets.map((s) => ({ kg: String(s.kg), reps: String(s.reps) })) })) });

/** Valida e grava; devolve mensagem de erro ou null. Exercícios sem nome são descartados; séries sem repetição também. */
export function saveWorkout(d: WorkoutDraft): string | null {
  const name = d.name.trim();
  if (!name) return "Dê um nome ao treino";
  const exercises = d.exercises
    .map((e) => ({ id: e.id, name: e.name.trim(), sets: e.sets.map((s) => ({ kg: num(s.kg), reps: Math.round(num(s.reps)) })).filter((s) => s.reps > 0) }))
    .filter((e) => e.name && e.sets.length);
  if (!exercises.length) return "Adicione ao menos um exercício com uma série";
  if (d.id) update("workouts", d.id, { name, exercises });
  else add("workouts", { id: uid(), name, exercises, createdAt: todayKey() });
  return null;
}
export const deleteWorkout = (id: string) => remove("workouts", id);

export function finishWorkout(w: Workout, exercises: WorkoutLog["exercises"], seconds: number) {
  add("workoutLogs", { id: uid(), workoutId: w.id, name: w.name, date: todayKey(), seconds: Math.max(0, Math.round(seconds)), exercises });
}
export const lastLog = (workoutId: string) => getState().workoutLogs.filter((l) => l.workoutId === workoutId).sort((a, b) => b.date.localeCompare(a.date))[0];
export const fmtDuration = (s: number) => (s < 60 ? `${s} s` : `${Math.round(s / 60)} min`);
