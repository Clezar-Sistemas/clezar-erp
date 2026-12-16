import { useCallback, useRef, useState } from "react";
import { DataGrid, type AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { IconeAbrir, IconeConfirmar, IconeDocumento, IconeImprimir, IconeInativar, IconeLapis } from "@/shared/ui/icones";
import { VinculoDePessoa } from "@/app/VinculoDePessoa";
import { VinculoDeRastreio } from "@/app/VinculoDeRastreio";
import { useVerHistorico } from "@/app/VerHistorico";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { useNavegacao } from "@/app/navegacao";
import { carregarFichas, carregarTotaisDeFichas, obterFicha, type FichaResumo, type StatusDaFicha, type TotaisDeFichas } from "./api";
import { DetalheDaFicha } from "./DetalheDaFicha";
import { romaneioDaFicha } from "./romaneio";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { useNotificar } from "@/shared/ui/Toasts";
import { TotaisDasFichas } from "./TotaisDasFichas";
import { RAIZ_DAS_FICHAS, rotuloDoStatus, STATUS_DA_FICHA } from "./valores";

const TOM_DO_STATUS: Record<StatusDaFicha, TomDoSelo> = { Aberta: "neutro", Parcial: "alerta", Finalizada: "sucesso", Cancelada: "neutro" };

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

const SITUACOES = [{ valor: "atrasada", rotulo: "Atrasadas", tom: "perigo" as const }];

const COLUNAS: ColunaGrid<FichaResumo>[] = [
  { id: "numero", titulo: "Número", celula: (f) => f.referencia, larguraPadrao: 120, ordenavel: true },
  { id: "envio", titulo: "Envio", celula: (f) => formatarData(f.dataDeEnvio), larguraPadrao: 120, ordenavel: true, filtro: { tipo: "periodo" } },
  { id: "revendedor", titulo: "Revendedor", celula: (f) => <VinculoDePessoa nome={f.revendedor} revendedorId={f.revendedorId} />, larguraPadrao: 240, ordenavel: true },
  { id: "prazo", titulo: "Prazo de acerto", celula: (f) => (f.prazoDeAcerto ? formatarData(f.prazoDeAcerto) : "—"), larguraPadrao: 140, ordenavel: true, filtro: { tipo: "periodo" } },
  { id: "emPoder", titulo: "Com o revendedor", celula: (f) => <VinculoDeRastreio destino="estoque" referencia={f.referencia}>{`${Number(f.emPoder)} de ${Number(f.enviadas)}`}</VinculoDeRastreio>, larguraPadrao: 150, alinharDireita: true },
  { id: "valor", titulo: "Valor no atacado", celula: (f) => emReais(f.valorEmPoder), larguraPadrao: 150, alinharDireita: true },
  {
    id: "status",
    titulo: "Situação",
    celula: (f) => (f.atrasada ? <Selo tom="perigo">Atrasada</Selo> : <Selo tom={TOM_DO_STATUS[f.status]}>{rotuloDoStatus(f.status)}</Selo>),
    larguraPadrao: 130,
    ordenavel: true,
    filtro: { tipo: "selecao", opcoes: STATUS_DA_FICHA, emPilulas: true, todos: "Todas" },
  },
  // Só filtra: "atrasada" já aparece na coluna acima. O servidor calcula pelo prazo.
  { id: "situacao", titulo: "Prazo", celula: (f) => (f.atrasada ? "Vencido" : "No prazo"), larguraPadrao: 110, visivelPadrao: false, filtro: { tipo: "alternancia", opcoes: SITUACOES } },
];

/** A lista de fichas: busca por revendedor e pelo número (FIC-000001), filtros por período, prazo e situação, totais, consulta, acerto e cancelamento. */
export function FichasLista() {
  const recarregar = useRef<(() => void) | null>(null);
  const { abrir } = useNavegacao();
  const [aberta, setAberta] = useState<{ id: string; acao?: "acertar" | "cancelar" | "editar" } | null>(null);
  const aoMudarAsFichas = useCallback(() => recarregar.current?.(), []);
  // Enviar na aba "Nova ficha" atualiza esta lista.
  useAoMudar(RAIZ_DAS_FICHAS, aoMudarAsFichas);

  const [totais, setTotais] = useState<TotaisDeFichas | null>(null);
  // Cada vez que a lista carrega (busca, filtro, acerto...), os totais vêm junto, com a mesma busca e os mesmos filtros.
  const carregar = useCallback(async (params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<FichaResumo>> => {
    const [pagina, novosTotais] = await Promise.all([carregarFichas(params), carregarTotaisDeFichas(params, sinal).catch(() => null)]);
    if (!sinal.aborted) setTotais(novosTotais);
    return pagina;
  }, []);

  const verHistorico = useVerHistorico();
  const imprimir = useImprimirDocumento();
  const notificar = useNotificar();
  async function imprimirRomaneio(id: string) {
    const { registro } = await obterFicha(id);
    if (registro) await imprimir(romaneioDaFicha(registro));
    else notificar({ tipo: "erro", texto: "Não foi possível abrir a ficha." });
  }
  const acoes = (ficha: FichaResumo): AcaoDaGrid[] => [
    { id: "abrir", rotulo: `Abrir ${ficha.referencia}`, rotuloDoMenu: "Abrir", icone: <IconeAbrir />, aoClicar: () => setAberta({ id: ficha.id }) },
    { id: "acertar", rotulo: "Acertar", icone: <IconeConfirmar />, tom: "sucesso", secundaria: true, indisponivelPorque: ficha.status === "Aberta" || ficha.status === "Parcial" ? undefined : "A ficha não tem o que acertar.", aoClicar: () => setAberta({ id: ficha.id, acao: "acertar" }) },
    { id: "editar", rotulo: "Editar", icone: <IconeLapis />, secundaria: true, indisponivelPorque: ficha.status === "Aberta" ? undefined : "Só se edita a ficha aberta, sem acerto.", aoClicar: () => setAberta({ id: ficha.id, acao: "editar" }) },
    { id: "romaneio", rotulo: "Romaneio em PDF", icone: <IconeImprimir />, secundaria: true, aoClicar: () => void imprimirRomaneio(ficha.id) },
    ...(verHistorico ? [{ id: "historico", rotulo: "Ver histórico", icone: <IconeDocumento />, secundaria: true, aoClicar: () => verHistorico("Ficha", ficha.id) }] : []),
    { id: "cancelar", rotulo: "Cancelar ficha", icone: <IconeInativar />, tom: "perigo", secundaria: true, indisponivelPorque: ficha.status === "Aberta" ? undefined : "Só se cancela a ficha aberta, sem acerto.", aoClicar: () => setAberta({ id: ficha.id, acao: "cancelar" }) },
  ];

  return (
    <>
      <h1 className="sr-only">Fichas</h1>
      <DataGrid<FichaResumo>
        chave="fichas"
        titulo="Fichas"
        colunas={COLUNAS}
        carregar={carregar}
        idDaLinha={(f) => f.id}
        aoAbrir={(f) => setAberta({ id: f.id })}
        acoes={acoes}
        novo={{ rotulo: "Nova ficha", aoClicar: () => void abrir("fichas/fichas/nova") }}
        estatisticas={<TotaisDasFichas totais={totais} />}
        recarregarRef={recarregar}
        mensagemVazia="Nenhuma ficha enviada ainda. Use o botão + para enviar."
      />
      <DetalheDaFicha fichaId={aberta?.id ?? null} acaoInicial={aberta?.acao} aoFechar={() => setAberta(null)} aoMudar={() => recarregar.current?.()} />
    </>
  );
}
