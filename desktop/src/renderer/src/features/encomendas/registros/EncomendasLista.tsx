import { useCallback, useRef, useState } from "react";
import { DataGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { useNavegacao } from "@/app/navegacao";
import { useAcoesDaEncomenda, type AcaoNoDetalhe } from "./acoes";
import { carregarEncomendas, carregarTotaisDeEncomendas, iniciarProducao, type EncomendaResumo, type StatusDaEncomenda, type TotaisDeEncomendas } from "./api";
import { DetalheDaEncomenda } from "./DetalheDaEncomenda";
import { TotaisDasEncomendas } from "./TotaisDasEncomendas";
import { quandoSeEntrega, RAIZ_DAS_ENCOMENDAS, rotuloDoStatus, situacaoDaEncomenda, STATUS_DA_ENCOMENDA } from "./valores";

const TOM_DO_STATUS: Record<StatusDaEncomenda, TomDoSelo> = { Aberta: "neutro", EmProducao: "alerta", Pronta: "sucesso", Entregue: "sucesso", Cancelada: "neutro" };

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

const PRAZOS = [
  { valor: "atrasada", rotulo: "Atrasadas", tom: "perigo" as const },
  { valor: "proxima", rotulo: "Próximas do prazo", tom: "alerta" as const },
];

const COLUNAS: ColunaGrid<EncomendaResumo>[] = [
  { id: "numero", titulo: "Número", celula: (e) => e.referencia, larguraPadrao: 120, ordenavel: true },
  { id: "pedido", titulo: "Pedido", celula: (e) => formatarData(e.dataDoPedido), larguraPadrao: 120, ordenavel: true },
  { id: "cliente", titulo: "Cliente", celula: (e) => e.cliente, larguraPadrao: 240, ordenavel: true },
  { id: "previsao", titulo: "Previsão de entrega", celula: (e) => quandoSeEntrega(e.previsaoDeEntrega, e.horaDeEntrega), larguraPadrao: 180, ordenavel: true, filtro: { tipo: "periodo" } },
  { id: "andamento", titulo: "Prontas / entregues", celula: (e) => `${Number(e.fabricadas)} / ${Number(e.entregues)} de ${Number(e.pedidas)}`, larguraPadrao: 190, alinharDireita: true },
  { id: "total", titulo: "Total", celula: (e) => emReais(e.total), larguraPadrao: 130, alinharDireita: true },
  {
    id: "status",
    titulo: "Situação",
    celula: (e) =>
      e.prazo === "Atrasada" ? <Selo tom="perigo">Atrasada</Selo> : e.prazo === "Proxima" ? <Selo tom="alerta">{rotuloDoStatus(e.status)} · perto do prazo</Selo> : <Selo tom={TOM_DO_STATUS[e.status]}>{rotuloDoStatus(e.status)}</Selo>,
    larguraPadrao: 200,
    ordenavel: true,
    filtro: { tipo: "selecao", opcoes: STATUS_DA_ENCOMENDA, emPilulas: true, todos: "Todas" },
  },
  // Só filtra: o prazo já aparece na coluna acima. O servidor calcula pela previsão e pelos dias de alerta, antes de paginar.
  { id: "prazo", titulo: "Prazo", celula: (e) => (e.prazo === "Atrasada" ? "Vencido" : e.prazo === "Proxima" ? "Perto" : "No prazo"), larguraPadrao: 110, visivelPadrao: false, filtro: { tipo: "alternancia", opcoes: PRAZOS } },
];

/** A lista de encomendas: busca por cliente e pelo número (ENC-000001), filtros por situação, período e prazo, totais, consulta e as operações (produção, entrega, cancelamento). */
export function EncomendasLista() {
  const recarregar = useRef<(() => void) | null>(null);
  const { abrir } = useNavegacao();
  const [aberta, setAberta] = useState<{ id: string; acao?: AcaoNoDetalhe } | null>(null);
  const notificar = useNotificar();
  const aoMudarAsEncomendas = useCallback(() => recarregar.current?.(), []);
  // Registrar na aba "Nova encomenda" atualiza esta lista.
  useAoMudar(RAIZ_DAS_ENCOMENDAS, aoMudarAsEncomendas);

  const [totais, setTotais] = useState<TotaisDeEncomendas | null>(null);
  // Cada vez que a lista carrega (busca, filtro, entrega...), os totais vêm junto, com a mesma busca e os mesmos filtros.
  const carregar = useCallback(async (params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<EncomendaResumo>> => {
    const [pagina, novosTotais] = await Promise.all([carregarEncomendas(params), carregarTotaisDeEncomendas(params, sinal).catch(() => null)]);
    if (!sinal.aborted) setTotais(novosTotais);
    return pagina;
  }, []);

  const acoes = useAcoesDaEncomenda({ abrir: (id, acao) => setAberta({ id, acao }), aoMudar: () => recarregar.current?.() });

  async function colocarEmProducao(marcadas: EncomendaResumo[], limpar: () => void) {
    const abertas = marcadas.filter((e) => !situacaoDaEncomenda(e).motivoParaNaoIniciar);
    if (abertas.length === 0) {
      notificar({ tipo: "aviso", texto: "Nenhuma das marcadas está aberta com peça por produzir." });
      return;
    }
    const resultados = await Promise.all(abertas.map((e) => iniciarProducao(e.id)));
    const feitas = resultados.filter((r) => r.ok).length;
    if (feitas > 0) notificar({ tipo: "sucesso", texto: feitas === 1 ? "1 encomenda em produção." : `${feitas} encomendas em produção.` });
    if (feitas < abertas.length) notificar({ tipo: "erro", texto: "Algumas encomendas não mudaram. Confira a lista." });
    limpar();
    recarregar.current?.();
  }

  return (
    <>
      <h1 className="sr-only">Encomendas</h1>
      <DataGrid<EncomendaResumo>
        chave="encomendas"
        titulo="Encomendas"
        colunas={COLUNAS}
        carregar={carregar}
        idDaLinha={(e) => e.id}
        aoAbrir={(e) => setAberta({ id: e.id })}
        acoes={acoes}
        selecao={{ rotulo: (e) => `Marcar ${e.referencia}`, acoes: [{ id: "iniciar", rotulo: "Colocar em produção", aoClicar: (marcadas, limpar) => void colocarEmProducao(marcadas, limpar) }] }}
        novo={{ rotulo: "Nova encomenda", aoClicar: () => void abrir("encomendas/encomendas/nova") }}
        estatisticas={<TotaisDasEncomendas totais={totais} />}
        recarregarRef={recarregar}
        mensagemVazia="Nenhuma encomenda registrada ainda. Use o botão + para registrar."
      />
      <DetalheDaEncomenda encomendaId={aberta?.id ?? null} acaoInicial={aberta?.acao} aoFechar={() => setAberta(null)} aoMudar={() => recarregar.current?.()} />
    </>
  );
}
