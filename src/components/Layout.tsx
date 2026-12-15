import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import clsx from "clsx";
import { BarChart3, Download, Dumbbell, Flame, LayoutDashboard, Salad, Settings as Cog, Target, CheckSquare, Trophy, User, Wallet, Zap } from "lucide-react";
import { LogoMark } from "./Logo";
import { Bar, Sheet } from "./ui";
import { getState, useSettings, useStore } from "../lib/store";
import { earnedXp, levelInfo, levelTitle, habitsDue } from "../lib/logic";
import { nowTime, todayKey } from "../lib/dates";
import { promptInstall, useInstallState } from "../lib/install";
import { SyncBadge } from "./SyncBadge";

const NAV = [
  { to: "/", label: "Início", icon: LayoutDashboard, main: true },
  { to: "/habitos", label: "Hábitos", icon: Flame, main: true },
  { to: "/tarefas", label: "Tarefas", icon: CheckSquare, main: true },
  { to: "/treinos", label: "Treinos", icon: Dumbbell, main: true },
  { to: "/metas", label: "Metas", icon: Target, main: true },
  { to: "/financas", label: "Finanças", icon: Wallet },
  { to: "/alimentacao", label: "Alimentação", icon: Salad },
  { to: "/conquistas", label: "Conquistas", icon: Trophy },
  { to: "/estatisticas", label: "Estatísticas", icon: BarChart3 },
  { to: "/config", label: "Configurações", icon: Cog },
];
/** Barra inferior do celular (mesma ordem do app de referência). */
const BOTTOM = [
  { to: "/", label: "Hábitos", icon: Flame },
  { to: "/tarefas", label: "Tarefas", icon: CheckSquare },
  { to: "/treinos", label: "Treinos", icon: Dumbbell },
  { to: "/financas", label: "Finanças", icon: Wallet },
  { to: "/metas", label: "Metas", icon: Target },
  { to: "/perfil", label: "Perfil", icon: User },
];

function Avatar({ size = 36 }: { size?: number }) {
  const s = useSettings();
  return s.photo ? (
    <img src={s.photo} alt="Foto de perfil" className="rounded-full object-cover border border-line" style={{ width: size, height: size }} />
  ) : (
    <div className="rounded-full bg-raised border border-line flex items-center justify-center font-bold text-ink" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {(s.name || "V").slice(0, 1).toUpperCase()}
    </div>
  );
}


function InstallButton() {
  const st = useInstallState();
  const [ios, setIos] = useState(false);
  if (st === "none") return null;
  return (
    <>
      <button onClick={() => (st === "native" ? void promptInstall() : setIos(true))}
        className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-line bg-surface text-[13px] font-medium hover:border-faint transition">
        <Download size={14} />Instalar App
      </button>
      <Sheet open={ios} onClose={() => setIos(false)} title="Instalar no iPhone" footer={<button className="btn-primary" onClick={() => setIos(false)}>Entendi</button>}>
        <ol className="text-sm text-mute space-y-2 list-decimal pl-5">
          <li>Toque no botão <b className="text-ink">Compartilhar</b> do Safari.</li>
          <li>Escolha <b className="text-ink">Adicionar à Tela de Início</b>.</li>
          <li>Confirme em <b className="text-ink">Adicionar</b>.</li>
        </ol>
      </Sheet>
    </>
  );
}

function useReminders() {
  const enabled = useSettings().notifications;
  useEffect(() => {
    if (!enabled || typeof Notification === "undefined") return;
    const tick = () => {
      if (Notification.permission !== "granted") return;
      const t = nowTime(), today = todayKey(), s = getState();
      for (const h of habitsDue(s.habits, today)) {
        if (h.reminder !== t) continue;
        if (s.habitLogs.some((l) => l.habitId === h.id && l.date === today)) continue;
        const key = `rem:${h.id}:${today}:${t}`;
        if (sessionStorage.getItem(key)) continue;
        sessionStorage.setItem(key, "1");
        try { new Notification(`${h.icon} ${h.name}`, { body: "Hora do seu hábito. Sem desculpas.", icon: "./icon-192.png", tag: key }); } catch {}
      }
    };
    tick();
    const i = setInterval(tick, 20000);
    return () => clearInterval(i);
  }, [enabled]);
}

export function Layout({ children }: { children: ReactNode }) {
  const loc = useLocation();
  useReminders();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  const s = useSettings();
  return (
    <div className="min-h-full">
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Barra superior: marca à esquerda; sincronização, instalar e perfil à direita */}
        <header className="sticky top-0 z-30 bg-bg/90 backdrop-blur safe-t">
          <div className="flex items-center justify-between px-4 sm:px-6 h-14 max-w-3xl mx-auto w-full">
            <div><LogoMark size={30} /></div>
            {/* espaço central da barra: páginas podem exibir ali um título curto (ex.: saudação do Início) */}
            <div id="header-slot" className="flex-1 min-w-0 px-3 text-center truncate" />
            <div className="flex items-center gap-2.5">
              <SyncBadge />
              <InstallButton />
              <NavLink to="/perfil" aria-label="Perfil e configurações"><Avatar size={32} /></NavLink>
            </div>
          </div>
        </header>
        <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-2 pb-28">
          <div key={loc.pathname} className="animate-fade">{children}</div>
        </main>
      </div>

      {/* Navegação inferior (celular) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-bg/95 backdrop-blur border-t border-line safe-b" aria-label="Navegação">
        <div className="grid grid-cols-6 h-16 max-w-xl mx-auto">
          {BOTTOM.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"} className={({ isActive }) => clsx("flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition", isActive ? "text-ink" : "text-faint")}>
              {({ isActive }) => (<><n.icon size={20} strokeWidth={isActive ? 2.5 : 1.9} />{n.label}</>)}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
