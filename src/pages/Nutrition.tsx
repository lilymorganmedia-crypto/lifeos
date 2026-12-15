import { useMemo, useState } from "react";
import { Bar as RBar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, ChevronLeft, ChevronRight, Plus, Settings2, Trash2, Utensils } from "lucide-react";
import { Bar, ChartTip, Empty, Field, PageHeader, Ring, Section, Segmented, Sheet, confirmDialog, toast, tone } from "../components/ui";
import { add, remove, uid, update, updateSettings, useSettings, useStore } from "../lib/store";
import { awardMealXp, revokeXp } from "../lib/actions";
import { MONTHS, WEEKDAYS_ABBR, addDays, fmtDateLong, fmtDateShort, fromKey, rangeDays, todayKey, weekStart } from "../lib/dates";
import { ACTIVITY_LEVELS, estimateTdee } from "../lib/logic";
import type { Meal, MealType } from "../lib/types";

const TYPES: { value: MealType; label: string; icon: string }[] = [
  { value: "breakfast", label: "Café da manhã", icon: "🌅" }, { value: "lunch", label: "Almoço", icon: "🍽️" },
  { value: "snack", label: "Lanche", icon: "🍎" }, { value: "dinner", label: "Jantar", icon: "🌙" },
];
// Valores aproximados por porção usual — apenas atalhos; ajuste conforme o seu prato.
const QUICK = [
  { name: "Ovo cozido (1 un)", kcal: 78, protein: 6, carbs: 1, fat: 5 }, { name: "Arroz cozido (100 g)", kcal: 130, protein: 3, carbs: 28, fat: 0 },
  { name: "Feijão cozido (100 g)", kcal: 77, protein: 5, carbs: 14, fat: 0 }, { name: "Peito de frango grelhado (100 g)", kcal: 165, protein: 31, carbs: 0, fat: 4 },
  { name: "Banana (1 un)", kcal: 90, protein: 1, carbs: 23, fat: 0 }, { name: "Pão integral (2 fatias)", kcal: 140, protein: 6, carbs: 24, fat: 2 },
  { name: "Iogurte natural (170 g)", kcal: 105, protein: 6, carbs: 8, fat: 5 }, { name: "Aveia (30 g)", kcal: 115, protein: 4, carbs: 20, fat: 2 },
];
type Draft = { id?: string; type: MealType; name: string; kcal: string; protein: string; carbs: string; fat: string; date: string };
const n = (s: string) => { const v = Number(s.replace(",", ".")); return Number.isFinite(v) && v >= 0 ? v : NaN; };

