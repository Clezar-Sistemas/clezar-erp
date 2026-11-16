import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

/** O cadastro tem uma rota só, no módulo Financeiro. */
const RAIZ = "financeiro/meios-de-pagamento";

export const CADASTRO_DE_MEIOS: TextosDoCadastro & RotasDoCadastro = {
  singular: "meio de pagamento",
  plural: "Meios de pagamento",
  novo: "Novo meio de pagamento",
  cadastrar: "Cadastrar meio de pagamento",
  carregando: "Carregando meio de pagamento",
  dados: "Dados do meio de pagamento",
  avisoDesativado: "Meio de pagamento desativado: não aparece nas buscas.",
  inativado: "Meio de pagamento inativado.",
  reativado: "Meio de pagamento reativado.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas. O histórico é mantido e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};
