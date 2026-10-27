# 0004 — Electron para o desktop

**Status:** aceita

## Decisão
Electron em vez de Tauri: mesmo ecossistema Node/TS da UI e sem exigir toolchain Rust. Com `contextIsolation`, `sandbox`, sem `nodeIntegration`, CSP restritiva e IPC com allowlist.

## Consequências
Instalador maior. Auto-update com `electron-updater` e GitHub Releases; assinatura no macOS exige Apple Developer Program (decisão pendente, com plano B de atualização manual).
