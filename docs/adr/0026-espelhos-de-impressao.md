# ADR 0026 — Pré-visualização e espelhos de impressão

## Decisão

- Toda impressão passa por uma pré-visualização dentro do app (`shared/impressao`), de onde se imprime, salva PDF ou
  baixa Excel e CSV. Vale para os documentos (venda, encomenda, ficha) e para a exportação de qualquer lista.
- Um **espelho** é o formato de um tipo de documento: papel (A4, A5, bobina 80/58 mm), orientação, margem, letra, vias,
  textos extras e o que mostrar. Fica no servidor, por empresa (`espelhos_de_impressao`, com RLS); a configuração é um
  JSON que só o desktop interpreta.
- Abre o espelho marcado como padrão (um por tipo); sem padrão, o último visto naquele computador; sem nenhum, o
  "Do sistema", embutido no app.
- O espelho guarda o que se **esconde**: campo ou coluna novos aparecem sozinhos nos espelhos antigos.
- O .xlsx é montado no desktop (zip sem compressão), sem biblioteca.

## Fora desta versão

Desenho livre (arrastar blocos), logotipo, etiquetas e escolha da impressora padrão por espelho.
