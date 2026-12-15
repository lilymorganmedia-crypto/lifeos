import { useSyncExternalStore } from "react";

/**
 * Captura global do evento "beforeinstallprompt". O navegador dispara o evento uma única vez, cedo;
 * se só a tela de Configurações escutasse, ele seria perdido. Aqui o evento fica guardado e qualquer
 * tela (botão "Instalar App" do topo, Configurações) pode usá-lo.
 */
let evt: any = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); evt = e; emit(); });
  window.addEventListener("appinstalled", () => { evt = null; emit(); });
}
export const isStandalone = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true);
export const isIOS = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent) && !(window as any).MSStream;

export type InstallState = "native" | "ios" | "none";
const snapshot = (): InstallState => (isStandalone() ? "none" : evt ? "native" : isIOS() ? "ios" : "none");
export const useInstallState = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, snapshot, () => "none" as InstallState);

export async function promptInstall(): Promise<boolean> {
  if (!evt) return false;
  evt.prompt();
  const r = await evt.userChoice;
  evt = null; emit();
  return r?.outcome === "accepted";
}
