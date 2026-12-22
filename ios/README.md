# ClezarERP para iPhone e iPad

SwiftUI, iOS 18 ou mais novo. Decisões e limites no [ADR 0032](../docs/adr/0032-app-ios-em-swift.md).

- `ClezarERP/`: telas, por assunto.
- `Nucleo/`: sessão, token no Keychain e servidor, sem interface.

## Testar

```bash
cd ios/Nucleo && DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer swift test
```

O CI (job `ios` de `.github/workflows/ci.yml`) roda esses testes e compila o app para o simulador em toda PR que mexe no iOS ou no
contrato da API.

## Instalar num aparelho (repetir a cada 7 dias)

1. Abra `ios/ClezarERP.xcodeproj` no Xcode. Na primeira vez, entre com o Apple ID em Settings → Accounts.
2. No alvo ClezarERP → Signing & Capabilities, escolha o seu "Personal Team". Não commite essa escolha.
3. Plugue o aparelho, toque em **Confiar** e ligue Ajustes → Privacidade e Segurança → **Modo de Desenvolvedor**.
4. No esquema, em Run → Build Configuration, use **Release**. Escolha o aparelho e aperte ▶.
5. Na primeira instalação, autorize o certificado em Ajustes → Geral → VPN e Gerenciamento de Dispositivo.

O aparelho precisa estar no Tailscale.

## Rodar no simulador (F5 no VS Code)

**iOS (simulador)** compila, abre o simulador e roda o app contra a API local; **Tudo: API (hot reload) + iOS** sobe a
API junto. Não há hot reload: depois de mudar o código, aperte F5 de novo. Para pontos de parada, use o Xcode.

Fora do VS Code é o `scripts/ios-dev.sh`. `IOS_SIMULADOR="nome"` escolhe outro aparelho e `CLEZAR_SERVIDOR` outra API.
No Xcode, defina `CLEZAR_SERVIDOR=http://localhost:8080` no esquema; sem ela, o app usa a produção.
