/** Marca própria do LIFEOS: anel de progresso aberto + "L" + ponto. Monocromática (segue o tema). */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden>
      <circle cx="256" cy="256" r="150" fill="none" stroke="rgb(var(--ink) / .14)" strokeWidth="30" />
      <path d="M256 106 A150 150 0 1 1 106 256" fill="none" stroke="rgb(var(--ink))" strokeWidth="30" strokeLinecap="round" />
      <path d="M214 196 V312 H306" fill="none" stroke="rgb(var(--ink))" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="318" cy="196" r="20" fill="rgb(var(--ink))" />
    </svg>
  );
}
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="font-extrabold text-lg tracking-[0.18em]">LIFEOS</span>
    </div>
  );
}
