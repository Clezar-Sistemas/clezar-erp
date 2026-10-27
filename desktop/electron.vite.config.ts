import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { csp } from "./src/main/csp";

const alias = { "@shared": resolve("src/shared") };

export default defineConfig({
  main: { resolve: { alias } },
  preload: { resolve: { alias } },
  renderer: {
    resolve: { alias: { ...alias, "@": resolve("src/renderer/src") } },
    plugins: [
      react(),
      tailwindcss(),
      {
        // O build de produção carrega o HTML por file://, onde o cabeçalho CSP não se aplica: vai como <meta>.
        name: "csp-meta",
        transformIndexHtml(html, ctx) {
          if (ctx.server) return html;
          return html.replace("</head>", `<meta http-equiv="Content-Security-Policy" content="${csp(false)}" /></head>`);
        },
      },
    ],
  },
});
