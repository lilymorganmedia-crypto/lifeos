import { useState } from "react";
import { Logo } from "./Logo";
import { add, loadSnapshot, updateSettings, useSettings, getState } from "../lib/store";
import { buildDemo, DEFAULT_REWARDS } from "../lib/demo";
import { SyncPanel } from "./SyncPanel";

export function Onboarding() {
  const s = useSettings();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sync, setSync] = useState(false);
  if (s.onboarded) return null;
  const start = (demo: boolean) => {
    if (busy) return;
    setBusy(true);
    const n = name.trim();
    if (demo) void loadSnapshot(buildDemo(n || "Visitante"));
    else {
      if (!getState().rewards.length) DEFAULT_REWARDS().forEach((r) => add("rewards", r));
      updateSettings({ name: n, onboarded: true });
    }
  };
  return (
    <div className="fixed inset-0 z-[70] bg-bg overflow-y-auto safe-t safe-b" role="dialog" aria-modal="true" aria-label="Boas-vindas">
      <div className="min-h-full flex items-center justify-center p-5">
        <div className="w-full max-w-md animate-rise">
          <Logo size={44} />
          <h1 className="text-4xl font-bold mt-8 leading-[1.05]">Sem conforto.<br /><span className="text-mute">Sem desculpas.</span></h1>
          <p className="text-mute mt-3">Hábitos, metas, tarefas, finanças e alimentação num só lugar. 100% gratuito, funciona offline e seus dados ficam no seu dispositivo.</p>
          <label className="block mt-8">
            <span className="label block mb-1.5">Como devemos te chamar?</span>
            <input className="input" placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && start(false)} autoFocus />
          </label>
          <div className="mt-5 space-y-3">
            <button className="btn-primary w-full h-12" onClick={() => start(false)}>Começar do zero</button>
            <button className="btn-ghost w-full h-12" onClick={() => start(true)}>Explorar com dados de exemplo</button>
          </div>
          <button className="mt-5 w-full text-center text-sm text-mute underline" onClick={() => setSync((v) => !v)} aria-expanded={sync}>Já uso o LIFEOS em outro aparelho — entrar e sincronizar</button>
          {sync && <div className="mt-4 card p-4"><SyncPanel onConnected={() => setBusy(false)} /><p className="text-[11px] text-faint mt-3">Depois de entrar, seus dados chegam sozinhos e esta tela fecha. Conta nova? Toque em "Começar do zero".</p></div>}
          <p className="text-[11px] text-faint mt-4">Você pode apagar os dados de exemplo a qualquer momento em Configurações.</p>
        </div>
      </div>
    </div>
  );
}
