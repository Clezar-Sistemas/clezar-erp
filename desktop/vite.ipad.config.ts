import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** A mesma interface do desktop, empacotada para o app do iPad (scripts/ios-web.sh). */
const csp =
  "default-src clezar:; script-src clezar:; style-src clezar: 'unsafe-inline'; connect-src 'none'; " +
  "img-src clezar: data: blob: https: http://localhost:*; font-src clezar: data:; object-src 'none'; base-uri 'none'; form-action 'none'";

export default defineConfig({
  root: resolve("src/renderer"),
  base: "./",
  build: { outDir: resolve("out/ipad"), emptyOutDir: true },
  resolve: { alias: { "@comum": resolve("src/comum"), "@": resolve("src/renderer/src") } },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "abertura-e-csp",
      transformIndexHtml: (html) =>
        html
          .replace("<!--coruja-->", readFileSync(resolve("src/renderer/src/assets/mascote/coruja-erp.svg"), "utf8"))
          .replace("</head>", `<meta http-equiv="Content-Security-Policy" content="${csp}" /></head>`),
    },
  ],
});
