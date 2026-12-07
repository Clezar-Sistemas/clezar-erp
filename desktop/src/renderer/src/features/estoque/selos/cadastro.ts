import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

const RAIZ = "estoque/selos";

export const CADASTRO_DE_SELOS: TextosDoCadastro & RotasDoCadastro = {
  singular: "selo",
  plural: "Selos",
  novo: "Novo selo",
  cadastrar: "Cadastrar selo",
  carregando: "Carregando selo",
  dados: "Dados do selo",
  avisoDesativado: "Selo desativado: não aparece para marcar em produtos.",
  inativado: "Selo inativado.",
  reativado: "Selo reativado.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer para marcar em produtos. Quem já tem continua com ele, e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};
