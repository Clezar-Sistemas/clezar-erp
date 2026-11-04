import type { CadastroComNome } from "@/features/estoque/cadastro";
import { alterarSituacaoDaColecao, atualizarColecao, carregarColecoes, criarColecao, obterColecao } from "./api";

/** O cadastro tem uma rota só, no módulo Estoque. */
const RAIZ = "estoque/colecoes";

export const CADASTRO_DE_COLECOES: CadastroComNome = {
  singular: "coleção",
  plural: "Coleções",
  novo: "Nova coleção",
  cadastrar: "Cadastrar coleção",
  carregando: "Carregando coleção",
  dados: "Dados da coleção",
  avisoDesativado: "Coleção desativada: não aparece nas buscas de produto.",
  inativado: "Coleção inativada.",
  reativado: "Coleção reativada.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas de produto. O histórico é mantido e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
  carregar: carregarColecoes,
  obter: obterColecao,
  criar: criarColecao,
  atualizar: atualizarColecao,
  alterarSituacao: alterarSituacaoDaColecao,
};
