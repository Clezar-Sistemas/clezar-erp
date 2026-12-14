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
- **Windows a partir do Mac:** o `.exe` sai sem Wine (testado no macOS 26, Apple Silicon). O instalador sai sem assinatura, então o SmartScreen avisa na primeira instalação. Se falhar, o script segue com os outros alvos; o caminho garantido é o CI (tag `desktop-v*`).
- **iPhone e iPad:** ainda não existe app iOS no projeto (previsto em Swift, ADR 0001). O alvo `ios` do script só avisa; quando o app existir, é nele que entra o `xcodebuild`.

## Como o app se atualiza

O repositório é privado, então os apps **não** leem os Releases do GitHub. Eles consultam o próprio servidor, em `<servidor>/updates` (feed genérico do `electron-updater`).

Para publicar uma atualização no mini PC, copie para `/srv/clezar-erp/updates/` (variável `PASTA_UPDATES`) os arquivos do release: `latest.yml` (Windows), `latest-mac.yml` (macOS), os instaladores `.exe`, `.zip` e os `.blockmap`. A API serve essa pasta como somente leitura e sem login (são só binários do app).

- **Windows:** baixa sozinho em segundo plano e oferece "Reiniciar e atualizar". Sem certificado de código o SmartScreen mostra um aviso na primeira instalação; isso é esperado.
- **macOS:** a assinatura é *ad-hoc* (sem Apple Developer Program), então o macOS não consegue instalar atualizações sozinho. O app só avisa que há versão nova; instale o novo `.dmg` manualmente. Com o Developer Program (US$ 99/ano) dá para assinar, notarizar e ativar a atualização automática.

## Obrigar a atualizar

Quando a API mudar de um jeito que o app antigo não aguenta, defina `APP_VERSAO_MINIMA` (e `APP_LINK_DOWNLOAD`) na stack e reimplante. Ao abrir, o app abaixo dessa versão só mostra a tela de atualização. Publique o instalador novo **antes** de subir a versão mínima. Vale para apps que já tenham essa checagem (os gerados depois dela).

## Decisão pendente

Assinatura e notarização no macOS (Apple Developer Program) e certificado de código no Windows. Enquanto não houver, valem os comportamentos acima.
