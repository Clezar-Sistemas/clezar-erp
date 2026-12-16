import type { AcaoDaGrid } from "@/shared/grid/DataGrid";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { useNotificar } from "@/shared/ui/Toasts";
import { IconeAbrir, IconeAgenda, IconeConfirmar, IconeInativar, IconeRestaurar, IconeWhatsapp, IconeCaixa, IconeDocumento, IconeImprimir, IconeLapis, IconeVendas } from "@/shared/ui/icones";
import { useEntregarEncomenda } from "@/app/entrega/useEntregarEncomenda";
import { useAbrirProducao } from "@/features/encomendas/producao/useAbrirProducao";
import { useVerHistorico } from "@/app/VerHistorico";
import { desfazerProducao, iniciarProducao, obterEncomenda, registrarProducao, type Encomenda, type EncomendaResumo, type ResultadoDaEncomenda } from "./api";
import { pedidoDaEncomenda } from "./pedido";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { faltaFabricar, situacaoDaEncomenda } from "./valores";

/** O que o detalhe já abre fazendo, quando a ação vem do menu da lista ou da fila. */
export type AcaoNoDetalhe = "avisar" | "cancelar" | "editar";

interface Opcoes {
  abrir: (id: string, acao?: AcaoNoDetalhe) => void;
  aoMudar: () => void;
}

/** As ações de uma encomenda (botão direito e três pontos), iguais na lista e na fila do Início. As que não cabem ficam no lugar, com o motivo. */
export function useAcoesDaEncomenda({ abrir, aoMudar }: Opcoes) {
  const notificar = useNotificar();
  const confirmar = useConfirmar();
  const verHistorico = useVerHistorico();
  const imprimir = useImprimirDocumento();
  const entregar = useEntregarEncomenda();
  const abrirProducao = useAbrirProducao();

  async function imprimirPedido(id: string) {
    const { registro } = await obterEncomenda(id);
    if (registro) await imprimir(pedidoDaEncomenda(registro));
    else notificar({ tipo: "erro", texto: "Não foi possível abrir a encomenda." });
  }

  async function executar(chamada: () => Promise<ResultadoDaEncomenda<Encomenda>>, sucesso: string) {
    const resultado = await chamada();
    if (resultado.ok) {
      notificar({ tipo: "sucesso", texto: sucesso });
      aoMudar();
      return;
    }
    notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível alterar a encomenda." });
  }

  async function marcarTudoComoPronto(resumo: EncomendaResumo) {
    const sim = await confirmar({ titulo: `Marcar a ${resumo.referencia} como pronta?`, mensagem: "Todas as peças que faltam entram como fabricadas.", confirmar: "Marcar como pronta", focoNaConfirmacao: true });
    if (!sim) return;
    const { registro } = await obterEncomenda(resumo.id);
    if (!registro) {
      notificar({ tipo: "erro", texto: "Não foi possível abrir a encomenda." });
      return;
    }
    const itens = registro.itens.filter((i) => !i.doEstoque && faltaFabricar(i) > 0).map((i) => ({ itemDeEncomendaId: i.id, quantidade: faltaFabricar(i) }));
    await executar(() => registrarProducao(resumo.id, itens), `${resumo.referencia} pronta para entregar.`);
  }

  return (e: EncomendaResumo): AcaoDaGrid[] => {
    const s = situacaoDaEncomenda(e);
    const secundaria = (acao: Omit<AcaoDaGrid, "secundaria">): AcaoDaGrid => ({ ...acao, secundaria: true });
    return [
      { id: "abrir", rotulo: `Abrir ${e.referencia}`, rotuloDoMenu: "Abrir", icone: <IconeAbrir />, aoClicar: () => abrir(e.id) },
      secundaria({
        id: "producao",
        rotulo: "Produção",
        icone: <IconeCaixa />,
        aoClicar: () => undefined,
        filhos: [
          s.podeVoltarParaAberta
            ? { id: "desfazer", rotulo: "Voltar para aberta", icone: <IconeRestaurar />, aoClicar: () => void executar(() => desfazerProducao(e.id), `${e.referencia} voltou para aberta.`) }
            : { id: "iniciar", rotulo: "Marcar como iniciada", icone: <IconeAgenda />, tom: "alerta" as const, indisponivelPorque: s.motivoParaNaoIniciar, aoClicar: () => void executar(() => iniciarProducao(e.id), `${e.referencia} em produção.`) },
          { id: "produzir", rotulo: "Registrar o que ficou pronto", icone: <IconeCaixa />, indisponivelPorque: s.motivoParaNaoProduzir, aoClicar: () => abrirProducao(e.id) },
          { id: "pronta", rotulo: "Marcar tudo como pronto", icone: <IconeConfirmar />, tom: "sucesso" as const, indisponivelPorque: s.motivoParaNaoProduzir, aoClicar: () => void marcarTudoComoPronto(e) },
        ],
      }),
      secundaria({ id: "entregar", rotulo: "Fazer a venda", icone: <IconeVendas />, tom: "sucesso", indisponivelPorque: s.motivoParaNaoEntregar, aoClicar: () => void entregar(e.id) }),
      secundaria({ id: "editar", rotulo: "Editar", icone: <IconeLapis />, indisponivelPorque: e.status === "Cancelada" ? "A encomenda está cancelada." : e.status === "Entregue" ? "A encomenda já foi toda entregue." : undefined, aoClicar: () => abrir(e.id, "editar") }),
      secundaria({ id: "avisar", rotulo: "Avisar pelo WhatsApp", icone: <IconeWhatsapp />, indisponivelPorque: s.motivoParaNaoAvisar, aoClicar: () => abrir(e.id, "avisar") }),
      secundaria({ id: "pedido", rotulo: "Pedido em PDF", icone: <IconeImprimir />, aoClicar: () => void imprimirPedido(e.id) }),
      ...(verHistorico ? [secundaria({ id: "historico", rotulo: "Ver histórico", icone: <IconeDocumento />, aoClicar: () => verHistorico("Encomenda", e.id) })] : []),
      secundaria({ id: "cancelar", rotulo: "Cancelar encomenda", icone: <IconeInativar />, tom: "perigo", indisponivelPorque: s.motivoParaNaoCancelar, aoClicar: () => abrir(e.id, "cancelar") }),
    ];
  };
}
