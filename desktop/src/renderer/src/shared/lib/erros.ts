export type TipoDeErro = "rede" | "sessao" | "permissao" | "nao-encontrado" | "conflito" | "validacao" | "servidor";

export interface ErroDeTela {
  tipo: TipoDeErro;
  titulo: string;
  detalhe?: string;
  /** Código para o usuário informar ao suporte (traceId do servidor). */
  rastreio?: string;
  /** Vale a pena oferecer "Tentar novamente". */
  repetivel: boolean;
}

const TITULOS: Record<TipoDeErro, string> = {
  rede: "Sem conexão com o servidor",
  sessao: "Sua sessão expirou",
  permissao: "Sem permissão",
  "nao-encontrado": "Não encontrado",
  conflito: "O registro mudou",
  validacao: "Há dados inválidos",
  servidor: "Algo deu errado no servidor",
};

const DETALHES: Record<TipoDeErro, string> = {
  rede: "Verifique sua internet ou o Tailscale e tente novamente.",
  sessao: "Entre novamente para continuar.",
  permissao: "Seu usuário não tem acesso a esta informação. Procure o administrador.",
  "nao-encontrado": "Este registro não existe mais ou foi removido.",
  conflito: "Outra pessoa alterou este registro. Recarregue para ver a versão atual.",
  validacao: "Corrija os campos indicados e tente de novo.",
  servidor: "Tente novamente em instantes. Se continuar, informe o código abaixo ao suporte.",
};

/** Traduz uma resposta HTTP de erro (ProblemDetails) para o que a tela deve mostrar. */
export function classificarResposta(status: number, corpo?: { title?: string; traceId?: string }): ErroDeTela {
  const tipo: TipoDeErro =
    status === 401
      ? "sessao"
      : status === 403
        ? "permissao"
        : status === 404
          ? "nao-encontrado"
          : status === 409
            ? "conflito"
            : status === 400 || status === 422
              ? "validacao"
              : status === 503 && corpo?.title?.includes("conectar")
                ? "rede"
                : "servidor";

  return {
    tipo,
    titulo: TITULOS[tipo],
    // Mensagens de regra de negócio (422) vêm prontas do servidor; as demais usamos as nossas.
    detalhe: status === 422 && corpo?.title ? corpo.title : DETALHES[tipo],
    rastreio: tipo === "servidor" ? corpo?.traceId : undefined,
    repetivel: tipo === "rede" || tipo === "servidor" || tipo === "conflito",
  };
}

/** Para falhas sem resposta (exceção ao chamar a ponte). */
export function classificarFalha(_falha: unknown): ErroDeTela {
  return { tipo: "rede", titulo: TITULOS.rede, detalhe: DETALHES.rede, repetivel: true };
}
