import { useEffect, useRef, useState } from "react";
import type { SituacaoDaVersao } from "@comum/tipos";

export const INTERVALO_DA_VERSAO_MS = 3_000;

export interface VersaoExigida {
  /** O servidor já disse se aceita esta versão. Antes disso, a tela de login não aparece. */
  respondida: boolean;
  /** Preenchida só quando é preciso atualizar para usar o sistema. */
  exigida: SituacaoDaVersao | null;
}

/**
 * Pergunta, ao abrir o app e cada vez que ele volta ao login, se esta versão ainda é aceita; insiste até ter resposta.
 * Não pergunta durante o uso, para não derrubar um formulário aberto.
 */
export function useVersaoExigida(servidor: string | null, autenticado = false): VersaoExigida {
  const [situacao, setSituacao] = useState<SituacaoDaVersao | null>(null);
  const respondeu = useRef(false);

  useEffect(() => {
    if (!servidor || (autenticado && respondeu.current)) return;
    let vivo = true;
    let tempo: ReturnType<typeof setTimeout>;
    const checar = async () => {
      const resposta = await window.clezar.servidor.versao().catch(() => null);
      if (!vivo) return;
      if (resposta) {
        respondeu.current = true;
        setSituacao(resposta);
      } else tempo = setTimeout(() => void checar(), INTERVALO_DA_VERSAO_MS);
    };
    void checar();
    return () => {
      vivo = false;
      clearTimeout(tempo);
    };
  }, [servidor, autenticado]);

  return { respondida: situacao !== null, exigida: situacao?.exigeAtualizar ? situacao : null };
}
