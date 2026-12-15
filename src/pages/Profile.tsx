import { Link } from "react-router-dom";
import { BarChart3, ChevronRight, Flame, Salad, Settings as Cog, Trophy, Zap } from "lucide-react";
import { Bar, PageHeader } from "../components/ui";
import { earnedXp, levelInfo, levelTitle } from "../lib/logic";
import { useSettings, useStore } from "../lib/store";

const LINKS = [
  { to: "/habitos", label: "Gerenciar hábitos", sub: "Criar, editar, arquivar e ver sequências", icon: Flame },
  { to: "/alimentacao", label: "Alimentação", sub: "Refeições, macros e histórico", icon: Salad },
  { to: "/conquistas", label: "Conquistas", sub: "XP, medalhas, desafios e recompensas", icon: Trophy },
  { to: "/estatisticas", label: "Estatísticas", sub: "Sua evolução ao longo do tempo", icon: BarChart3 },
  { to: "/config", label: "Configurações", sub: "Tema, metas nutricionais, backup e sincronização", icon: Cog },
];

export default function Profile() {
  const s = useSettings();
  const xp = useStore((st) => earnedXp(st));
  const li = levelInfo(xp);
  return (
    <div>
      <PageHeader title="Perfil" />
      <div className="card p-4 flex items-center gap-4 mb-4">
        {s.photo ? <img src={s.photo} alt="Foto de perfil" className="h-16 w-16 rounded-full object-cover border border-line" /> : <div className="h-16 w-16 rounded-full bg-raised border border-line flex items-center justify-center text-2xl font-bold">{(s.name || "V").slice(0, 1).toUpperCase()}</div>}
        <div className="min-w-0 flex-1">
          <div className="text-lg font-bold truncate">{s.name || "Você"}</div>
          <div className="flex items-center justify-between text-xs text-mute mt-1"><span className="font-semibold text-ink flex items-center gap-1"><Zap size={13} />Nível {li.level}</span><span>{levelTitle(li.level)}</span></div>
          <Bar value={li.pct} className="mt-2" />
          <div className="text-[11px] text-faint mt-1 tabular-nums">{li.into} / {li.need} XP</div>
        </div>
      </div>
      <ul className="space-y-2.5">
        {LINKS.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="card p-4 flex items-center gap-3.5 hover:border-faint transition">
              <l.icon size={20} className="shrink-0" />
              <div className="min-w-0 flex-1"><div className="font-semibold text-[15px]">{l.label}</div><div className="text-xs text-mute truncate">{l.sub}</div></div>
              <ChevronRight size={18} className="text-faint shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
