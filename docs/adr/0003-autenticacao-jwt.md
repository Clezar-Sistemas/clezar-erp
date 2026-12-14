# 0003 — Autenticação com JWT e refresh token

**Status:** aceita

## Decisão
Login por usuário e senha (hash do ASP.NET Identity), access token curto e refresh token com rotação e revogação, guardado pelo desktop num arquivo que só o usuário lê (desde 2026-12-14; antes, cifrado pelo Keychain/Credential Manager, que no macOS sem assinatura pedia a senha do computador). Bloqueio por tentativas e rate limiting nos endpoints de autenticação. O Tailscale é só rede privada: identidade por cabeçalho do Tailscale Serve não é usada.

## Consequências
Serve igualmente ao Electron e ao app iOS futuro. Toda rota exige autenticação por padrão (fallback policy).
