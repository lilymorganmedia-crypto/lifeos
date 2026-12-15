import { useEffect, useRef, useState } from "react";
import { Download, Upload, Trash2, Bell, Camera, Smartphone } from "lucide-react";
import { PageHeader, Section, Segmented, Field, confirmDialog, toast } from "../components/ui";
import { exportData, getState, importData, loadSnapshot, resetAll, updateSettings, useSettings } from "../lib/store";
import { buildDemo } from "../lib/demo";
import { download, toCsv } from "../lib/download";
import { todayKey } from "../lib/dates";
import { SyncPanel } from "../components/SyncPanel";
import { isSyncConfigured } from "../lib/sync";
import { promptInstall, useInstallState } from "../lib/install";

async function resizeImage(file: File, max = 256): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Imagem inválida")); i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}

export default function Settings() {
  const s = useSettings();
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(s.name);
  const inst = useInstallState();
  const synced = isSyncConfigured();
  const everywhere = synced ? " Com a sincronização ligada, isso vale para TODOS os aparelhos conectados." : "";
  const [perm, setPerm] = useState(typeof Notification !== "undefined" ? Notification.permission : "unsupported");

  const toggleNotif = async () => {
    if (s.notifications) { updateSettings({ notifications: false }); return; }
    if (typeof Notification === "undefined") return toast("Este navegador não suporta notificações", "⚠️");
    const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    setPerm(p);
    if (p === "granted") { updateSettings({ notifications: true }); toast("Lembretes ativados", "🔔"); }
    else toast("Permissão negada no navegador", "⚠️");
  };
  const csvs = () => {
    const st = getState(); const d = todayKey();
    download(`lifeos-habitos-${d}.csv`, toCsv([["Hábito", "Data"], ...st.habitLogs.map((l) => [st.habits.find((h) => h.id === l.habitId)?.name ?? "", l.date])]), "text/csv");
    download(`lifeos-tarefas-${d}.csv`, toCsv([["Título", "Prazo", "Prioridade", "Categoria", "Concluída", "Concluída em"], ...st.tasks.map((t) => [t.title, t.due, t.priority, t.category, t.done ? "sim" : "não", t.doneAt])]), "text/csv");
    download(`lifeos-financas-${d}.csv`, toCsv([["Data", "Tipo", "Categoria", "Valor", "Descrição"], ...st.transactions.map((t) => [t.date, t.type === "income" ? "Receita" : "Despesa", t.category, String(t.amount).replace(".", ","), t.note])]), "text/csv");
    download(`lifeos-alimentacao-${d}.csv`, toCsv([["Data", "Refeição", "Descrição", "kcal", "Proteína", "Carbo", "Gordura"], ...st.meals.map((m) => [m.date, m.type, m.name, m.kcal, m.protein, m.carbs, m.fat])]), "text/csv");
    toast("CSVs exportados", "📄");
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title="Configurações" />
      <Section title="Perfil">
        <div className="flex items-center gap-4">
          <button className="relative shrink-0" onClick={() => photoRef.current?.click()} aria-label="Alterar foto">
            {s.photo ? <img src={s.photo} alt="Foto de perfil" className="h-20 w-20 rounded-full object-cover border border-line" /> : <div className="h-20 w-20 rounded-full bg-raised border border-line flex items-center justify-center font-display text-3xl font-bold text-accent">{(s.name || "V").slice(0, 1).toUpperCase()}</div>}
            <span className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full bg-accent text-accent-ink flex items-center justify-center"><Camera size={15} /></span>
          </button>
          <input ref={photoRef} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { updateSettings({ photo: await resizeImage(f) }); toast("Foto atualizada", "📷"); } catch { toast("Não foi possível ler a imagem", "⚠️"); } e.target.value = ""; }} />
          <div className="flex-1 space-y-2">
            <Field label="Nome"><input className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() !== s.name && updateSettings({ name: name.trim() })} /></Field>
            {s.photo && <button className="text-xs text-bad font-semibold" onClick={() => updateSettings({ photo: "" })}>Remover foto</button>}
          </div>
        </div>
      </Section>
      <Section title="Aparência">
        <Segmented value={s.theme} onChange={(t) => updateSettings({ theme: t })} options={[{ value: "dark", label: "Escuro" }, { value: "light", label: "Claro" }, { value: "system", label: "Sistema" }]} />
      </Section>
      <Section title="Notificações">
        <div className="flex items-center justify-between gap-4">
          <div><div className="font-medium flex items-center gap-2"><Bell size={16} />Lembretes de hábitos</div><p className="text-xs text-mute mt-1">Avisos no horário definido em cada hábito. Funcionam com o app aberto ou instalado em segundo plano; navegadores podem pausar abas inativas.</p>{perm === "denied" && <p className="text-xs text-bad mt-1">Bloqueado no navegador. Libere nas permissões do site.</p>}</div>
          <button role="switch" aria-checked={s.notifications} aria-label="Ativar lembretes" onClick={toggleNotif} className={`h-7 w-12 rounded-full relative transition shrink-0 ${s.notifications ? "bg-accent" : "bg-raised border border-line"}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-ink transition-all ${s.notifications ? "left-[22px]" : "left-0.5"}`} /></button>
        </div>
      </Section>
      <Section title="Sincronização (experimental)">
        <p className="text-[13px] text-mute mb-3">Mantém celular e computador iguais, automaticamente, usando a sua própria conta gratuita do Firebase. Funciona offline: as alterações são enviadas quando a internet voltar. <b className="text-ink">Recurso em testes: faça um backup antes de ligar.</b></p>
        <SyncPanel />
      </Section>
      <Section title="Dados e backup">
        <p className="text-sm text-mute mb-3">Todos os dados ficam apenas neste dispositivo (IndexedDB). Faça backups regulares.</p>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <button className="btn-ghost" onClick={() => { download(`lifeos-backup-${todayKey()}.json`, exportData()); toast("Backup exportado", "💾"); }}><Download size={16} />Exportar backup (JSON)</button>
          <button className="btn-ghost" onClick={() => fileRef.current?.click()}><Upload size={16} />Restaurar backup</button>
          <button className="btn-ghost" onClick={csvs}><Download size={16} />Exportar planilhas (CSV)</button>
          <button className="btn-ghost" onClick={async () => { if (await confirmDialog("Isto substitui TODOS os seus dados atuais pelos dados de exemplo. Continuar?" + everywhere, "Substituir")) { await loadSnapshot(buildDemo(s.name || "Visitante")); toast("Dados de exemplo carregados", "🧪"); } }}>Carregar dados de exemplo</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
          if (!(await confirmDialog("Restaurar este backup substitui todos os dados atuais. Continuar?" + everywhere, "Restaurar"))) return;
          try { await importData(await f.text()); toast("Backup restaurado", "✅"); } catch (err: any) { toast(err?.message ?? "Arquivo inválido", "⚠️"); }
        }} />
        <button className="btn-danger w-full mt-3" onClick={async () => { if (await confirmDialog("Apagar TODOS os dados do LIFEOS? Não é possível desfazer." + everywhere, "Apagar tudo")) { await resetAll(); toast("Dados apagados"); } }}><Trash2 size={16} />Apagar todos os dados</button>
      </Section>
      {inst === "native" && <Section title="Instalar"><button className="btn-primary w-full" onClick={() => void promptInstall()}><Smartphone size={16} />Instalar LIFEOS neste dispositivo</button></Section>}
      <p className="text-xs text-faint text-center pb-4">LIFEOS 1.0 · gratuito, sem anúncios, sem conta · seus dados nunca saem do dispositivo</p>
    </div>
  );
}
