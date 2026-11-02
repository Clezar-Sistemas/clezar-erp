# Release e atualização do app desktop

## Gerar uma versão

1. Ajuste `version` em `desktop/package.json` e commite.
2. Crie e envie a tag: `git tag desktop-v0.2.0 && git push origin desktop-v0.2.0`.
3. O workflow `desktop-release` gera o instalador do Windows (`.exe`) e do macOS (`.dmg` e `.zip`) e cria um **rascunho** de Release no GitHub com os arquivos.

## Como o app se atualiza

O repositório é privado, então os apps **não** leem os Releases do GitHub. Eles consultam o próprio servidor, em `<servidor>/updates` (feed genérico do `electron-updater`).

Para publicar uma atualização no mini PC, copie para `infra/updates/` os arquivos do release: `latest.yml` (Windows), `latest-mac.yml` (macOS), os instaladores `.exe`, `.zip` e os `.blockmap`. A API serve essa pasta como somente leitura e sem login (são só binários do app).

- **Windows:** baixa sozinho em segundo plano e oferece "Reiniciar e atualizar". Sem certificado de código o SmartScreen mostra um aviso na primeira instalação; isso é esperado.
- **macOS:** a assinatura é *ad-hoc* (sem Apple Developer Program), então o macOS não consegue instalar atualizações sozinho. O app só avisa que há versão nova; instale o novo `.dmg` manualmente. Com o Developer Program (US$ 99/ano) dá para assinar, notarizar e ativar a atualização automática.

## Decisão pendente

Assinatura e notarização no macOS (Apple Developer Program) e certificado de código no Windows. Enquanto não houver, valem os comportamentos acima.
