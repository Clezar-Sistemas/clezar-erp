import { useCallback, useRef, useState } from "react";
import { DataGrid, type AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { IconeAbrir, IconeDocumento, IconeReceber, IconeImprimir, IconeInativar, IconeRestaurar, IconeLapis } from "@/shared/ui/icones";
import { useVerHistorico } from "@/app/VerHistorico";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { useNavegacao } from "@/app/navegacao";
import { carregarTotaisDeVendas, carregarVendas, obterVenda, type StatusDaVenda, type TotaisDeVendas, type VendaResumo } from "./api";
import { DetalheDaVenda } from "./DetalheDaVenda";
import { reciboDaVenda } from "./recibo";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { pedirBusca } from "@/shared/lib/buscaPedida";
import { useNotificar } from "@/shared/ui/Toasts";
import { TotaisDasVendas } from "./TotaisDasVendas";
import { ORIGENS_DA_VENDA, RAIZ_DAS_VENDAS, rotuloDaOrigem, rotuloDoStatus, STATUS_DA_VENDA } from "./valores";

const TOM_DO_STATUS: Record<StatusDaVenda, TomDoSelo> = { Gerada: "sucesso", Cancelada: "neutro" };

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

const COLUNAS: ColunaGrid<VendaResumo>[] = [
  { id: "numero", titulo: "Número", celula: (v) => v.referencia, larguraPadrao: 120, ordenavel: true },
  { id: "data", titulo: "Data", celula: (v) => formatarData(v.data), larguraPadrao: 120, ordenavel: true, filtro: { tipo: "periodo" } },
  { id: "pessoa", titulo: "Cliente", celula: (v) => v.pessoa, larguraPadrao: 240, ordenavel: true },
  { id: "origem", titulo: "Origem", celula: (v) => rotuloDaOrigem(v.origem), larguraPadrao: 120, filtro: { tipo: "selecao", opcoes: ORIGENS_DA_VENDA } },
  { id: "pecas", titulo: "Peças", celula: (v) => Number(v.pecas), larguraPadrao: 90, alinharDireita: true },
  { id: "total", titulo: "Total", celula: (v) => emReais(v.total), larguraPadrao: 140, ordenavel: true, alinharDireita: true },
  {
    id: "status",
    titulo: "Situação",
    celula: (v) => <Selo tom={TOM_DO_STATUS[v.status]}>{rotuloDoStatus(v.status)}</Selo>,
    larguraPadrao: 130,
    ordenavel: true,
    filtro: { tipo: "selecao", opcoes: STATUS_DA_VENDA, emPilulas: true, todos: "Todas" },
  },
];

/** A lista de vendas: busca por cliente e pelo número (VEN-000001), filtros por período, origem e situação, totais, consulta e cancelamento. */
export function VendasLista() {
  const recarregar = useRef<(() => void) | null>(null);
  const { abrir } = useNavegacao();
  const [aberta, setAberta] = useState<{ id: string; acao?: "devolver" | "cancelar" | "editar" } | null>(null);
  const aoMudarAsVendas = useCallback(() => recarregar.current?.(), []);
  // Registrar na aba "Nova venda" atualiza esta lista.
  useAoMudar(RAIZ_DAS_VENDAS, aoMudarAsVendas);

  const [totais, setTotais] = useState<TotaisDeVendas | null>(null);
  // Cada vez que a lista carrega (busca, filtro, cancelamento...), os totais vêm junto, com a mesma busca e os mesmos filtros.
  const carregar = useCallback(async (params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<VendaResumo>> => {
    const [pagina, novosTotais] = await Promise.all([carregarVendas(params), carregarTotaisDeVendas(params, sinal).catch(() => null)]);
    if (!sinal.aborted) setTotais(novosTotais);
    return pagina;
  }, []);

  const verHistorico = useVerHistorico();
  const imprimir = useImprimirDocumento();
  // A lista de sempre, com a venda na busca: apagar o texto mostra os outros títulos.
  async function rastrear(referencia: string) {
    if (await abrir("financeiro/contas-a-receber")) pedirBusca("contas-a-receber", referencia);
  }
  const notificar = useNotificar();
  async function imprimirRecibo(id: string) {
    const { registro } = await obterVenda(id);
    if (registro) await imprimir(reciboDaVenda(registro));
    else notificar({ tipo: "erro", texto: "Não foi possível abrir a venda." });
  }
  const acoes = (venda: VendaResumo): AcaoDaGrid[] => [
    { id: "abrir", rotulo: `Abrir ${venda.referencia}`, rotuloDoMenu: "Abrir", icone: <IconeAbrir />, aoClicar: () => setAberta({ id: venda.id }) },
    { id: "editar", secundaria: true, rotulo: "Editar", icone: <IconeLapis />, indisponivelPorque: venda.status === "Gerada" ? undefined : "A venda está cancelada.", aoClicar: () => setAberta({ id: venda.id, acao: "editar" }) },
    { id: "devolver", secundaria: true, rotulo: "Trocar ou devolver", icone: <IconeRestaurar />, tom: "alerta", indisponivelPorque: venda.status === "Gerada" ? undefined : "A venda está cancelada.", aoClicar: () => setAberta({ id: venda.id, acao: "devolver" }) },
    { id: "titulos", secundaria: true, rotulo: "Rastrear títulos", icone: <IconeReceber />, aoClicar: () => void rastrear(venda.referencia) },
    { id: "recibo", secundaria: true, rotulo: "Recibo em PDF", icone: <IconeImprimir />, indisponivelPorque: venda.status === "Gerada" ? undefined : "Venda cancelada não tem recibo.", aoClicar: () => void imprimirRecibo(venda.id) },
    ...(verHistorico ? [{ id: "historico", secundaria: true, rotulo: "Ver histórico", icone: <IconeDocumento />, aoClicar: () => verHistorico("Venda", venda.id) }] : []),
    { id: "cancelar", secundaria: true, rotulo: "Cancelar venda", icone: <IconeInativar />, tom: "perigo", indisponivelPorque: venda.status === "Gerada" ? undefined : "A venda já está cancelada.", aoClicar: () => setAberta({ id: venda.id, acao: "cancelar" }) },
  ];

  return (
    <>
      <h1 className="sr-only">Vendas</h1>
      <DataGrid<VendaResumo>
        chave="vendas"
        titulo="Vendas"
        colunas={COLUNAS}
        carregar={carregar}
        idDaLinha={(v) => v.id}
        aoAbrir={(v) => setAberta({ id: v.id })}
        acoes={acoes}
        novo={{ rotulo: "Nova venda", aoClicar: () => void abrir("vendas/vendas/nova") }}
        estatisticas={<TotaisDasVendas totais={totais} />}
        recarregarRef={recarregar}
        mensagemVazia="Nenhuma venda registrada ainda. Use o botão + para vender."
      />
      <DetalheDaVenda vendaId={aberta?.id ?? null} acaoInicial={aberta?.acao} aoFechar={() => setAberta(null)} aoCancelada={() => recarregar.current?.()} />
    </>
  );
}
