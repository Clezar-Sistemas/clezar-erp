---
description: Commita, sobe PR, espera o CI, mergeia na develop e deixa só main e develop; com "fechar versão" ou "hotfix", leva à main
argument-hint: [o que entregar / mensagem do commit (opcional)]
---

Faça a entrega completa do que está pendente, do commit ao merge. Contexto extra do usuário: `$ARGUMENTS`

Regras que valem o tempo todo: nunca dê push na `main` nem na `develop` (há hook que bloqueia; tudo entra por branch + PR com CI verde), nunca use `--force`, nunca mergeie com CI vermelho e nunca apague branch que não esteja mergeada. Commits e PRs em português, no estilo do histórico (`feat(desktop): ...`, `fix: ...`, `refactor(backend): ...`, `chore: ...`).

## 1. Estado inicial
- `git status`, `git branch -vv` e `gh pr list --state open`. Veja o que está pendente: alterações não commitadas, commits locais sem push, branches locais ou PRs abertos.
- Se não há nada pendente em lugar nenhum, diga isso e pare.

## 2. Commit
- Se está na `main` ou na `develop` com alterações, crie antes uma branch (a partir da `develop`; correção urgente, a partir da `main`) com nome descritivo (`fix/...`, `feat/...`, `chore/...`, `refactor/...`).
- Alterações de assuntos diferentes viram commits (e, se forem independentes, PRs) separados.
- Antes de commitar, rode o que o CLAUDE.md pede para a área tocada: backend `dotnet build` (e `dotnet test` se mudou lógica; precisa do Docker); desktop `npm run typecheck` e `npm test`. Mudou endpoint/DTO: atualize o contrato OpenAPI e o `schema.d.ts` (veja o CLAUDE.md). Se algo falhar, corrija ou pare e avise; não commite quebrado.
- Não commite segredos, `.env`, `bin/`, `obj/` nem `node_modules/`. Adicione arquivos pelo nome, não com `git add -A` às cegas, quando houver lixo no status.

## 3. Push e PR
- `git push -u origin <branch>` (só a branch, nunca a main nem a develop).
- O destino é a `develop`. Vai para a `main` só se o usuário pedir: **fechar versão** (PR `develop` → `main`, depois de subir `version` no `desktop/package.json` se o app mudou) ou **hotfix** (branch da `main`; depois do merge, PR `main` → `develop`). Merge na `main` publica servidor e app.
- Abra o PR com `gh pr create --base develop` (ou `--base main`, nos dois casos acima), preenchendo `.github/PULL_REQUEST_TEMPLATE.md`: "O que muda", "Como foi testado" (o que de fato rodou e o que não foi testado) e o checklist. Use `Fecha #N` só se houver issue.

## 4. Esperar o CI
- Os checks demoram uns segundos para aparecer: espere até existirem (`until gh pr checks <n> 2>&1 | grep -q pass; do sleep 5; done`) e depois `gh pr checks <n> --watch`. Não encadeie `sleep` curtos.
- Se algum check falhar: leia o log (`gh run view --log-failed`), corrija na mesma branch, faça novo commit e espere de novo. Se não conseguir resolver, pare e explique.

## 5. Merge
- Com todos os checks verdes: `gh pr merge <n> --merge` (o histórico usa merge commit, "Merge pull request #N").
- O estado do PR fica `UNKNOWN` por alguns segundos depois de qualquer merge no destino: antes de decidir, consulte `gh pr view <n> --json mergeable,mergeStateStatus` até sair de `UNKNOWN` e só mergeie com `MERGEABLE`/`CLEAN`.
- Vários PRs: mergeie um por vez, do mais antigo ao mais novo, reconsultando o estado do próximo depois de cada merge.
- `CONFLICTING`/`DIRTY`: faça `git fetch`, `git checkout <branch>`, `git merge origin/<destino>` e resolva os conflitos preservando a intenção das duas pontas (se a `main` moveu código de lugar, leve a mudança da branch para o novo lugar, em vez de reaplicar o arquivo antigo). Rode build e testes, faça o commit do merge, dê push, espere o CI de novo e então mergeie. Conflito que exija decisão de produto/arquitetura: pare e pergunte.
- PRs do dependabot e outros abertos só entram se o usuário pediu "tudo"; major bump com CI verde pode entrar, mas avise.

## 6. Deixar só main e develop
- `git checkout develop && git pull --ff-only`.
- `git fetch --prune`. Confirme com `git branch --no-merged origin/develop` e `git branch -r --no-merged origin/develop` o que não foi mergeado; NÃO apague e avise.
- Apague as mergeadas: locais com `git branch -d` e remotas com `git push origin --delete` (só as que sumiram do `--no-merged`). Nunca apague `main` nem `develop`.
- Se algo foi para a `main`, confirme que a publicação (`gh run list --branch main`) ficou verde.

## 7. Relatório
Diga em poucas linhas: o que foi commitado, quais PRs (com link) foram mergeados, conflitos resolvidos e como, o que não foi testado, e o estado final das branches.
