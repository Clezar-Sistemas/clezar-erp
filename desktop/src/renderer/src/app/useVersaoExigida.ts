import { useEffect, useState } from "react";
import type { SituacaoDaVersao } from "@comum/tipos";

export const INTERVALO_DA_VERSAO_MS = 3_000;

/**
 * Pergunta, ao abrir o app e a cada troca de servidor, se esta versão ainda é aceita; insiste até ter resposta.
 * Só devolve algo quando é preciso atualizar. Não pergunta de novo durante o uso, para não derrubar um formulário aberto.
 */
export function useVersaoExigida(servidor: string | null): SituacaoDaVersao | null {
  const [resposta, setResposta] = useState<{ servidor: string; situacao: SituacaoDaVersao } | null>(null);

  useEffect(() => {
    if (!servidor) return;
    let vivo = true;
    let tempo: ReturnType<typeof setTimeout>;
    const checar = async () => {
      const situacao = await window.clezar.servidor.versao().catch(() => null);
      if (!vivo) return;
      if (situacao) setResposta({ servidor, situacao });
      else tempo = setTimeout(() => void checar(), INTERVALO_DA_VERSAO_MS);
    };
    void checar();
    return () => {
      vivo = false;
      clearTimeout(tempo);
    };
  }, [servidor]);

  return resposta && resposta.servidor === servidor && resposta.situacao.exigeAtualizar ? resposta.situacao : null;
}
