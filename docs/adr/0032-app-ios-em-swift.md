# 0032 — App de iPhone e iPad em Swift, sem conta paga da Apple

**Status:** aceita

## Contexto
Todos os usuários têm iPhone e iPad. O ADR 0001 já previa o iPhone em Swift. Atualizar sem reinstalar é desejável, e não
queremos pagar a conta Apple Developer (US$ 99 por ano).

## Decisão
- App nativo em SwiftUI, em `ios/`, para iPhone e iPad.
- Assinado com o Apple ID gratuito do Mac que compila, e instalado por cabo.
- Usa a mesma API, o mesmo login (ADR 0003) e o mesmo servidor no Tailscale (ADR 0027). Regra de negócio fica na API;
  o app cuida das telas.
- A lógica sem interface fica no pacote `ios/Nucleo`, testado no Mac com `swift test`.
- Os poucos tipos de identidade são escritos à mão, e um teste os compara com `docs/openapi/openapi.json`. Ao entrarem
  as telas de negócio, adotar o gerador de cliente previsto no ADR 0001.

## Alternativas recusadas
- **App web instalável (PWA):** atualiza sozinho e não vence, mas tem mais limitações no aparelho.
- **React Native:** as telas do desktop não seriam reaproveitadas, e o vencimento da assinatura seria o mesmo.
- **SideStore:** depende de ferramenta de terceiros e de trocar a VPN do aparelho para renovar.

## Consequências
- O app **vence em 7 dias**: cada aparelho precisa ser reinstalado toda semana, mesmo sem mudança.
- Até 3 iPhones e 3 iPads.
- Não contar com notificações push.
- Mudança no app só chega com reinstalação; mudança no servidor chega na hora. A API precisa continuar aceitando a
  versão do app que está instalada.
- Cada aparelho precisa do Tailscale e do Modo de Desenvolvedor ligado.
- A conta paga, se um dia for assinada, resolve vencimento e limite sem trocar código.
