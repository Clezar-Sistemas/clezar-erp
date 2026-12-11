import { useState } from "react";
import { useNotificar } from "@/shared/ui/Toasts";
import { registrarProducao, type Encomenda } from "./api";
import { producaoDigitada } from "./valores";

/**
 * O que se digita como fabricado agora, por item (positivo soma; com sinal de menos corrige), e o registro disso. A produção não mexe
 * no estoque.
 */
export function useProducaoDaEncomenda(encomenda: Encomenda | null, aoRegistrada: (encomenda: Encomenda) => void) {
  const notificar = useNotificar();
  const [valores, setValores] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const itens = encomenda?.itens.filter((i) => !i.doEstoque) ?? [];
  const digitado = (id: string) => producaoDigitada(valores[id] ?? "");
  const invalido = itens.find((i) => {
    const q = digitado(i.id);
    return Number.isNaN(q) || Number(i.fabricada) + q > Number(i.solicitada) || Number(i.fabricada) + q < Number(i.entregue);
  });
  const alterados = itens.filter((i) => digitado(i.id) !== 0 && !Number.isNaN(digitado(i.id)));
  const motivo = invalido ? `Confira ${invalido.referencia} ${invalido.tamanho}: passa do pedido ou fica abaixo do já entregue.` : alterados.length === 0 ? "Informe em cada item quanto foi fabricado." : undefined;

  async function registrar() {
    if (!encomenda || motivo || salvando) return;
    setSalvando(true);
    try {
      const resultado = await registrarProducao(encomenda.id, alterados.map((i) => ({ itemDeEncomendaId: i.id, quantidade: digitado(i.id) })));
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `Produção da ${encomenda.referencia} registrada.` });
        setValores({});
        aoRegistrada(resultado.registro);
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível registrar a produção." });
    } finally {
      setSalvando(false);
    }
  }

  return {
    valor: (id: string) => valores[id] ?? "",
    mudar: (id: string, valor: string) => setValores((v) => ({ ...v, [id]: valor })),
    digitando: Object.values(valores).some((v) => v !== ""),
    salvando,
    motivo,
    registrar,
  };
}
