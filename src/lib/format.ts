export const money = (n: number, currency = "BRL") =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency, maximumFractionDigits: 2 }).format(n);
export const moneyShort = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (a >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
};
export const num = (n: number) => new Intl.NumberFormat("pt-BR").format(Math.round(n));
export const pct = (n: number) => `${Math.round(n)}%`;
export function parseNumber(s: string): number {
  const t = s.trim().replace(/\s/g, "").replace(/^R\$/, "");
  if (!t) return NaN;
  // "1.234,56" (pt-BR) | "1.000" / "1.234.567" (milhares) | "1234.56" (ponto decimal)
  let normalized = t;
  if (t.includes(",")) normalized = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) normalized = t.replace(/\./g, "");
  return /^-?\d*\.?\d+$/.test(normalized) ? Number(normalized) : NaN;
}
export const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? "Boa madrugada" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
};
