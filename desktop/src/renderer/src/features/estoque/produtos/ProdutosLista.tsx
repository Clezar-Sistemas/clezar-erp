import { useState } from "react";
import type { ColunaGrid } from "@/shared/grid/logica";
import { IconeCaixa } from "@/shared/ui/icones";
import { MovimentarEstoque } from "@/features/estoque/movimentacao/MovimentarEstoque";
import { ListaDeCadastro } from "@/features/estoque/ListaDeCadastro";
import { alterarSituacaoDoProduto, carregarProdutos, type ProdutoResumo } from "./api";
import { CADASTRO_DE_PRODUTOS } from "./cadastro";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];
const ABERTO_FECHADO = [{ valor: "false", rotulo: "Aberto" }, { valor: "true", rotulo: "Fechado" }];

const dinheiro = (v: number | string) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver ProdutoService).
const COLUNAS: ColunaGrid<ProdutoResumo>[] = [
  {
    id: "imagem",
    titulo: "Foto",
    celula: (p) => (p.imagemUrl ? <img src={p.imagemUrl} alt="" loading="lazy" className="size-9 rounded-padrao border border-borda object-cover" /> : <span aria-hidden="true" className="inline-block size-9 rounded-padrao border border-dashed border-borda" />),
    larguraPadrao: 70,
  },
  { id: "referencia", titulo: "Referência", celula: (p) => p.referencia, larguraPadrao: 140, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "nome", titulo: "Nome", celula: (p) => p.nome, larguraPadrao: 260, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "marca", titulo: "Marca", celula: (p) => p.marca, larguraPadrao: 160, ordenavel: true },
  { id: "categoria", titulo: "Categoria", celula: (p) => p.categoria ?? "", larguraPadrao: 220 },
  { id: "colecao", titulo: "Coleção", celula: (p) => p.colecao ?? "", larguraPadrao: 160 },
  { id: "grade", titulo: "Grade", celula: (p) => p.grade, larguraPadrao: 140, ordenavel: true },
  { id: "fechado", titulo: "Pijama", celula: (p) => (p.fechado ? "Fechado" : "Aberto"), larguraPadrao: 110, filtro: { tipo: "selecao", opcoes: ABERTO_FECHADO } },
  { id: "precoVarejo", titulo: "Varejo", celula: (p) => dinheiro(p.precoVarejo), larguraPadrao: 120, ordenavel: true, alinharDireita: true },
  { id: "precoAtacado", titulo: "Atacado", celula: (p) => dinheiro(p.precoAtacado), larguraPadrao: 120, ordenavel: true, alinharDireita: true },
  { id: "ativo", titulo: "Ativo", celula: (p) => (p.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO } },
];

export function ProdutosLista() {
  const [movimentando, setMovimentando] = useState<string | null>(null);

  return (
    <>
      <ListaDeCadastro
        textos={CADASTRO_DE_PRODUTOS}
        raiz={CADASTRO_DE_PRODUTOS.raiz}
        colunas={COLUNAS}
        carregar={carregarProdutos}
        alterarSituacao={alterarSituacaoDoProduto}
        acoesExtras={(p) => [{ id: "movimentar", rotulo: `Movimentar estoque de ${p.referencia}`, rotuloDoMenu: "Movimentar estoque", icone: <IconeCaixa />, aoClicar: () => setMovimentando(p.id) }]}
      />
      <MovimentarEstoque produtoId={movimentando} aoFechar={() => setMovimentando(null)} />
    </>
  );
}
