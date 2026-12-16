# Atalhos de teclado

Cada usuário pode trocar qualquer atalho (menu da conta → **Atalhos de teclado**, ou `Ctrl/Cmd + /`). As trocas ficam no servidor
(`GET/PUT /api/conta/atalhos`, tabela `preferencias_do_usuario`), **separadas para Mac e Windows**: quem usa os dois mantém um
conjunto em cada. O que não foi trocado vale o padrão do catálogo.

## Onde está

- `desktop/src/renderer/src/app/atalhos-catalogo.ts`: a lista de ações (nome, descrição, grupo, combinação padrão). É o único lugar
  para criar um atalho novo.
- `desktop/src/renderer/src/app/atalhos.tsx`: o registro (`AtalhosProvider`) e o hook `useAtalho(id, acao, opcoes)`.
- `desktop/src/renderer/src/app/AtalhosDoUsuarioDialogo.tsx`: a tela de troca.

## Formato da combinação

Modificadores e uma tecla, ligados por `+`, em minúsculas: `mod+s`, `shift+enter`, `ctrl+tab`.
`mod` é Cmd no Mac e Ctrl no Windows; `ctrl` é sempre Ctrl. Teclas com nome: `mais` (+), `barra` (/), `espaco`, `escape`, `enter`,
`arrowup`, `arrowdown`. O servidor só aceita esse formato.

## Como usar numa tela

```tsx
useAtalho("salvar", () => salvar(), { ativo: podeSalvar, escopo: formularioRef });
```

- Só a aba ativa responde.
- `escopo`: o atalho vale quando o cursor está dentro do elemento e vence o da tela de baixo (formulário dentro de um painel).
- A ação pode devolver `false` para recusar: a tecla segue o caminho normal (o "+" digitado numa busca, por exemplo).
- Com menu, lista aberta, diálogo ou painel (`data-sobreposicao`) por cima, só valem `busca`, `atalhos`, `salvar` e `imprimir`
  (ou o atalho cujo escopo contém o cursor, menos `voltar`).
- Atalho sem modificador (`+`, `/`, setas) não vale dentro de campos de texto; os com modificador valem.
