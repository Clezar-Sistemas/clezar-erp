import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

/** O cadastro tem uma rota só, no módulo Financeiro. */
const RAIZ = "compras/condicoes-de-pagamento";

export const CADASTRO_DE_CONDICOES_DE_PAGAMENTO: TextosDoCadastro & RotasDoCadastro = {
  singular: "condição de pagamento",
  plural: "Condições de pagamento",
  novo: "Nova condição de pagamento",
  cadastrar: "Cadastrar condição de pagamento",
  carregando: "Carregando condição de pagamento",
  dados: "Dados da condição de pagamento",
  avisoDesativado: "Condição de pagamento desativada: não aparece nas buscas.",
  inativado: "Condição de pagamento inativada.",
  reativado: "Condição de pagamento reativada.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas. O histórico é mantido e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};
