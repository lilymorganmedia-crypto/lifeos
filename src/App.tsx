import { useEffect } from "react";
import { HashRouter, Route, Routes, Navigate } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Overlays } from "./components/ui";
import { Onboarding } from "./components/Onboarding";
import { useSettings } from "./lib/store";
import Dashboard from "./pages/Dashboard";
import Habits from "./pages/Habits";
import Goals from "./pages/Goals";
import Tasks from "./pages/Tasks";
import Finance from "./pages/Finance";
import Nutrition from "./pages/Nutrition";
import Rewards from "./pages/Rewards";
import Stats from "./pages/Stats";
import Settings from "./pages/Settings";
import Workouts from "./pages/Workouts";
import Profile from "./pages/Profile";

function ThemeSync() {
  const theme = useSettings().theme;
  useEffect(() => {
    const apply = () => {
      const t = theme === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : theme;
      document.documentElement.setAttribute("data-theme", t);
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "light" ? "#F5F5F1" : "#0A0A0B");
    };
    apply();
    try { localStorage.setItem("lifeos-theme", theme); } catch {}
    if (theme === "system") { const m = matchMedia("(prefers-color-scheme: light)"); m.addEventListener("change", apply); return () => m.removeEventListener("change", apply); }
  }, [theme]);
  return null;
}

export default function App() {
  return (
    <HashRouter>
      <ThemeSync />
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/habitos" element={<Habits />} />
          <Route path="/metas" element={<Goals />} />
          <Route path="/tarefas" element={<Tasks />} />
          <Route path="/financas" element={<Finance />} />
          <Route path="/treinos" element={<Workouts />} />
          <Route path="/perfil" element={<Profile />} />
          <Route path="/alimentacao" element={<Nutrition />} />
          <Route path="/conquistas" element={<Rewards />} />
          <Route path="/estatisticas" element={<Stats />} />
          <Route path="/config" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
      <Onboarding />
      <Overlays />
    </HashRouter>
  );
}
