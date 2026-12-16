import { useCallback, useRef, useState } from "react";
import { DataGrid, type AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { IconeAbrir, IconeDocumento, IconeInativar } from "@/shared/ui/icones";
import { VinculoDeRastreio } from "@/app/VinculoDeRastreio";
import { useVerHistorico } from "@/app/VerHistorico";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { useNavegacao } from "@/app/navegacao";
import { carregarCompras, carregarTotaisDeCompras, type CompraResumo, type StatusDaCompra, type TotaisDeCompras } from "./api";
import { DetalheDaCompra } from "./DetalheDaCompra";
import { TotaisDasCompras } from "./TotaisDasCompras";
import { RAIZ_DAS_COMPRAS, rotuloDoStatus, STATUS_DA_COMPRA } from "./valores";

const TOM_DO_STATUS: Record<StatusDaCompra, TomDoSelo> = { Registrada: "sucesso", Cancelada: "neutro" };

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

const COLUNAS: ColunaGrid<CompraResumo>[] = [
  { id: "numero", titulo: "Número", celula: (c) => c.referencia, larguraPadrao: 120, ordenavel: true },
  { id: "data", titulo: "Data", celula: (c) => formatarData(c.data), larguraPadrao: 120, ordenavel: true, filtro: { tipo: "periodo" } },
  { id: "fornecedor", titulo: "Fornecedor", celula: (c) => c.fornecedor, larguraPadrao: 240, ordenavel: true },
  { id: "documento", titulo: "Nota ou pedido", celula: (c) => c.documentoDoFornecedor ?? "—", larguraPadrao: 160 },
  { id: "total", titulo: "Total", celula: (c) => <VinculoDeRastreio destino="aPagar" referencia={c.referencia}>{emReais(c.total)}</VinculoDeRastreio>, larguraPadrao: 140, ordenavel: true, alinharDireita: true },
  {
    id: "status",
    titulo: "Situação",
    celula: (c) => <Selo tom={TOM_DO_STATUS[c.status]}>{rotuloDoStatus(c.status)}</Selo>,
    larguraPadrao: 130,
    ordenavel: true,
    filtro: { tipo: "selecao", opcoes: STATUS_DA_COMPRA, emPilulas: true, todos: "Todas" },
  },
];

/** A lista de compras: busca por fornecedor e documento, filtros por período e situação, registro e consulta (com cancelamento). */
export function ComprasLista() {
  const recarregar = useRef<(() => void) | null>(null);
  const { abrir } = useNavegacao();
  const [aberta, setAberta] = useState<{ id: string; acao?: "cancelar" } | null>(null);
  const aoMudarAsCompras = useCallback(() => recarregar.current?.(), []);
  // Registrar numa aba "Nova compra" atualiza esta lista.
  useAoMudar(RAIZ_DAS_COMPRAS, aoMudarAsCompras);

  const [totais, setTotais] = useState<TotaisDeCompras | null>(null);
  // Cada vez que a lista carrega (busca, filtro, cancelamento...), os totais vêm junto, com a mesma busca e os mesmos filtros.
  const carregar = useCallback(async (params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<CompraResumo>> => {
    const [pagina, novosTotais] = await Promise.all([carregarCompras(params), carregarTotaisDeCompras(params, sinal).catch(() => null)]);
    if (!sinal.aborted) setTotais(novosTotais);
    return pagina;
  }, []);

  const verHistorico = useVerHistorico();
  const acoes = (compra: CompraResumo): AcaoDaGrid[] => [
    { id: "abrir", rotulo: `Abrir ${compra.referencia}`, rotuloDoMenu: "Abrir", icone: <IconeAbrir />, aoClicar: () => setAberta({ id: compra.id }) },
    ...(verHistorico ? [{ id: "historico", secundaria: true, rotulo: "Ver histórico", icone: <IconeDocumento />, aoClicar: () => verHistorico("Compra", compra.id) }] : []),
    { id: "cancelar", secundaria: true, rotulo: "Cancelar compra", icone: <IconeInativar />, tom: "perigo", indisponivelPorque: compra.status === "Registrada" ? undefined : "A compra já está cancelada.", aoClicar: () => setAberta({ id: compra.id, acao: "cancelar" }) },
  ];

  return (
    <>
      <h1 className="sr-only">Compras</h1>
      <DataGrid<CompraResumo>
        chave="compras"
        titulo="Compras"
        colunas={COLUNAS}
        carregar={carregar}
        idDaLinha={(c) => c.id}
        aoAbrir={(c) => setAberta({ id: c.id })}
        acoes={acoes}
        novo={{ rotulo: "Nova compra", aoClicar: () => void abrir("compras/compras/nova") }}
        estatisticas={<TotaisDasCompras totais={totais} />}
        recarregarRef={recarregar}
        mensagemVazia="Nenhuma compra registrada ainda. Use o botão + para registrar."
      />
      <DetalheDaCompra compraId={aberta?.id ?? null} acaoInicial={aberta?.acao} aoFechar={() => setAberta(null)} aoCancelada={() => recarregar.current?.()} />
    </>
  );
}
