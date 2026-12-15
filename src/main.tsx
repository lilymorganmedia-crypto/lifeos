import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { initStore } from "./lib/store";
import { registerSW } from "virtual:pwa-register";

initStore().then(() => {
  // sincronização: só carrega o Firebase se o usuário já configurou (o app abre normalmente mesmo offline)
  if (localStorage.getItem("lifeos-sync-config")) void import("./lib/sync").then((m) => m.autoStart());
  createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
});
try { registerSW({ immediate: true }); } catch {}
