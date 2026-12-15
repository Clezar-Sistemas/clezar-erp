import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { csp } from "./src/main/csp";

const alias = { "@comum": resolve("src/comum") };

export default defineConfig({
  main: { resolve: { alias } },
  preload: { resolve: { alias } },
  renderer: {
    // O electron-vite não compacta por padrão: sem isto o app lê o dobro de JavaScript ao abrir.
    build: { minify: true },
    resolve: { alias: { ...alias, "@": resolve("src/renderer/src") } },
    plugins: [
      react(),
      tailwindcss(),
      {
        // A coruja da tela de abertura vai dentro do HTML (o app ainda não carregou nada quando ela aparece).
        name: "coruja-na-abertura",
        transformIndexHtml: (html) => html.replace("<!--coruja-->", readFileSync(resolve("src/renderer/src/assets/mascote/coruja-erp.svg"), "utf8")),
      },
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
