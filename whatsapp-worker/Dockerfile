# Worker do WhatsApp (ADR 0018): Node + Chromium. Debian (e não Alpine) porque o Chromium e as fontes dele dão menos trabalho.
FROM node:22-bookworm-slim AS build
WORKDIR /app
# git: o whatsapp-web.js vem de um commit fixo do GitHub (ver o README do worker), e o `npm ci` precisa clonar.
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
# O Chromium vem do sistema (abaixo), não do download do Puppeteer.
ENV PUPPETEER_SKIP_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src/ src/
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium fonts-liberation \
    && rm -rf /var/lib/apt/lists/*
# O contêiner só roda `node dist/index.js`: o npm da imagem base não é usado e só traz dependências a vigiar (o Trivy reprova pelas dele).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
ENV NODE_ENV=production \
    PUPPETEER_SKIP_DOWNLOAD=1 \
    CHROMIUM_PATH=/usr/bin/chromium \
    # Dentro do contêiner o Chromium não consegue montar o sandbox dele; o isolamento é o do próprio contêiner.
    SEM_SANDBOX=1 \
    # Escuta em todas as interfaces do contêiner: quem decide quem alcança a porta é a rede do compose (não há `ports`).
    HOST=0.0.0.0 \
    PORT=3110 \
    PASTA_DE_SESSOES=/dados/sessoes
# As sessões guardadas (cada uma equivale a estar logado numa conta de WhatsApp) ficam num volume; a aplicação roda sem root.
RUN mkdir /dados && chown node:node /dados
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules node_modules
COPY --from=build --chown=node:node /app/dist dist
USER node
EXPOSE 3110
CMD ["node", "dist/index.js"]
