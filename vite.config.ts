import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { viteSingleFile } from "vite-plugin-singlefile";

const single = process.env.SINGLE === "1";

export default defineConfig({
  base: "./",
  resolve: { alias: single ? { "virtual:pwa-register": fileURLToPath(new URL("./src/lib/pwa-stub.ts", import.meta.url)) } : {} },
  plugins: [
    react(),
    ...(single
      ? [viteSingleFile()]
      : [
          VitePWA({
            registerType: "autoUpdate",
            includeAssets: ["icon.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png"],
            manifest: {
              name: "LIFEOS",
              short_name: "LIFEOS",
              description: "Hábitos, metas, tarefas, finanças, alimentação e gamificação em um só lugar.",
              lang: "pt-BR",
              start_url: "./",
              scope: "./",
              display: "standalone",
              orientation: "portrait",
              background_color: "#000000",
              theme_color: "#000000",
              icons: [
                { src: "icon-192.png", sizes: "192x192", type: "image/png" },
                { src: "icon-512.png", sizes: "512x512", type: "image/png" },
                { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
              ],
            },
            workbox: { globPatterns: ["**/*.{js,css,html,svg,png,woff2,woff,webmanifest}"], navigateFallback: "index.html" },
          }),
        ]),
  ],
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
