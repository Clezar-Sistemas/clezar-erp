import { useState } from "react";
import { TelaDeListagem } from "@/app/TelaDeListagem";
import type { ColunaGrid } from "@/shared/grid/logica";
import { IconeMais } from "@/shared/ui/icones";
import { carregarSaldos, type SaldoResumo } from "./api";
import { MovimentarEstoque } from "./MovimentarEstoque";

const COLUNAS: ColunaGrid<SaldoResumo>[] = [
  { id: "referencia", titulo: "Referência", celula: (s) => s.referencia, larguraPadrao: 140, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "produto", titulo: "Produto", celula: (s) => s.produto, larguraPadrao: 260, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "marca", titulo: "Marca", celula: (s) => s.marca, larguraPadrao: 160, ordenavel: true },
  { id: "tamanho", titulo: "Tamanho", celula: (s) => s.tamanho, larguraPadrao: 100, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "quantidade", titulo: "Saldo", celula: (s) => s.quantidade, larguraPadrao: 100, ordenavel: true, alinharDireita: true },
];

/** Saldo de estoque de cada SKU (produto × tamanho). Consulta: quem lança é "Movimentar estoque", aqui pela linha. */
export function SaldosLista() {
  const [produtoId, setProdutoId] = useState<string | null>(null);
  const [recarregar, setRecarregar] = useState<(() => void) | null>(null);

  return (
    <>
      <TelaDeListagem
        nome="Saldo de estoque"
        colunas={COLUNAS}
        carregar={carregarSaldos}
        idDaLinha={(s) => s.skuId}
        acoes={(s, recarga) => [
          {
            id: "movimentar",
            rotulo: `Movimentar estoque de ${s.referencia}`,
            rotuloDoMenu: "Movimentar estoque",
            icone: <IconeMais />,
            tom: "info",
            aoClicar: () => {
              setRecarregar(() => recarga);
              setProdutoId(s.produtoId);
            },
          },
        ]}
        mensagemVazia="Nenhum produto cadastrado ainda."
      />
      <MovimentarEstoque produtoId={produtoId} aoFechar={() => setProdutoId(null)} aoMovimentar={() => recarregar?.()} />
    </>
  );
}
