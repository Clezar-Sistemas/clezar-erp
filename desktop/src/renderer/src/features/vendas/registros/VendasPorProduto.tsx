import { Carregando } from "@/shared/ui/Estados";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
import { FiltroDePeriodo, usePeriodoDoRelatorio } from "@/shared/relatorios/periodo";
import { emReais, Indicadores, Quadro } from "@/shared/relatorios/quadro";
import { carregarVendasPorProduto } from "./api";

const semCusto = (valor: number | string | null) => (valor === null ? "sem custo" : emReais(valor));

/** O que se vendeu de cada produto no período, do maior total para o menor, com a margem sobre o custo. Começa no mês de hoje. */
export function VendasPorProduto() {
  const periodo = usePeriodoDoRelatorio(carregarVendasPorProduto);
  const { dados } = periodo;

  return (
    <div className="flex flex-col gap-5 p-6">
      <header className="flex items-center gap-2">
        <VoltarDoDesvio />
        <h1 className="text-lg font-semibold">Vendas por produto</h1>
        <DicaDeAjuda texto="Quanto se vendeu de cada produto no período, já com descontos e devoluções. A margem usa o custo que o produto tinha no dia da venda." />
      </header>

      <FiltroDePeriodo periodo={periodo} />

      {!dados ? (
        <Carregando rotulo="Carregando as vendas" linhas={4} />
      ) : (
        <>
          <Indicadores
            itens={[
              ["Peças vendidas", Number(dados.pecas)],
              ["Total vendido", emReais(dados.total)],
              [Number(dados.produtosSemCusto) > 0 ? `Margem (${Number(dados.produtosSemCusto)} sem custo fora)` : "Margem", emReais(dados.margem)],
            ]}
          />
          <Quadro
            nome="Vendas por produto"
            vazio="Nenhuma venda neste período."
            linhas={dados.produtos}
            chave={(p) => p.produtoId}
            colunas={[
              { titulo: "Produto", valor: (p) => `${p.referencia} · ${p.produto}` },
              { titulo: "Peças", numero: true, valor: (p) => Number(p.pecas) },
              { titulo: "Total", numero: true, valor: (p) => emReais(p.total) },
              { titulo: "Custo", numero: true, valor: (p) => semCusto(p.custo) },
              { titulo: "Margem", numero: true, valor: (p) => semCusto(p.margem) },
            ]}
          />
        </>
      )}
    </div>
  );
}
