import { useCallback, useRef, useState, type ReactNode } from "react";
import { DataGrid, type AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import { IconeAbrir, IconeDocumento, IconeImprimir, IconeInativar, IconeRestaurar, IconeLapis } from "@/shared/ui/icones";
import { useVerHistorico } from "@/app/VerHistorico";
import { useAoMudar } from "@/shared/lib/mudancas";
import { useNavegacao } from "@/app/navegacao";
import { carregarTotaisDeVendas, carregarVendas, obterVenda, type DocumentoDaVenda, type TotaisDeVendas, type VendaResumo } from "./api";
import { DetalheDaVenda } from "./DetalheDaVenda";
import { reciboDaVenda } from "./recibo";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { useNotificar } from "@/shared/ui/Toasts";
import { TotaisDasVendas } from "./TotaisDasVendas";
import { RAIZ_DAS_VENDAS } from "./valores";
import { colunasDasVendas } from "./colunas";

interface Props {
  /** A consulta da encomenda ou da ficha de onde a venda veio. Quem monta é o app, porque uma feature não importa de outra. */
  consultaDoDocumento: (documento: DocumentoDaVenda, aoFechar: () => void, aoMudar: () => void) => ReactNode;
}

/** A lista de vendas: busca por cliente e pelo número (VEN-000001), filtros por período, origem e situação, totais, consulta e cancelamento. */
export function VendasLista({ consultaDoDocumento }: Props) {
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
  const [documento, setDocumento] = useState<DocumentoDaVenda | null>(null);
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
        colunas={colunasDasVendas(setDocumento)}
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
      {documento && consultaDoDocumento(documento, () => setDocumento(null), aoMudarAsVendas)}
    </>
  );
}
