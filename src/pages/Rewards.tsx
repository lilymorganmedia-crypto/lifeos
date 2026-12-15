import { useMemo, useState } from "react";
import { Gift, Lock, Plus, Trash2, Zap } from "lucide-react";
import { Bar, Chip, Empty, Field, PageHeader, Ring, Section, Sheet, confirmDialog, toast } from "../components/ui";
import { add, remove, uid, useStore } from "../lib/store";
import { claimChallenge, redeemReward } from "../lib/actions";
import { BADGES, badgeCtx, earnedXp, levelInfo, levelTitle, weeklyChallenges } from "../lib/logic";
import { fmtDateShort, todayKey } from "../lib/dates";

const tierStyle = { bronze: "from-[#b7791f]/30", prata: "from-[#a1a1aa]/30", ouro: "from-[#facc15]/35" } as const;

export default function Rewards() {
  const s = useStore((x) => x);
  const [form, setForm] = useState<{ title: string; cost: string; icon: string } | null>(null);
  const today = todayKey();
  const xp = earnedXp(s);
  const balance = s.xpLog.reduce((a, x) => a + x.amount, 0);
  const li = levelInfo(xp);
  const ctx = useMemo(() => badgeCtx(s, today), [s, today]);
  const challenges = useMemo(() => weeklyChallenges(s, today), [s, today]);
  const unlocked = BADGES.filter((b) => b.test(s, ctx)).length;
  const recent = [...s.xpLog].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);

  const saveReward = () => {
    if (!form) return;
    const cost = Math.round(Number(form.cost));
    if (!form.title.trim() || !(cost > 0)) return toast("Informe nome e custo em XP", "⚠️");
    add("rewards", { id: uid(), title: form.title.trim(), cost, icon: form.icon || "🎁", redeemed: [] });
    setForm(null); toast("Recompensa criada", "🎁");
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Conquistas" sub="XP, níveis, medalhas, desafios e recompensas." />
      <section className="card p-5 sm:p-6 relative overflow-hidden animate-rise">
        <div className="absolute -left-10 -top-10 h-48 w-48 rounded-full bg-accent/10 blur-3xl" aria-hidden />
        <div className="relative flex items-center gap-5">
          <Ring value={li.pct} size={116} stroke={12} color="accent"><div><div className="label !text-[9px]">Nível</div><div className="font-display text-4xl font-bold leading-none">{li.level}</div></div></Ring>
          <div className="flex-1 min-w-0">
            <div className="font-display text-xl font-bold">{levelTitle(li.level)}</div>
            <div className="text-sm text-mute mt-0.5">{xp} XP no total · saldo para resgates: <b className="text-ink">{balance} XP</b></div>
            <Bar value={li.pct} className="mt-3" />
            <div className="text-xs text-faint mt-1.5 tabular-nums">{li.into} / {li.need} XP para o nível {li.level + 1}</div>
          </div>
        </div>
      </section>

      <Section title="Desafios da semana" action={<span className="text-[11px] text-faint">Reinicia toda segunda</span>}>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {challenges.map((c) => {
            const ok = c.value >= c.target;
            return (
              <li key={c.id} className="rounded-xl bg-raised border border-line p-3.5">
                <div className="flex items-center gap-3">
                  <span className="text-2xl" aria-hidden>{c.icon}</span>
                  <div className="flex-1 min-w-0"><div className="font-semibold text-sm">{c.title}</div><div className="text-xs text-mute">{c.desc}</div></div>
                  <Chip color="accent"><Zap size={11} />+{c.xp}</Chip>
                </div>
                <Bar value={(c.value / c.target) * 100} color={c.claimed || ok ? "good" : "accent"} className="mt-3" h={6} />
                <div className="flex items-center justify-between mt-2">
                  <span className="text-xs text-mute tabular-nums">{Math.min(c.value, c.target)}/{c.target}</span>
                  {c.claimed ? <span className="text-xs text-good font-semibold">✓ Resgatado</span> : <button className="btn-primary !h-8 !px-3 text-xs" disabled={!ok} onClick={() => { claimChallenge(c.claimId, c.xp, c.title); toast(`+${c.xp} XP`, "🏆"); }}>Resgatar XP</button>}
                </div>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title={`Medalhas · ${unlocked}/${BADGES.length}`}>
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {BADGES.map((b) => {
            const on = b.test(s, ctx); const [v, t] = b.progress?.(s, ctx) ?? [on ? 1 : 0, 1];
            return (
              <li key={b.id} className={`rounded-xl border p-3 text-center bg-gradient-to-b to-transparent ${on ? `${tierStyle[b.tier]} border-line` : "border-line bg-raised opacity-70"}`} aria-label={`${b.title}: ${on ? "conquistada" : "bloqueada"}`}>
                <div className={`text-3xl ${on ? "" : "grayscale opacity-60"}`} aria-hidden>{on ? b.icon : <Lock className="mx-auto text-faint" size={28} />}</div>
                <div className="text-sm font-semibold mt-1.5 leading-tight">{b.title}</div>
                <div className="text-[11px] text-mute mt-1 leading-snug">{b.desc}</div>
                {!on && <Bar value={(v / t) * 100} className="mt-2" h={4} />}
                <div className="mt-1.5 text-[10px] uppercase tracking-wider font-bold text-faint">{b.tier}</div>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Recompensas" action={<button className="text-accent text-xs font-semibold" onClick={() => setForm({ title: "", cost: "100", icon: "🎁" })}>+ Nova</button>}>
        {s.rewards.length === 0 ? <Empty icon="🎁" title="Crie suas recompensas" text="Troque XP por prêmios que você mesmo define." /> : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {s.rewards.map((r) => {
              const can = balance >= r.cost;
              return (
                <li key={r.id} className="rounded-xl bg-raised border border-line p-3.5 flex items-center gap-3">
                  <span className="text-2xl" aria-hidden>{r.icon}</span>
                  <div className="flex-1 min-w-0"><div className="font-semibold text-sm truncate">{r.title}</div><div className="text-xs text-mute">{r.cost} XP{r.redeemed.length ? ` · resgatada ${r.redeemed.length}x` : ""}</div></div>
                  <button className="btn-primary !h-9 !px-3 text-xs" disabled={!can} onClick={() => { if (redeemReward(r.id)) toast(`Aproveite: ${r.title}`, r.icon); }}><Gift size={14} />Resgatar</button>
                  <button aria-label={`Excluir ${r.title}`} className="text-faint hover:text-bad" onClick={async () => { if (await confirmDialog(`Excluir a recompensa "${r.title}"?`)) remove("rewards", r.id); }}><Trash2 size={16} /></button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Últimos ganhos de XP">
        {recent.length === 0 ? <p className="text-sm text-mute">Conclua hábitos e tarefas para ganhar XP.</p> : (
          <ul className="divide-y divide-line text-sm">{recent.map((x) => <li key={x.id} className="py-2 flex items-center gap-3"><span className="text-xs text-faint w-12">{fmtDateShort(x.date)}</span><span className="flex-1 truncate">{x.reason}</span><b className={`tabular-nums ${x.amount < 0 ? "text-bad" : "text-accent"}`}>{x.amount > 0 ? "+" : ""}{x.amount}</b></li>)}</ul>
        )}
      </Section>

      <Sheet open={!!form} onClose={() => setForm(null)} title="Nova recompensa" footer={<><button className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button><button className="btn-primary" onClick={saveReward}>Criar</button></>}>
        {form && (<>
          <Field label="Recompensa"><input className="input" placeholder="Ex.: Pedir uma pizza" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Custo (XP)"><input className="input" type="number" min={1} value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} /></Field><Field label="Emoji"><input className="input" maxLength={2} value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} /></Field></div>
        </>)}
      </Sheet>
    </div>
  );
}
void Plus;
