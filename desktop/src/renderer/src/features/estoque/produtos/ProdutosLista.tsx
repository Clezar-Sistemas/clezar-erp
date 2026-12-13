import { useState } from "react";
import { filtroDeSituacao, type ColunaGrid } from "@/shared/grid/logica";
import { IconeCaixa, IconeDocumento } from "@/shared/ui/icones";
import { useNavegacao } from "@/app/navegacao";
import { Button } from "@/shared/ui/button";
import { ROTA_DE_GERAR_CATALOGO } from "@/features/estoque/catalogo/cadastro";
import { MovimentarEstoque } from "@/features/estoque/movimentacao/MovimentarEstoque";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { FotoDoProduto } from "./FotoDoProduto";
import { alterarSituacaoDoProduto, carregarProdutos, type ProdutoResumo } from "./api";
import { CADASTRO_DE_PRODUTOS } from "./cadastro";

const ABERTO_FECHADO = [{ valor: "false", rotulo: "Aberto" }, { valor: "true", rotulo: "Fechado" }];

const dinheiro = (v: number | string) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver ProdutoService).
const COLUNAS: ColunaGrid<ProdutoResumo>[] = [
  {
    id: "imagem",
    titulo: "Foto",
    celula: (p) => <FotoDoProduto produtoId={p.id} url={p.imagemUrl} referencia={p.referencia} />,
    larguraPadrao: 70,
  },
  { id: "referencia", titulo: "Referência", celula: (p) => p.referencia, larguraPadrao: 140, ordenavel: true },
  { id: "nome", titulo: "Nome", celula: (p) => p.nome, larguraPadrao: 260, ordenavel: true },
  { id: "marca", titulo: "Marca", celula: (p) => p.marca, larguraPadrao: 160, ordenavel: true },
  { id: "categoria", titulo: "Categoria", celula: (p) => p.categoria ?? "", larguraPadrao: 220 },
  { id: "colecao", titulo: "Coleção", celula: (p) => p.colecao ?? "", larguraPadrao: 160 },
  { id: "grade", titulo: "Grade", celula: (p) => p.grade, larguraPadrao: 140, ordenavel: true },
  { id: "fechado", titulo: "Pijama", celula: (p) => (p.fechado ? "Fechado" : "Aberto"), larguraPadrao: 110, filtro: { tipo: "selecao", opcoes: ABERTO_FECHADO } },
  { id: "precoVarejo", titulo: "Varejo", celula: (p) => dinheiro(p.precoVarejo), larguraPadrao: 120, ordenavel: true, alinharDireita: true },
  { id: "precoAtacado", titulo: "Atacado", celula: (p) => dinheiro(p.precoAtacado), larguraPadrao: 120, ordenavel: true, alinharDireita: true },
  { id: "ativo", titulo: "Ativo", celula: (p) => (p.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: filtroDeSituacao() },
];

export function ProdutosLista() {
  const [movimentando, setMovimentando] = useState<string | null>(null);
  const { abrir } = useNavegacao();

  return (
    <>
      <ListaDeCadastro
        textos={CADASTRO_DE_PRODUTOS}
        raiz={CADASTRO_DE_PRODUTOS.raiz}
        colunas={COLUNAS}
        carregar={carregarProdutos}
        alterarSituacao={alterarSituacaoDoProduto}
        extrasDaBarra={
          <Button type="button" variante="contorno" tamanho="pequeno" onClick={() => void abrir("estoque/criar-produtos-em-lote")}>
            Criar em lote
          </Button>
        }
        selecao={{
          rotulo: (p) => `Marcar ${p.referencia}`,
          acoes: [
            {
              id: "catalogo",
              rotulo: "Gerar catálogo",
              icone: <IconeDocumento />,
              aoClicar: (linhas, limpar) => {
                abrir(`${ROTA_DE_GERAR_CATALOGO}/${linhas.map((p) => p.id).join(",")}`);
                limpar();
              },
            },
          ],
        }}
        acoesExtras={(p) => [{ id: "movimentar", rotulo: `Movimentar estoque de ${p.referencia}`, rotuloDoMenu: "Movimentar estoque", icone: <IconeCaixa />, aoClicar: () => setMovimentando(p.id) }]}
      />
      <MovimentarEstoque produtoId={movimentando} aoFechar={() => setMovimentando(null)} />
    </>
  );
}
