import type { CadastroComNome } from "@/features/estoque/cadastro";
import { alterarSituacaoDaComposicao, atualizarComposicao, carregarComposicoes, criarComposicao, obterComposicao } from "./api";

/** O cadastro tem uma rota só, no módulo Estoque. */
const RAIZ = "estoque/composicoes";

export const CADASTRO_DE_COMPOSICOES: CadastroComNome = {
  singular: "composição",
  plural: "Composições",
  novo: "Nova composição",
  cadastrar: "Cadastrar composição",
  carregando: "Carregando composição",
  dados: "Dados da composição",
  avisoDesativado: "Composição desativada: não aparece nas buscas de produto.",
  inativado: "Composição inativada.",
  reativado: "Composição reativada.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas de produto. O histórico é mantido e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
  carregar: carregarComposicoes,
  obter: obterComposicao,
  criar: criarComposicao,
  atualizar: atualizarComposicao,
  alterarSituacao: alterarSituacaoDaComposicao,
};
