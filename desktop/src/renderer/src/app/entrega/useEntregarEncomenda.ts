import { useNavegacao } from "@/app/navegacao";
import { obterEncomenda, type Encomenda } from "@/features/encomendas/registros/api";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { useNotificar } from "@/shared/ui/Toasts";

/**
 * Fazer a venda de uma encomenda é abrir a venda já preenchida. Só vai o que está pronto: se ainda falta peça, avisa antes e pergunta.
 * Devolve se a tela da venda abriu.
 */
export function useEntregarEncomenda() {
  const { abrir, rota } = useNavegacao();
  const confirmar = useConfirmar();
  const notificar = useNotificar();

  return async (alvo: string | Encomenda): Promise<boolean> => {
    const encomenda = typeof alvo === "string" ? (await obterEncomenda(alvo)).registro : alvo;
    if (!encomenda) {
      notificar({ tipo: "erro", texto: "Não foi possível abrir a encomenda." });
      return false;
    }
    const { referencia } = encomenda;
    if (encomenda.status === "Cancelada" || encomenda.status === "Entregue") {
      notificar({ tipo: "aviso", texto: `A ${referencia} está ${encomenda.status === "Cancelada" ? "cancelada" : "toda entregue"}.` });
      return false;
    }
    const prontas = encomenda.itens.reduce((soma, i) => soma + Number(i.disponivel), 0);
    const aEntregar = encomenda.itens.reduce((soma, i) => soma + Number(i.solicitada) - Number(i.entregue), 0);
    if (prontas === 0) {
      notificar({ tipo: "aviso", texto: `A ${referencia} ainda não tem peça pronta para vender. Registre a produção.` });
      return false;
    }
    if (prontas < aEntregar) {
      const sim = await confirmar({ titulo: "Nem tudo está pronto", mensagem: `Da ${referencia}, ${prontas} de ${aEntregar} peça(s) estão prontas. Fazer a venda só do que está pronto?`, confirmar: "Vender o que está pronto" });
      if (!sim) return false;
    }
    const modulo = rota.startsWith("encomendas") ? "encomendas" : "vendas";
    return abrir(`${modulo}/entregar-encomenda/${encomenda.id}`);
  };
}
