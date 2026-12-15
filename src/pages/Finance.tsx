import { useMemo, useState } from "react";
import { Bar as RBar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownCircle, ArrowUpCircle, ChevronLeft, ChevronRight, Minus, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { ImagePicker } from "../components/ImagePicker";
import { Bar, ChartTip, Chip, Empty, Field, PageHeader, Section, Segmented, Sheet, Stat, confirmDialog, toast, tone } from "../components/ui";
import { add, remove, uid, update, useSettings, useStore } from "../lib/store";
import { awardFinanceXp, revokeXp } from "../lib/actions";
import { EXPENSE_CATS, INCOME_CATS, expenseByCategory, monthSummary, round2, totalBalance } from "../lib/logic";
import { MONTHS, fmtDateShort, monthKey, shiftMonth, todayKey } from "../lib/dates";
import { money, moneyShort, parseNumber } from "../lib/format";
import type { Budget, FinGoal, Transaction } from "../lib/types";

const PIE = ["accent", "info", "violet", "warn", "good", "bad"];
type Tab = "overview" | "tx" | "budget" | "goals";
type TxDraft = { id?: string; type: "income" | "expense"; amount: string; category: string; date: string; note: string };

export default function Finance() {
  const s = useStore((x) => x);
  const cur = useSettings().currency;
  const [ym, setYm] = useState(monthKey(todayKey()));
  const [tab, setTab] = useState<Tab>("overview");
  const [tx, setTx] = useState<TxDraft | null>(null);
  const [bud, setBud] = useState<{ id?: string; category: string; limit: string } | null>(null);
  const [fg, setFg] = useState<{ id?: string; title: string; target: string; saved: string; deadline: string; image?: string } | null>(null);
  const [dep, setDep] = useState<{ id: string; amount: string } | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");

  const sum = useMemo(() => monthSummary(s.transactions, ym), [s.transactions, ym]);
  const cats = useMemo(() => expenseByCategory(s.transactions, ym), [s.transactions, ym]);
  const monthTx = useMemo(() => s.transactions.filter((t) => monthKey(t.date) === ym && (typeFilter === "all" || t.type === typeFilter)).sort((a, b) => b.date.localeCompare(a.date)), [s.transactions, ym, typeFilter]);
  const series = useMemo(() => Array.from({ length: 6 }, (_, i) => { const k = shiftMonth(ym, i - 5); const m = monthSummary(s.transactions, k); return { label: MONTHS[Number(k.slice(5)) - 1].slice(0, 3), Receitas: m.income, Despesas: m.expense }; }), [s.transactions, ym]);
  const [y, m] = ym.split("-").map(Number);

  const saveTx = () => {
    if (!tx) return;
    const amount = parseNumber(tx.amount);
    if (!(amount > 0)) return toast("Informe um valor maior que zero", "⚠️");
    if (!tx.date) return toast("Informe a data", "⚠️");
    const data = { type: tx.type, amount: round2(amount), category: tx.category, date: tx.date, note: tx.note.trim() };
    if (tx.id) update("transactions", tx.id, data);
    else { const id = uid(); add("transactions", { id, ...data }); awardFinanceXp(id, data.date); }
    toast(tx.id ? "Lançamento atualizado" : "Lançamento salvo", "💸");
    setTx(null);
  };
  const saveBudget = () => {
    if (!bud) return;
    const limit = parseNumber(bud.limit);
    if (!(limit > 0)) return toast("Informe um limite maior que zero", "⚠️");
    if (!bud.id && s.budgets.some((b) => b.category === bud.category)) return toast("Já existe orçamento para essa categoria", "⚠️");
    if (bud.id) update("budgets", bud.id, { category: bud.category, limit: round2(limit) }); else add("budgets", { id: uid(), category: bud.category, limit: round2(limit) });
    toast("Orçamento salvo", "✅"); setBud(null);
  };
  const saveFg = () => {
    if (!fg) return;
    const target = parseNumber(fg.target), saved = fg.saved ? parseNumber(fg.saved) : 0;
    if (!fg.title.trim() || !(target > 0) || !(saved >= 0)) return toast("Preencha título e um valor-alvo válido", "⚠️");
    const data = { title: fg.title.trim(), target: round2(target), saved: round2(saved), deadline: fg.deadline, image: fg.image || undefined };
    if (fg.id) update("finGoals", fg.id, data); else add("finGoals", { id: uid(), ...data });
    toast("Meta financeira salva", "🏦"); setFg(null);
  };
  const deposit = () => {
    if (!dep) return;
    const v = parseNumber(dep.amount);
    const g = s.finGoals.find((x) => x.id === dep.id);
    if (!g || !Number.isFinite(v) || v === 0) return toast("Informe um valor", "⚠️");
    update("finGoals", g.id, { saved: Math.max(0, round2(g.saved + v)) });
    toast(v > 0 ? "Depósito registrado" : "Retirada registrada", "🏦"); setDep(null);
  };

  const spentBy = (c: string) => cats.find((x) => x.name === c)?.value ?? 0;

  return (
    <div>
      <PageHeader title="Finanças" sub={`Saldo total: ${money(totalBalance(s.transactions), cur)} · Reservado em metas: ${money(s.finGoals.reduce((a, g) => a + g.saved, 0), cur)}`} />
      <div className="flex items-center justify-center mb-4 gap-3">
        <div className="flex items-center gap-2">
          <button className="h-9 w-9 rounded-full bg-raised flex items-center justify-center" aria-label="Mês anterior" onClick={() => setYm(shiftMonth(ym, -1))}><ChevronLeft size={18} /></button>
          <div className="font-display font-bold capitalize w-36 text-center">{MONTHS[m - 1]} {y}</div>
          <button className="h-9 w-9 rounded-full bg-raised flex items-center justify-center" aria-label="Próximo mês" onClick={() => setYm(shiftMonth(ym, 1))}><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 mb-4">
        <Stat label="Receitas" value={<span className="text-good">{moneyShort(sum.income)}</span>} sub={money(sum.income, cur)} icon={<ArrowUpCircle size={16} />} color="good" />
        <Stat label="Despesas" value={<span className="text-bad">{moneyShort(sum.expense)}</span>} sub={money(sum.expense, cur)} icon={<ArrowDownCircle size={16} />} color="bad" />
        <Stat label="Saldo" value={<span className={sum.balance < 0 ? "text-bad" : ""}>{moneyShort(sum.balance)}</span>} sub={money(sum.balance, cur)} color="accent" />
      </div>
      <div className="grid grid-cols-3 gap-3 mb-4">
        <button className="btn-ghost" onClick={() => setTx({ type: "expense", amount: "", category: EXPENSE_CATS[0], date: todayKey(), note: "" })}><Minus size={15} />Gasto</button>
        <button className="btn-ghost" onClick={() => setTx({ type: "income", amount: "", category: INCOME_CATS[0], date: todayKey(), note: "" })}><Plus size={15} />Receita</button>
        <button className="btn-ghost" onClick={() => setFg({ title: "", target: "", saved: "", deadline: "" })}><Wallet size={15} />Meta</button>
      </div>
      <div className="mb-4 overflow-x-auto pb-1"><Segmented value={tab} onChange={setTab} options={[{ value: "overview", label: "Visão geral" }, { value: "tx", label: "Lançamentos" }, { value: "budget", label: "Orçamento" }, { value: "goals", label: "Metas" }]} /></div>

      {tab === "overview" && s.finGoals.length > 0 && (
        <section className="mb-4" aria-label="Metas financeiras">
          <h2 className="title-caps mb-2.5">Metas financeiras</h2>
          <ul className="space-y-2.5">{s.finGoals.map((g) => {
            const pct = Math.min(100, (g.saved / g.target) * 100);
            return (<li key={g.id} className="card p-3 flex items-center gap-3">
              {g.image ? <img src={g.image} alt="" className="h-11 w-11 rounded-lg object-cover shrink-0" /> : <div className="h-11 w-11 rounded-lg bg-raised flex items-center justify-center shrink-0"><Wallet size={18} className="text-faint" /></div>}
              <div className="min-w-0 flex-1"><div className="font-semibold text-sm truncate">{g.title}</div><div className="text-[11px] text-mute tabular-nums">{money(g.saved, cur)} / {money(g.target, cur)}</div><Bar value={pct} color={pct >= 100 ? "good" : "accent"} h={3} className="mt-1.5" /></div>
              <button className="h-8 px-3 rounded-full border border-warn/60 text-warn text-[11px] font-bold shrink-0" onClick={() => setDep({ id: g.id, amount: "" })} aria-label={`Contribuir com ${g.title}`}>Contribuir</button>
            </li>);
          })}</ul>
        </section>
      )}
      {tab === "overview" && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Section title="Despesas por categoria">
            {cats.length === 0 ? <Empty icon="📊" title="Sem despesas neste mês" /> : (
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="h-[170px] w-[170px] shrink-0"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={cats} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={2} stroke="none">{cats.map((_, i) => <Cell key={i} fill={tone(PIE[i % PIE.length])} />)}</Pie><Tooltip content={<ChartTip fmt={(v: number) => money(v, cur)} />} /></PieChart></ResponsiveContainer></div>
                <ul className="text-sm space-y-2 flex-1 w-full">{cats.map((c, i) => <li key={c.name} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: tone(PIE[i % PIE.length]) }} /><span className="text-mute truncate">{c.name}</span><span className="ml-auto text-xs text-faint">{sum.expense ? Math.round((c.value / sum.expense) * 100) : 0}%</span><b className="tabular-nums w-24 text-right">{money(c.value, cur)}</b></li>)}</ul>
              </div>
            )}
          </Section>
          <Section title="Receitas × despesas · 6 meses">
            <div className="h-[220px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={series} margin={{ top: 6, right: 4, left: -16, bottom: 0 }}><CartesianGrid vertical={false} /><XAxis dataKey="label" axisLine={false} tickLine={false} /><YAxis axisLine={false} tickLine={false} tickFormatter={moneyShort} /><Tooltip content={<ChartTip fmt={(v: number) => money(v, cur)} />} cursor={{ fill: "rgb(var(--raised))" }} /><Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} /><RBar dataKey="Receitas" fill={tone("good")} radius={[5, 5, 0, 0]} /><RBar dataKey="Despesas" fill={tone("bad")} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div>
          </Section>
        </div>
      )}

      {tab === "tx" && (
        <div>
          <div className="mb-3"><Segmented value={typeFilter} onChange={setTypeFilter} options={[{ value: "all", label: "Todos" }, { value: "income", label: "Receitas" }, { value: "expense", label: "Despesas" }]} /></div>
          {monthTx.length === 0 ? <div className="card"><Empty icon="🧾" title="Nenhum lançamento" text="Registre receitas e despesas para acompanhar seu saldo." action={<button className="btn-primary" onClick={() => setTx({ type: "expense", amount: "", category: EXPENSE_CATS[0], date: todayKey(), note: "" })}>Novo lançamento</button>} /></div> : (
            <ul className="space-y-2">{monthTx.map((t) => (
              <li key={t.id}><button className="card p-3.5 w-full flex items-center gap-3 text-left hover:border-faint transition" onClick={() => setTx({ id: t.id, type: t.type, amount: String(t.amount).replace(".", ","), category: t.category, date: t.date, note: t.note })} aria-label={`Editar ${t.note || t.category}`}>
                <span className={`h-10 w-10 rounded-full flex items-center justify-center ${t.type === "income" ? "bg-good/15 text-good" : "bg-bad/15 text-bad"}`}>{t.type === "income" ? <ArrowUpCircle size={20} /> : <ArrowDownCircle size={20} />}</span>
                <div className="flex-1 min-w-0"><div className="font-medium truncate">{t.note || t.category}</div><div className="text-xs text-mute">{t.category} · {fmtDateShort(t.date)}</div></div>
                <b className={`tabular-nums ${t.type === "income" ? "text-good" : "text-bad"}`}>{t.type === "income" ? "+" : "−"}{money(t.amount, cur)}</b>
              </button></li>
            ))}</ul>
          )}
        </div>
      )}

      {tab === "budget" && (
        <div>
          <div className="flex justify-between items-center mb-3"><p className="text-sm text-mute">Limites mensais por categoria de despesa.</p><button className="btn-ghost !h-9" onClick={() => setBud({ category: EXPENSE_CATS.find((c) => !s.budgets.some((b) => b.category === c)) ?? EXPENSE_CATS[0], limit: "" })}><Plus size={16} />Orçamento</button></div>
          {s.budgets.length === 0 ? <div className="card"><Empty icon="🎯" title="Sem orçamentos" text="Defina limites para categorias e veja quanto já foi gasto no mês." /></div> : (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">{s.budgets.map((b) => {
              const spent = spentBy(b.category), pct = (spent / b.limit) * 100, over = spent > b.limit;
              return (<li key={b.id}><button className="card p-4 w-full text-left" onClick={() => setBud({ id: b.id, category: b.category, limit: String(b.limit).replace(".", ",") })} aria-label={`Editar orçamento ${b.category}`}>
                <div className="flex justify-between items-center mb-2"><span className="font-semibold">{b.category}</span>{over ? <Chip color="bad">Estourou {money(spent - b.limit, cur)}</Chip> : <Chip color={pct >= 80 ? "warn" : "good"}>{Math.round(pct)}%</Chip>}</div>
                <Bar value={pct} color={over ? "bad" : pct >= 80 ? "warn" : "good"} />
                <div className="text-xs text-mute mt-2 flex justify-between"><span>Gasto: <b className="text-ink">{money(spent, cur)}</b></span><span>{over ? "Sem saldo" : `Resta ${money(b.limit - spent, cur)}`}</span></div>
              </button></li>);
            })}</ul>
          )}
        </div>
      )}

      {tab === "goals" && (
        <div>
          <div className="flex justify-between items-center mb-3"><p className="text-sm text-mute">Objetivos de economia.</p><button className="btn-ghost !h-9" onClick={() => setFg({ title: "", target: "", saved: "", deadline: "" })}><Plus size={16} />Meta financeira</button></div>
          {s.finGoals.length === 0 ? <div className="card"><Empty icon="🏦" title="Sem metas financeiras" text="Ex.: viagem, reserva de emergência, compra de um bem." /></div> : (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">{s.finGoals.map((g) => {
              const pct = Math.min(100, (g.saved / g.target) * 100);
              return (<li key={g.id} className="card p-4">
                {g.image && <img src={g.image} alt="" className="w-full h-24 object-cover rounded-lg mb-3" />}
                <div className="flex justify-between items-start gap-2"><div><div className="font-semibold">{g.title}</div>{g.deadline && <div className="text-xs text-mute">Até {fmtDateShort(g.deadline)}</div>}</div><button className="text-faint hover:text-ink" aria-label={`Editar ${g.title}`} onClick={() => setFg({ id: g.id, title: g.title, target: String(g.target).replace(".", ","), saved: String(g.saved).replace(".", ","), deadline: g.deadline, image: g.image })}><Pencil size={16} /></button></div>
                <div className="flex items-end justify-between mt-3"><b className="font-display text-xl tabular-nums">{money(g.saved, cur)}</b><span className="text-xs text-mute">de {money(g.target, cur)}</span></div>
                <Bar value={pct} color={pct >= 100 ? "good" : "accent"} className="mt-2" />
                <div className="flex items-center justify-between mt-3"><span className="text-xs text-mute">{pct >= 100 ? "🎉 Meta atingida!" : `Faltam ${money(g.target - g.saved, cur)}`}</span><button className="btn-ghost !h-8 !px-3 text-xs" onClick={() => setDep({ id: g.id, amount: "" })}>Depositar</button></div>
              </li>);
            })}</ul>
          )}
        </div>
      )}

      {/* Lançamento */}
      <Sheet open={!!tx} onClose={() => setTx(null)} title={tx?.id ? "Editar lançamento" : "Novo lançamento"}
        footer={<>{tx?.id && <button className="btn-danger mr-auto" onClick={async () => { if (await confirmDialog("Excluir este lançamento?")) { revokeXp(`tx:${tx.id}`); remove("transactions", tx.id!); setTx(null); toast("Lançamento excluído"); } }}><Trash2 size={16} />Excluir</button>}<button className="btn-ghost" onClick={() => setTx(null)}>Cancelar</button><button className="btn-primary" onClick={saveTx}>Salvar</button></>}>
        {tx && (<>
          <Segmented value={tx.type} onChange={(v) => setTx({ ...tx, type: v, category: v === "income" ? INCOME_CATS[0] : EXPENSE_CATS[0] })} options={[{ value: "expense", label: "Despesa" }, { value: "income", label: "Receita" }]} />
          <Field label="Valor"><input className="input" inputMode="decimal" placeholder="0,00" value={tx.amount} onChange={(e) => setTx({ ...tx, amount: e.target.value })} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Categoria"><select className="input" value={tx.category} onChange={(e) => setTx({ ...tx, category: e.target.value })}>{(tx.type === "income" ? INCOME_CATS : EXPENSE_CATS).map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Data"><input className="input" type="date" value={tx.date} onChange={(e) => setTx({ ...tx, date: e.target.value })} /></Field>
          </div>
          <Field label="Descrição"><input className="input" placeholder="Opcional" value={tx.note} onChange={(e) => setTx({ ...tx, note: e.target.value })} /></Field>
        </>)}
      </Sheet>
      {/* Orçamento */}
      <Sheet open={!!bud} onClose={() => setBud(null)} title={bud?.id ? "Editar orçamento" : "Novo orçamento"}
        footer={<>{bud?.id && <button className="btn-danger mr-auto" onClick={async () => { if (await confirmDialog("Excluir este orçamento?")) { remove("budgets", bud.id!); setBud(null); } }}><Trash2 size={16} />Excluir</button>}<button className="btn-ghost" onClick={() => setBud(null)}>Cancelar</button><button className="btn-primary" onClick={saveBudget}>Salvar</button></>}>
        {bud && (<><Field label="Categoria"><select className="input" value={bud.category} onChange={(e) => setBud({ ...bud, category: e.target.value })}>{EXPENSE_CATS.map((c) => <option key={c}>{c}</option>)}</select></Field><Field label="Limite mensal"><input className="input" inputMode="decimal" placeholder="0,00" value={bud.limit} onChange={(e) => setBud({ ...bud, limit: e.target.value })} /></Field></>)}
      </Sheet>
      {/* Meta financeira */}
      <Sheet open={!!fg} onClose={() => setFg(null)} title={fg?.id ? "Editar meta financeira" : "Nova meta financeira"}
        footer={<>{fg?.id && <button className="btn-danger mr-auto" onClick={async () => { if (await confirmDialog("Excluir esta meta?")) { remove("finGoals", fg.id!); setFg(null); } }}><Trash2 size={16} />Excluir</button>}<button className="btn-ghost" onClick={() => setFg(null)}>Cancelar</button><button className="btn-primary" onClick={saveFg}>Salvar</button></>}>
        {fg && (<>
          <Field label="Título"><input className="input" value={fg.title} onChange={(e) => setFg({ ...fg, title: e.target.value })} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Valor-alvo"><input className="input" inputMode="decimal" value={fg.target} onChange={(e) => setFg({ ...fg, target: e.target.value })} /></Field><Field label="Já guardado"><input className="input" inputMode="decimal" value={fg.saved} onChange={(e) => setFg({ ...fg, saved: e.target.value })} /></Field></div>
          <Field label="Prazo"><input className="input" type="date" value={fg.deadline} onChange={(e) => setFg({ ...fg, deadline: e.target.value })} /></Field>
          <Field label="Imagem" group><ImagePicker value={fg.image} onChange={(image) => setFg({ ...fg, image })} /></Field>
        </>)}
      </Sheet>
      <Sheet open={!!dep} onClose={() => setDep(null)} title="Depositar na meta" footer={<><button className="btn-ghost" onClick={() => setDep(null)}>Cancelar</button><button className="btn-primary" onClick={deposit}>Confirmar</button></>}>
        {dep && <Field label="Valor" hint="Use valor negativo para retirar."><input className="input" inputMode="decimal" placeholder="0,00" value={dep.amount} onChange={(e) => setDep({ ...dep, amount: e.target.value })} autoFocus /></Field>}
      </Sheet>
    </div>
  );
}
void ({} as Transaction); void ({} as Budget); void ({} as FinGoal);
