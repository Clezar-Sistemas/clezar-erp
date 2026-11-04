import type { RotasDoCadastro, TextosDoCadastro } from "@/features/estoque/cadastro";

/** O cadastro tem uma rota só, no módulo Estoque. */
const RAIZ = "estoque/grades";

export const CADASTRO_DE_GRADES: TextosDoCadastro & RotasDoCadastro = {
  singular: "grade",
  plural: "Grades",
  novo: "Nova grade",
  cadastrar: "Cadastrar grade",
  carregando: "Carregando grade",
  dados: "Dados da grade",
  avisoDesativado: "Grade desativada: não aparece nas buscas de produto.",
  inativado: "Grade inativada.",
  reativado: "Grade reativada.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas de produto. Os produtos que já usam esta grade continuam como estão, e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};
