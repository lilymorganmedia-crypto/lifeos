import { Cloud, CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useSyncStatus } from "../lib/sync";

const LABEL: Record<string, string> = { connecting: "Conectando", synced: "Sincronizado", syncing: "Sincronizando", offline: "Sem conexão", error: "Erro de sincronização", signedout: "Sessão encerrada" };

/** Indicador discreto no cabeçalho: só aparece se a sincronização estiver configurada. */
export function SyncBadge() {
  const st = useSyncStatus();
  const nav = useNavigate();
  if (st.state === "off") return null;
  const bad = st.state === "error" || st.state === "signedout";
  const Icon = st.state === "syncing" || st.state === "connecting" ? RefreshCw : st.state === "offline" ? CloudOff : bad ? TriangleAlert : Cloud;
  return (
    <button onClick={() => nav("/config")} aria-label={`Sincronização: ${LABEL[st.state]}`} title={LABEL[st.state]}
      className={`h-10 w-10 rounded-full flex items-center justify-center hover:bg-raised transition ${bad ? "text-bad" : st.state === "offline" ? "text-warn" : "text-mute"}`}>
      <Icon size={18} className={st.state === "syncing" || st.state === "connecting" ? "animate-spin" : ""} />
    </button>
  );
}
