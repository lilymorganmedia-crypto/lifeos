import { useState } from "react";
import { Cloud, CloudOff, RefreshCw, LogOut, PlugZap, ChevronDown } from "lucide-react";
import { connect, disconnect, getSyncConfig, resetPassword, syncNow, testConfig, testConnection, useSyncStatus } from "../lib/sync";
import { confirmDialog, toast } from "./ui";

const fmt = (t: number | null) => (t ? new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "ainda não");
const STATE_TXT: Record<string, string> = {
  off: "Desligada", connecting: "Conectando…", synced: "Sincronizado", syncing: "Sincronizando…", offline: "Sem conexão — as alterações ficam salvas e serão enviadas ao voltar a internet",
  error: "Erro de sincronização", signedout: "Sessão encerrada — entre novamente",
};

export function SyncPanel({ onConnected }: { onConnected?: () => void }) {
  const st = useSyncStatus();
  const cfg = getSyncConfig();
  const [cfgText, setCfgText] = useState("");
  const [email, setEmail] = useState(cfg?.email ?? "");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState<string>("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const needLogin = !cfg || st.state === "signedout";

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name); setMsg(null);
    try { await fn(); } catch (e: any) { setMsg({ ok: false, text: String(e?.message ?? e) }); } finally { setBusy(""); }
  };
  const doConnect = (mode: "login" | "signup") => run(mode, async () => {
    if (!email.trim() || !pass) throw new Error("Informe e-mail e senha.");
    const text = cfgText.trim() || (cfg ? JSON.stringify(cfg.firebase) : "");
    if (!text) throw new Error("Cole a configuração do Firebase.");
    await connect({ configText: text, email, password: pass, mode });
    setPass(""); setCfgText("");
    toast(mode === "signup" ? "Conta criada e sincronização ligada" : "Conectado — sincronizando", "☁️");
    onConnected?.();
  });

  return (
    <div className="space-y-4">
      {cfg && (
        <div className="flex items-start gap-3 rounded-xl bg-raised border border-line p-3.5" role="status" aria-live="polite">
          {st.state === "offline" || st.state === "error" || st.state === "signedout" ? <CloudOff size={20} className="mt-0.5 text-warn shrink-0" /> : <Cloud size={20} className="mt-0.5 text-good shrink-0" />}
          <div className="min-w-0 text-sm">
            <div className="font-semibold">{STATE_TXT[st.state] ?? st.state}</div>
            <div className="text-xs text-mute mt-0.5 break-words">{cfg.email} · projeto {cfg.firebase.projectId}</div>
            <div className="text-xs text-mute">Última sincronização: {fmt(st.lastSync)}{st.pending ? ` · ${st.pending} alteração(ões) a enviar` : ""}</div>
            {st.error && <div className="text-xs text-bad mt-1 break-words">{st.error}</div>}
          </div>
        </div>
      )}

      {needLogin && (
        <div className="space-y-3">
          {!cfg && (
            <>
              <details className="rounded-xl border border-line p-3.5 text-[13px] text-mute group">
                <summary className="cursor-pointer font-semibold text-ink flex items-center justify-between list-none">Como criar o Firebase (grátis, 5 minutos)<ChevronDown size={16} className="group-open:rotate-180 transition" /></summary>
                <ol className="list-decimal pl-5 mt-3 space-y-1.5">
                  <li>Acesse <b className="text-ink">console.firebase.google.com</b>, entre com sua conta Google e clique em <b className="text-ink">Criar projeto</b> (pode desativar o Google Analytics).</li>
                  <li>Em <b className="text-ink">Criação › Authentication</b> clique em Vamos começar, abra <b className="text-ink">E-mail/senha</b>, ative e salve.</li>
                  <li>Em <b className="text-ink">Criação › Firestore Database</b> clique em Criar banco de dados (modo produção, qualquer região). Na aba <b className="text-ink">Regras</b> cole as regras do guia (arquivo <code>firestore.rules</code>) e publique.</li>
                  <li>Em <b className="text-ink">Configurações do projeto › Geral › Seus apps</b> clique em <b className="text-ink">&lt;/&gt; (Web)</b>, registre o app e copie o bloco <code>firebaseConfig</code>. Cole abaixo.</li>
                  <li>Use <b className="text-ink">o mesmo bloco, e-mail e senha</b> no celular e no computador.</li>
                </ol>
              </details>
              <label className="block"><span className="label block mb-1.5">Configuração do Firebase (firebaseConfig)</span>
                <textarea className="input !h-28 py-3 font-mono text-xs" placeholder={'const firebaseConfig = {\n  apiKey: "...",\n  projectId: "...",\n  ...\n};'} value={cfgText} onChange={(e) => setCfgText(e.target.value)} aria-label="Configuração do Firebase" />
              </label>
            </>
          )}
          <label className="block"><span className="label block mb-1.5">E-mail</span><input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail da sincronização" /></label>
          <label className="block"><span className="label block mb-1.5">Senha</span><input className="input" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} aria-label="Senha da sincronização" onKeyDown={(e) => e.key === "Enter" && doConnect("login")} /></label>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={!!busy} onClick={() => doConnect("login")}>{busy === "login" ? "Entrando…" : "Entrar"}</button>
            <button className="btn-ghost flex-1" disabled={!!busy} onClick={() => doConnect("signup")}>{busy === "signup" ? "Criando…" : "Criar conta"}</button>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {!cfg && cfgText.trim() && <button className="text-xs text-mute underline" disabled={!!busy} onClick={() => run("cfg", async () => { const r = await testConfig(cfgText); setMsg({ ok: r.ok, text: r.message }); })}>Testar configuração</button>}
            {email && <button className="text-xs text-mute underline" disabled={!!busy} onClick={() => run("reset", async () => { await resetPassword(email); setMsg({ ok: true, text: "E-mail de redefinição enviado." }); })}>Esqueci a senha</button>}
            {cfg && <button className="text-xs text-mute underline" onClick={() => run("off", async () => { await disconnect(); })}>Trocar configuração</button>}
          </div>
        </div>
      )}

      {cfg && !needLogin && (
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => { syncNow(); toast("Sincronizando…", "☁️"); }}><RefreshCw size={15} />Sincronizar agora</button>
          <button className="btn-ghost" disabled={!!busy} onClick={() => run("test", async () => { const r = await testConnection(); setMsg({ ok: r.ok, text: r.message }); })}><PlugZap size={15} />{busy === "test" ? "Testando…" : "Testar conexão"}</button>
          <button className="btn-danger" onClick={async () => { if (await confirmDialog("Desconectar este aparelho? Os dados continuam salvos aqui e na nuvem; só para de sincronizar.", "Desconectar")) await disconnect(); }}><LogOut size={15} />Desconectar</button>
        </div>
      )}
      {msg && <p className={`text-sm ${msg.ok ? "text-good" : "text-bad"}`} role="alert">{msg.text}</p>}
    </div>
  );
}