export default function Nutrition({ embedded = false }: { embedded?: boolean }) {
  const meals = useStore((s) => s.meals);
  const set = useSettings();
  const [date, setDate] = useState(todayKey());
  const [tab, setTab] = useState<"day" | "history">("day");
  const [form, setForm] = useState<Draft | null>(null);
  const [goals, setGoals] = useState<{ kcal: string; p: string; c: string; f: string } | null>(null);

  const day = useMemo(() => meals.filter((m) => m.date === date), [meals, date]);
  const tot = day.reduce((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.protein, c: a.c + m.carbs, f: a.f + m.fat }), { kcal: 0, p: 0, c: 0, f: 0 });
  const hist = useMemo(() => rangeDays(todayKey(), 14).map((d) => ({ d, label: fmtDateShort(d), kcal: Math.round(meals.filter((m) => m.date === d).reduce((a, m) => a + m.kcal, 0)) })), [meals]);
  const histDays = hist.filter((h) => h.kcal > 0);
  const avg = histDays.length ? Math.round(histDays.reduce((a, h) => a + h.kcal, 0) / histDays.length) : 0;
  const remaining = set.kcalGoal - tot.kcal;

  const blank = (type: MealType = "lunch"): Draft => ({ type, name: "", kcal: "", protein: "", carbs: "", fat: "", date });
  const save = () => {
    if (!form) return;
    if (!form.name.trim()) return toast("Descreva a refeição", "⚠️");
    const v = { kcal: n(form.kcal || "0"), protein: n(form.protein || "0"), carbs: n(form.carbs || "0"), fat: n(form.fat || "0") };
    if (Object.values(v).some(Number.isNaN)) return toast("Use apenas números válidos", "⚠️");
    const data = { type: form.type, name: form.name.trim(), date: form.date, ...v };
    if (form.id) update("meals", form.id, data);
    else { const id = uid(); add("meals", { id, ...data }); awardMealXp(id, data.date); }
    toast(form.id ? "Refeição atualizada" : "Refeição registrada", "🥗");
    setForm(null);
  };
  const autoKcal = () => form && setForm({ ...form, kcal: String(Math.round((n(form.protein || "0") || 0) * 4 + (n(form.carbs || "0") || 0) * 4 + (n(form.fat || "0") || 0) * 9)) });
  const saveGoals = () => {
    if (!goals) return;
    const g = { kcalGoal: n(goals.kcal), proteinGoal: n(goals.p), carbsGoal: n(goals.c), fatGoal: n(goals.f) };
    if (Object.values(g).some((x) => Number.isNaN(x) || x <= 0)) return toast("Informe metas maiores que zero", "⚠️");
    updateSettings(g); toast("Metas nutricionais salvas", "🎯"); setGoals(null);
  };

  const wk = Array.from({ length: 7 }, (_, i) => addDays(weekStart(date), i));
  const dayName = (k: string) => WEEKDAYS_ABBR[fromKey(k).getDay()];
  const heading = `${dayName(date)}, ${String(fromKey(date).getDate()).padStart(2, "0")} ${MONTHS[fromKey(date).getMonth()].slice(0, 3)}`;
  const within = remaining >= 0;

  return (
    <div>
      {!embedded && <PageHeader title="Alimentação" sub="Registre o que come. Dados, não achismo." action={<button className="btn-ghost !h-10 !px-3.5" onClick={() => setForm(blank())}><Plus size={16} />Refeição</button>} />}
      <Segmented value={tab} onChange={setTab} variant="tabs" full className="mb-4" options={[{ value: "day", label: "Dia", icon: <Utensils size={15} /> }, { value: "history", label: "Histórico", icon: <BarChart3 size={15} /> }]} />

      {tab === "day" ? (<>
        <div className="flex items-center justify-between gap-1 mb-4" role="group" aria-label="Dias da semana">
          {wk.map((k) => {
            const sel = k === date, isToday = k === todayKey();
            return (
              <button key={k} onClick={() => setDate(k)} aria-pressed={sel} aria-label={`${dayName(k)} ${fromKey(k).getDate()}`}
                className={`h-9 px-2.5 rounded-xl text-[12px] font-bold uppercase tracking-wide transition ${sel ? "bg-accent text-accent-ink" : isToday ? "bg-raised text-ink border border-line" : "text-mute hover:text-ink"}`}>{dayName(k)}</button>
            );
          })}
        </div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="title-caps !tracking-[0.12em]">{heading}</h2>
          <div className="flex items-center gap-1">
            <button className="h-8 w-8 rounded-full text-mute hover:text-ink flex items-center justify-center" aria-label="Dia anterior" onClick={() => setDate(addDays(date, -1))}><ChevronLeft size={18} /></button>
            <button className="h-8 w-8 rounded-full text-mute hover:text-ink flex items-center justify-center" aria-label="Próximo dia" onClick={() => setDate(addDays(date, 1))}><ChevronRight size={18} /></button>
          </div>
        </div>

        <div className="space-y-4 stagger">
          {TYPES.map((t) => {
            const ms = day.filter((m) => m.type === t.value);
            const kc = ms.reduce((a, m) => a + m.kcal, 0);
            return (
              <section key={t.value} className="card p-4" aria-label={t.label}>
                <h3 className="text-[17px] font-bold mb-3">{t.label}</h3>
                <div className="grid grid-cols-[1fr_44px_44px_44px] gap-1.5 text-[10px] font-bold px-0.5 mb-1.5">
                  <span className="text-faint font-medium">Item</span>
                  <span className="text-center text-prot">Prot</span><span className="text-center text-carb">Carb</span><span className="text-center text-gord">Gord</span>
                </div>
                <ul className="space-y-1.5">
                  {ms.map((m) => (
                    <li key={m.id}>
                      <button className="w-full grid grid-cols-[1fr_44px_44px_44px] gap-1.5 text-left" onClick={() => setForm({ id: m.id, type: m.type, name: m.name, kcal: String(m.kcal), protein: String(m.protein), carbs: String(m.carbs), fat: String(m.fat), date: m.date })} aria-label={`Editar ${m.name}`}>
                        <span className="rounded-lg bg-raised px-3 h-11 flex items-center text-[14px] truncate"><span className="truncate">{m.name}</span></span>
                        {[m.protein, m.carbs, m.fat].map((v, i) => <span key={i} className="rounded-lg bg-raised h-11 flex items-center justify-center text-[13px] tabular-nums">{v}</span>)}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex items-center justify-between mt-3 text-[13px] text-mute">
                  <button onClick={() => setForm(blank(t.value))} aria-label={`Adicionar em ${t.label}`} className="hover:text-ink">+ Item</button>
                  <span className="tabular-nums">{Math.round(kc)} kcal</span>
                </div>
              </section>
            );
          })}
        </div>

        <section className="card p-4 mt-4 animate-rise" aria-label="Totais do dia">
          <h3 className="text-[17px] font-bold">Totais do dia</h3>
          <div className="grid grid-cols-4 gap-2 mt-3 text-center sm:text-left">
            {[[`${Math.round(tot.p)}g`, "Proteína", "text-prot"], [`${Math.round(tot.c)}g`, "Carbo", "text-carb"], [`${Math.round(tot.f * 10) / 10}g`.replace(".", ","), "Gordura", "text-gord"], [`${Math.round(tot.kcal)}`, "kcal", "text-ink"]].map(([v, l, c]) => (
              <div key={l}><div className={`text-[22px] font-extrabold tabular-nums leading-tight ${c}`}>{v}</div><div className="text-[11px] text-mute">{l}</div></div>
            ))}
          </div>
          <div className="mt-4 space-y-2.5">
            {[["Proteína", tot.p, set.proteinGoal, "info"], ["Carboidratos", tot.c, set.carbsGoal, "warn"], ["Gorduras", tot.f, set.fatGoal, "bad"]].map(([l, v, g, c]) => (
              <div key={l as string}><div className="flex justify-between text-[11px] mb-1.5"><span className="text-mute">{l as string}</span><span className="tabular-nums"><b>{Math.round(v as number)}</b><span className="text-faint"> / {g as number} g</span></span></div><Bar value={((v as number) / (g as number)) * 100} color={c as string} /></div>
            ))}
          </div>
          <div className="mt-4 rounded-xl px-3.5 h-11 flex items-center justify-between text-[13px] border" style={{ background: within ? "rgb(var(--good) / .1)" : "rgb(var(--bad) / .1)", borderColor: within ? "rgb(var(--good) / .25)" : "rgb(var(--bad) / .25)" }}>
            <span className="text-mute">Meta de {set.kcalGoal} kcal</span>
            <b className={`tabular-nums ${within ? "text-good" : "text-bad"}`}>{within ? `Restam ${Math.round(remaining)} kcal` : `Excedeu ${Math.round(-remaining)} kcal`}</b>
          </div>
          <button className="mt-3 text-mute hover:text-ink font-medium flex items-center gap-1.5 text-xs" onClick={() => setGoals({ kcal: String(set.kcalGoal), p: String(set.proteinGoal), c: String(set.carbsGoal), f: String(set.fatGoal) })}><Settings2 size={14} />Metas nutricionais</button>
        </section>
        <button onClick={() => setForm(blank())} className="mt-4 w-full h-12 rounded-2xl border border-dashed border-line text-mute hover:text-ink hover:border-faint text-[14px] transition">+ Adicionar refeição</button>
        <TdeeCard eaten={tot.kcal} />
      </>) : (
        <div className="space-y-4">
          <Section title="Calorias · 14 dias">
            <div className="h-[220px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={hist} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}><CartesianGrid vertical={false} /><XAxis dataKey="label" axisLine={false} tickLine={false} interval={1} /><YAxis axisLine={false} tickLine={false} /><Tooltip content={<ChartTip fmt={(v: number) => `${v} kcal`} />} cursor={{ fill: "rgb(var(--raised))" }} /><ReferenceLine y={set.kcalGoal} stroke={tone("warn")} strokeDasharray="4 4" /><RBar dataKey="kcal" name="Calorias" radius={[5, 5, 0, 0]}>{hist.map((h, i) => <Cell key={i} fill={h.kcal > set.kcalGoal ? tone("bad") : "rgb(var(--ink))"} />)}</RBar></BarChart></ResponsiveContainer></div>
            <p className="text-xs text-mute mt-2">Linha tracejada = meta ({set.kcalGoal} kcal). Média nos dias registrados: <b className="text-ink">{avg} kcal</b>.</p>
          </Section>
          <Section title="Dias registrados">
            {histDays.length === 0 ? <Empty icon="🥗" title="Sem histórico ainda" /> : <ul className="divide-y divide-line">{[...histDays].reverse().map((h) => <li key={h.d}><button className="w-full py-3 flex justify-between text-sm" onClick={() => { setDate(h.d); setTab("day"); }}><span>{fmtDateLong(h.d)}</span><b className="tabular-nums">{h.kcal} kcal</b></button></li>)}</ul>}
          </Section>
        </div>
      )}

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar refeição" : "Registrar refeição"}
        footer={<>{form?.id && <button className="btn-danger mr-auto" onClick={async () => { if (await confirmDialog("Excluir esta refeição?")) { revokeXp(`meal:${form.id}`); remove("meals", form.id!); setForm(null); toast("Refeição excluída"); } }}><Trash2 size={16} />Excluir</button>}<button className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button><button className="btn-primary" onClick={save}>Salvar</button></>}>
        {form && (<>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Refeição"><select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as MealType })}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></Field>
            <Field label="Data"><input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          </div>
          <Field label="O que você comeu?"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Frango, arroz e salada" autoFocus /></Field>
          {!form.id && <div><div className="label mb-2">Atalhos (valores aproximados)</div><div className="flex gap-2 overflow-x-auto pb-1">{QUICK.map((q) => <button key={q.name} className="chip shrink-0" onClick={() => setForm({ ...form, name: form.name ? `${form.name}, ${q.name}` : q.name, kcal: String(Math.round((n(form.kcal || "0") || 0) + q.kcal)), protein: String((n(form.protein || "0") || 0) + q.protein), carbs: String((n(form.carbs || "0") || 0) + q.carbs), fat: String((n(form.fat || "0") || 0) + q.fat) })}>+ {q.name}</button>)}</div></div>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Calorias (kcal)"><input className="input" inputMode="decimal" value={form.kcal} onChange={(e) => setForm({ ...form, kcal: e.target.value })} /></Field>
            <Field label="Proteínas (g)"><input className="input" inputMode="decimal" value={form.protein} onChange={(e) => setForm({ ...form, protein: e.target.value })} /></Field>
            <Field label="Carboidratos (g)"><input className="input" inputMode="decimal" value={form.carbs} onChange={(e) => setForm({ ...form, carbs: e.target.value })} /></Field>
            <Field label="Gorduras (g)"><input className="input" inputMode="decimal" value={form.fat} onChange={(e) => setForm({ ...form, fat: e.target.value })} /></Field>
          </div>
          <button className="text-xs text-accent font-semibold" onClick={autoKcal}>Calcular kcal a partir dos macros (4/4/9)</button>
        </>)}
      </Sheet>
      <Sheet open={!!goals} onClose={() => setGoals(null)} title="Metas nutricionais" footer={<><button className="btn-ghost" onClick={() => setGoals(null)}>Cancelar</button><button className="btn-primary" onClick={saveGoals}>Salvar</button></>}>
        {goals && <div className="grid grid-cols-2 gap-3">
          <Field label="Calorias (kcal)"><input className="input" inputMode="numeric" value={goals.kcal} onChange={(e) => setGoals({ ...goals, kcal: e.target.value })} /></Field>
          <Field label="Proteínas (g)"><input className="input" inputMode="numeric" value={goals.p} onChange={(e) => setGoals({ ...goals, p: e.target.value })} /></Field>
          <Field label="Carboidratos (g)"><input className="input" inputMode="numeric" value={goals.c} onChange={(e) => setGoals({ ...goals, c: e.target.value })} /></Field>
          <Field label="Gorduras (g)"><input className="input" inputMode="numeric" value={goals.f} onChange={(e) => setGoals({ ...goals, f: e.target.value })} /></Field>
        </div>}
      </Sheet>
    </div>
  );
}
void ({} as Meal);

/** "Gasto diário estimado": dados ficam só neste aparelho (localStorage) e servem apenas para a estimativa. */
function TdeeCard({ eaten }: { eaten: number }) {
  const KEY = "lifeos-tdee";
  const [f, setF] = useState(() => { try { return { sex: "m", age: "25", height: "170", weight: "70", act: "1.55", ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { sex: "m", age: "25", height: "170", weight: "70", act: "1.55" }; } });
  const set = (p: Partial<typeof f>) => { const n = { ...f, ...p }; setF(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* ignore */ } };
  const n = (v: string) => Number(String(v).replace(",", "."));
  const r = estimateTdee(f.sex === "f" ? "f" : "m", n(f.age), n(f.height), n(f.weight), n(f.act));
  const diff = r ? Math.round(eaten) - r.tdee : 0;
  return (
    <section className="card p-4 mt-4" aria-label="Gasto diário estimado">
      <h3 className="text-[17px] font-bold mb-3">Gasto diário estimado</h3>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-[11px] text-mute">Sexo<select className="input !h-11 mt-1" value={f.sex} onChange={(e) => set({ sex: e.target.value })}><option value="m">Masculino</option><option value="f">Feminino</option></select></label>
        <label className="text-[11px] text-mute">Idade<input className="input !h-11 mt-1" inputMode="numeric" value={f.age} onChange={(e) => set({ age: e.target.value })} /></label>
        <label className="text-[11px] text-mute">Altura (cm)<input className="input !h-11 mt-1" inputMode="decimal" value={f.height} onChange={(e) => set({ height: e.target.value })} /></label>
        <label className="text-[11px] text-mute">Peso (kg)<input className="input !h-11 mt-1" inputMode="decimal" value={f.weight} onChange={(e) => set({ weight: e.target.value })} /></label>
      </div>
      <label className="text-[11px] text-mute block mt-3">Nível de atividade<select className="input !h-11 mt-1" value={f.act} onChange={(e) => set({ act: e.target.value })}>{ACTIVITY_LEVELS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select></label>
      {r ? (
        <dl className="mt-4 space-y-2 text-[13px]">
          <div className="flex justify-between"><dt className="text-mute">Basal (BMR)</dt><dd className="font-semibold tabular-nums">{r.bmr} kcal</dd></div>
          <div className="flex justify-between"><dt className="text-mute">Gasto diário (TDEE)</dt><dd className="font-semibold tabular-nums">{r.tdee} kcal</dd></div>
          <div className="flex justify-between"><dt className="text-mute">Sua dieta hoje</dt><dd className="font-semibold tabular-nums">{Math.round(eaten)} kcal</dd></div>
          <div className="flex justify-between"><dt className="text-mute">Diferença</dt><dd className={`font-bold tabular-nums ${diff <= 0 ? "text-good" : "text-bad"}`}>{diff > 0 ? "+" : ""}{diff} kcal ({diff <= 0 ? "déficit" : "superávit"})</dd></div>
        </dl>
      ) : <p className="text-xs text-bad mt-3">Preencha idade, altura e peso com valores válidos.</p>}
      <p className="text-[11px] text-faint mt-3">Estimativa (Mifflin-St Jeor). Use como referência.</p>
    </section>
  );
}
