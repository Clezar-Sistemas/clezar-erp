# Release e atualização do app desktop

## Gerar uma versão

1. Ajuste `version` em `desktop/package.json` e commite.
2. Crie e envie a tag: `git tag desktop-v0.2.0 && git push origin desktop-v0.2.0`.
3. O workflow `desktop-release` gera o instalador do Windows (`.exe`) e do macOS (`.dmg` e `.zip`) e cria um **rascunho** de Release no GitHub com os arquivos.

## Gerar instaladores na sua máquina

Para testar sem esperar o CI (por exemplo, num Mac Intel):

```bash
scripts/gerar-instaladores.sh            # mac + windows
scripts/gerar-instaladores.sh mac        # só o .dmg (Intel x64 e Apple Silicon arm64)
scripts/gerar-instaladores.sh tudo        # mac + windows + ios
```

Roda o typecheck e os testes (`--pular-testes` salta) e copia os instaladores para a pasta `executaveis/`, na raiz (ignorada pelo git). O resto do build fica em `desktop/dist/`. No fim imprime o passo a passo para o outro Mac.

- **Mac Intel:** use o `ClezarERP-<versão>.dmg` (o `-arm64` é para Apple Silicon). Sem Apple Developer Program o Gatekeeper bloqueia a primeira abertura: rode uma vez `xattr -dr com.apple.quarantine /Applications/ClezarERP.app`, ou clique com o botão direito no app e escolha Abrir.
- **Windows a partir do Mac:** o `.exe` sai sem Wine (testado no macOS 26, Apple Silicon). O instalador sai sem assinatura, então o SmartScreen avisa na primeira instalação. Se falhar, o script segue com os outros alvos; o caminho garantido é o CI (workflow `imagens`).
- **iPhone e iPad:** ainda não existe app iOS no projeto (previsto em Swift, ADR 0001). O alvo `ios` do script só avisa; quando o app existir, é nele que entra o `xcodebuild`.

## Como o app se atualiza

Os apps consultam o último GitHub Release do repositório ao abrir e a cada 6 horas (ADR 0028).

**Publicação:** no merge, pelo workflow `imagens`: quando a `version` do `desktop/package.json` ainda não tem Release, ele gera o app e cria o Release `app-v<versão>`. Quem fecha a versão sobe esse número (o CI cobra na PR para a `main`). Sem o GitHub Actions, `scripts/publicar.sh` faz o mesmo ([producao.md](producao.md)).

- **Windows:** baixa sozinho e oferece "Reiniciar e atualizar". Sem certificado de código o SmartScreen avisa na primeira instalação.
- **macOS:** o mesmo comportamento, com o atualizador do próprio app. Precisa estar em Aplicativos; aberto direto do `.dmg`, só avisa. O macOS pode pedir a senha do Keychain depois de atualizar.
- **Primeira instalação:** [ClezarERP.dmg](https://github.com/Clezar-Sistemas/clezar-erp/releases/latest/download/ClezarERP.dmg) (Apple Silicon), [ClezarERP-Intel.dmg](https://github.com/Clezar-Sistemas/clezar-erp/releases/latest/download/ClezarERP-Intel.dmg) (Mac Intel) ou [ClezarERP-Setup.exe](https://github.com/Clezar-Sistemas/clezar-erp/releases/latest/download/ClezarERP-Setup.exe) (Windows). São os links dos botões de baixar do app; `APP_LINK_DOWNLOAD` na stack troca o da tela de atualização obrigatória.

## Obrigar a atualizar

Quando a API mudar de um jeito que o app antigo não aguenta, defina `APP_VERSAO_MINIMA` (e `APP_LINK_DOWNLOAD`) na stack e reimplante. Ao abrir, ou ao voltar para o login, o app abaixo dessa versão só mostra a tela de atualização, sem campos de login. Publique o instalador novo **antes** de subir a versão mínima. Vale para apps que já tenham essa checagem (os gerados depois dela).

## Decisão pendente

Assinatura e notarização no macOS (Apple Developer Program) e certificado de código no Windows. Enquanto não houver, valem os comportamentos acima.
