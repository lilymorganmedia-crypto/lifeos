import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { X } from "lucide-react";

export const tone = (c: string) =>
  ({ accent: "rgb(var(--accent))", good: "rgb(var(--good))", info: "rgb(var(--info))", violet: "rgb(var(--violet))", warn: "rgb(var(--warn))", bad: "rgb(var(--bad))" } as Record<string, string>)[c] ?? "rgb(var(--accent))";
export const TONES = ["accent", "good", "info", "violet", "warn", "bad"];
/** "rgb(var(--x))" -> "rgb(var(--x) / a)" */
export const toneA = (c: string, a: number) => tone(c).replace(")", ` / ${a})`);

export function Spinner({ size = 28 }: { size?: number }) {
  return <div className="spinner" style={{ width: size, height: size }} role="status" aria-label="Carregando" />;
}

// ---------- Progresso ----------
export function Ring({ value, size = 96, stroke = 6, color = "accent", children, label, track = true }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode; label?: string; track?: boolean }) {
  const v = Math.max(0, Math.min(100, value));
  // o arco se desenha ao abrir: começa em 0 e transita até o valor
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(v));
    return () => cancelAnimationFrame(id);
  }, [v]);
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(v)}%`}>
      <svg width={size} height={size} className="-rotate-90">
        {track && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--ink) / .08)" strokeWidth={stroke} />}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone(color)} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - shown / 100)} style={{ transition: "stroke-dashoffset 1s cubic-bezier(.4,0,.2,1)" }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-center">{children}</div>
    </div>
  );
}
export function Bar({ value, color = "accent", h = 4, className }: { value: number; color?: string; h?: number; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={clsx("w-full rounded-full overflow-hidden", className)} style={{ height: h, background: "rgb(var(--ink) / .1)" }} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full" style={{ width: `${v}%`, background: tone(color), transition: "width .6s cubic-bezier(.4,0,.2,1)" }} />
    </div>
  );
}

// ---------- Estrutura ----------
export function PageHeader({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-5 animate-rise">
      <div className="min-w-0">
        <h1 className="text-[24px] sm:text-3xl font-extrabold leading-none tracking-tight uppercase">{title}</h1>
        {sub && <p className="text-[13px] text-mute mt-1.5">{sub}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
export function Quote({ children }: { children: ReactNode }) {
  return <p className="text-[13px] italic text-mute mb-4 animate-rise">“{children}”</p>;
}
export function Section({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx("card-pad animate-rise", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between mb-4 gap-2">
          {title && <h2 className="title-caps">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Stat({ label, value, sub, color, icon }: { label: string; value: ReactNode; sub?: ReactNode; color?: string; icon?: ReactNode }) {
  return (
    <div className="card p-4 animate-rise">
      <div className="flex items-center justify-between gap-2">
        <span className="label truncate">{label}</span>
        {icon && <span className="shrink-0" style={{ color: color && color !== "accent" ? tone(color) : "rgb(var(--mute))" }}>{icon}</span>}
      </div>
      <div className="text-2xl sm:text-[28px] font-extrabold mt-2.5 leading-none tabular-nums tracking-tight">{value}</div>
      {sub && <div className="text-xs text-mute mt-2">{sub}</div>}
    </div>
  );
}
export function Empty({ icon, title, text, action }: { icon: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="text-center py-10 px-4">
      <div className="text-4xl mb-2" aria-hidden>{icon}</div>
      <p className="font-bold">{title}</p>
      {text && <p className="text-sm text-mute mt-1 max-w-xs mx-auto">{text}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
/** Controle segmentado. "pill": seleção branca (HOJE | SEMANA). "tabs": barra com ícones (Treinos | Dieta). */
export function Segmented<T extends string>({ value, onChange, options, className, full, variant = "pill" }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: ReactNode }[]; className?: string; full?: boolean; variant?: "pill" | "tabs" }) {
  return (
    <div className={clsx("inline-flex p-1 rounded-2xl bg-raised border border-line", full && "flex w-full", className)} role="tablist">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button key={o.value} role="tab" aria-selected={on} onClick={() => onChange(o.value)}
            className={clsx("inline-flex items-center justify-center gap-2 px-4 h-9 rounded-xl text-[12px] font-semibold uppercase tracking-wide transition whitespace-nowrap", full && "flex-1",
              variant === "pill" ? (on ? "bg-accent text-accent-ink" : "text-mute hover:text-ink") : (on ? "bg-bg text-ink border border-line" : "text-mute hover:text-ink border border-transparent"))}>
            {o.icon}{o.label}
          </button>
        );
      })}
    </div>
  );
}
export function Field({ label, children, hint, group }: { label: string; children: ReactNode; hint?: string; group?: boolean }) {
  const body = (<>
    <span className="block mb-1.5 text-[13px] text-mute">{label}</span>
    {children}
    {hint && <span className="text-[11px] text-faint mt-1.5 block">{hint}</span>}
  </>);
  // `group`: campos com vários botões não podem ficar dentro de <label> (o primeiro botão herdaria o nome do rótulo)
  return group ? <div role="group" aria-label={label}>{body}</div> : <label className="block">{body}</label>;
}
export function Check({ checked, onChange, color = "accent", label, size = 22, disabled }: { checked: boolean; onChange: () => void; color?: string; label: string; size?: number; disabled?: boolean }) {
  const col = tone(color);
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} aria-disabled={disabled || undefined} disabled={disabled}
      onClick={(e) => { e.stopPropagation(); onChange(); }}
      className="shrink-0 border flex items-center justify-center transition active:scale-90 disabled:cursor-default"
      style={{ width: size, height: size, borderRadius: Math.max(5, size * 0.28), borderColor: checked ? col : "rgb(var(--ink) / .22)", background: checked ? col : "transparent", opacity: disabled && !checked ? 0.45 : 1 }}>
      {checked && (
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke="rgb(var(--accent-ink))" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className="animate-pop"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      )}
    </button>
  );
}

// ---------- Modal ----------
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  // portal: fora da área animada da página, para ficar SEMPRE acima da barra inferior e do cabeçalho
  return createPortal(
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[3px] animate-fade" onClick={onClose} />
      <div ref={ref} className="relative w-full sm:max-w-md max-h-[90dvh] flex flex-col bg-surface border border-line rounded-3xl animate-sheet shadow-2xl">
        <div className="flex items-center justify-between px-5 pt-5 pb-3 gap-3">
          <h2 className="text-lg font-bold truncate">{title}</h2>
          <button onClick={onClose} aria-label="Fechar" className="h-8 w-8 shrink-0 rounded-full flex items-center justify-center text-mute hover:text-ink hover:bg-raised"><X size={18} /></button>
        </div>
        <div className="px-5 pb-4 overflow-y-auto space-y-4">{children}</div>
        {footer && <div className="px-5 py-4 flex gap-3 safe-b [&>button:not(.mr-auto)]:flex-1">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

// ---------- Toast & confirmação (globais) ----------
type ToastMsg = { id: number; text: string; icon?: string };
let toastSet: ((fn: (t: ToastMsg[]) => ToastMsg[]) => void) | null = null;
let tid = 0;
export function toast(text: string, icon?: string) {
  const id = ++tid;
  toastSet?.((t) => [...t, { id, text, icon }]);
  setTimeout(() => toastSet?.((t) => t.filter((x) => x.id !== id)), 2800);
}
let confirmFn: ((o: { text: string; confirm?: string }) => Promise<boolean>) | null = null;
export const confirmDialog = (text: string, confirm = "Excluir") => (confirmFn ? confirmFn({ text, confirm }) : Promise.resolve(window.confirm(text)));

export function Overlays() {
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [conf, setConf] = useState<{ text: string; confirm?: string; res: (b: boolean) => void } | null>(null);
  useEffect(() => {
    toastSet = setToasts;
    confirmFn = (o) => new Promise((res) => setConf({ ...o, res }));
    return () => { toastSet = null; confirmFn = null; };
  }, []);
  const close = (v: boolean) => { conf?.res(v); setConf(null); };
  return (
    <>
      <div className="fixed left-0 right-0 top-16 z-[70] flex flex-col items-center gap-2 pointer-events-none px-4" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="animate-pop pointer-events-none bg-ink text-bg rounded-full px-4 py-2.5 text-sm font-semibold shadow-xl flex items-center gap-2">
            {t.icon && <span>{t.icon}</span>}{t.text}
          </div>
        ))}
      </div>
      <Sheet open={!!conf} onClose={() => close(false)} title="Confirmar"
        footer={<><button className="btn-ghost" onClick={() => close(false)}>Cancelar</button><button className="btn-danger" onClick={() => close(true)}>{conf?.confirm ?? "Excluir"}</button></>}>
        <p className="text-sm text-mute">{conf?.text}</p>
      </Sheet>
    </>
  );
}

export const Chip = ({ children, color, className }: { children: ReactNode; color?: string; className?: string }) => (
  <span className={clsx("chip", className)} style={color ? { color: tone(color), borderColor: toneA(color, 0.35), background: toneA(color, 0.1) } : undefined}>{children}</span>
);

export function ChartTip({ active, payload, label, fmt }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-xl">
      {label != null && <div className="text-mute mb-1">{label}</div>}
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: p.color || p.payload?.fill }} /><span className="text-mute">{p.name}</span><b className="ml-auto pl-3 tabular-nums">{fmt ? fmt(p.value, p.name) : p.value}</b></div>
      ))}
    </div>
  );
}
