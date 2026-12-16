import type { ColunaGrid } from "@/shared/grid/logica";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { Vinculo } from "@/shared/ui/Vinculo";
import { VinculoDePessoa } from "@/app/VinculoDePessoa";
import { VinculoDeRastreio } from "@/app/VinculoDeRastreio";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import type { DocumentoDaVenda, StatusDaVenda, VendaResumo } from "./api";
import { ORIGENS_DA_VENDA, rotuloDaOrigem, rotuloDoStatus, STATUS_DA_VENDA } from "./valores";

const TOM_DO_STATUS: Record<StatusDaVenda, TomDoSelo> = { Gerada: "sucesso", Cancelada: "neutro" };

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

/** As colunas da lista. A origem abre a encomenda ou a ficha, as peças levam ao estoque e o total, aos títulos. */
export function colunasDasVendas(abrirDocumento: (documento: DocumentoDaVenda) => void): ColunaGrid<VendaResumo>[] {
  return [
    { id: "numero", titulo: "Número", celula: (v) => v.referencia, larguraPadrao: 120, ordenavel: true },
    { id: "data", titulo: "Data", celula: (v) => formatarData(v.data), larguraPadrao: 120, ordenavel: true, filtro: { tipo: "periodo" } },
    { id: "pessoa", titulo: "Cliente", celula: (v) => <VinculoDePessoa nome={v.pessoa} clienteId={v.clienteId} revendedorId={v.revendedorId} />, larguraPadrao: 240, ordenavel: true },
    {
      id: "origem",
      titulo: "Origem",
      celula: (v) =>
        v.documentos.length === 0 ? (
          rotuloDaOrigem(v.origem)
        ) : (
          <span className="inline-flex gap-1">
            {v.documentos.map((d) => (
              <Vinculo key={d.id} modulo={d.tipo === "Ficha" ? "fichas" : "encomendas"} titulo={`Abrir ${d.referencia}`} aoClicar={() => abrirDocumento(d)}>
                {d.referencia}
              </Vinculo>
            ))}
          </span>
        ),
      larguraPadrao: 140,
      filtro: { tipo: "selecao", opcoes: ORIGENS_DA_VENDA },
    },
    {
      id: "pecas",
      titulo: "Peças",
      celula: (v) => (
        <VinculoDeRastreio destino="estoque" referencia={v.referencia}>
          {Number(v.pecas)}
        </VinculoDeRastreio>
      ),
      larguraPadrao: 90,
      alinharDireita: true,
    },
    { id: "total", titulo: "Total", celula: (v) => (
      <VinculoDeRastreio destino="aReceber" referencia={v.referencia}>
        {emReais(v.total)}
      </VinculoDeRastreio>
    ), larguraPadrao: 140, ordenavel: true, alinharDireita: true },
    {
      id: "status",
      titulo: "Situação",
      celula: (v) => <Selo tom={TOM_DO_STATUS[v.status]}>{rotuloDoStatus(v.status)}</Selo>,
      larguraPadrao: 130,
      ordenavel: true,
      filtro: { tipo: "selecao", opcoes: STATUS_DA_VENDA, emPilulas: true, todos: "Todas" },
    },
  ];
}
