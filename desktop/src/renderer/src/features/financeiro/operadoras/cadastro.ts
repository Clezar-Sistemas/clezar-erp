import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";
import { alterarSituacaoDaOperadora, atualizarOperadora, carregarOperadoras, criarOperadora, obterOperadora } from "./api";

/** O cadastro tem uma rota só, no módulo Financeiro. */
const RAIZ = "financeiro/operadoras";

/**
 * Operadora de cartão (Stone, Cielo...): só o nome. O app a monta na mesma tela dos cadastros com nome (`CadastroComNomeRotas`):
 * o formato é o mesmo, então este objeto serve a ela sem importar nada de Estoque.
 */
const TEXTOS_E_ROTAS: TextosDoCadastro & RotasDoCadastro = {
  singular: "operadora",
  plural: "Operadoras",
  novo: "Nova operadora",
  cadastrar: "Cadastrar operadora",
  carregando: "Carregando operadora",
  dados: "Dados da operadora",
  avisoDesativado: "Operadora desativada: não aparece nas buscas.",
  inativado: "Operadora inativada.",
  reativado: "Operadora reativada.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas. O histórico é mantido e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};

export const CADASTRO_DE_OPERADORAS = {
  ...TEXTOS_E_ROTAS,
  carregar: carregarOperadoras,
  obter: obterOperadora,
  criar: criarOperadora,
  atualizar: atualizarOperadora,
  alterarSituacao: alterarSituacaoDaOperadora,
};
