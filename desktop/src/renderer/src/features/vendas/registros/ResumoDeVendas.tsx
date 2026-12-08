import { Carregando } from "@/shared/ui/Estados";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
import { FiltroDePeriodo, usePeriodoDoRelatorio } from "@/shared/relatorios/periodo";
import { diaPorExtenso, emReais, Indicadores, Quadro } from "@/shared/relatorios/quadro";
import { carregarResumoDeVendas } from "./api";

/** As vendas do período por quem comprou, por meio de pagamento e por dia. */
export function ResumoDeVendas() {
  const periodo = usePeriodoDoRelatorio(carregarResumoDeVendas);
  const { dados } = periodo;

  return (
    <div className="flex flex-col gap-5 p-6">
      <header className="flex items-center gap-2">
        <VoltarDoDesvio />
        <h1 className="text-lg font-semibold">Resumo de vendas</h1>
        <DicaDeAjuda texto="Pela data da venda, sem as canceladas e já abatidas as devoluções. Por meio de pagamento é o que cada venda gerou a receber, recebido ou não." />
      </header>

      <FiltroDePeriodo periodo={periodo} />

      {!dados ? (
        <Carregando rotulo="Carregando o resumo" linhas={4} />
      ) : (
        <>
          <Indicadores
            itens={[
              ["Vendas", Number(dados.vendas)],
              ["Total vendido", emReais(dados.total)],
              ["Ticket médio", emReais(dados.ticketMedio)],
            ]}
          />
          <h2 className="text-sm font-semibold">Por cliente</h2>
          <Quadro
            nome="Vendas por cliente"
            vazio="Nenhuma venda neste período."
            linhas={dados.porCliente}
            chave={(l) => l.pessoaId ?? "consumidor"}
            colunas={[
              { titulo: "Cliente ou revendedor", valor: (l) => l.pessoa },
              { titulo: "Vendas", numero: true, valor: (l) => Number(l.vendas) },
              { titulo: "Total", numero: true, valor: (l) => emReais(l.total) },
            ]}
          />
          <h2 className="text-sm font-semibold">Por meio de pagamento</h2>
          <Quadro
            nome="Vendas por meio de pagamento"
            vazio="Nada a receber de vendas neste período."
            linhas={dados.porMeio}
            chave={(l) => l.meio}
            colunas={[
              { titulo: "Meio", valor: (l) => l.meio },
              { titulo: "Total", numero: true, valor: (l) => emReais(l.total) },
            ]}
          />
          <h2 className="text-sm font-semibold">Por dia</h2>
          <Quadro
            nome="Vendas por dia"
            vazio="Nenhuma venda neste período."
            linhas={dados.porDia}
            chave={(l) => l.data}
            colunas={[
              { titulo: "Dia", valor: (l) => diaPorExtenso(l.data) },
              { titulo: "Vendas", numero: true, valor: (l) => Number(l.vendas) },
              { titulo: "Total", numero: true, valor: (l) => emReais(l.total) },
            ]}
          />
        </>
      )}
    </div>
  );
}
