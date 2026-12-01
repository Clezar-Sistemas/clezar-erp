import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

export const RAIZ_DE_EMPRESAS = "administracao/empresas";

export const CADASTRO_DE_EMPRESAS: TextosDoCadastro & RotasDoCadastro = {
  singular: "empresa",
  plural: "Empresas",
  novo: "Nova empresa",
  cadastrar: "Cadastrar empresa",
  carregando: "Carregando empresa",
  dados: "Dados da empresa",
  avisoDesativado: "Empresa desativada: os usuários dela não conseguem escolhê-la ao entrar.",
  inativado: "Empresa inativada.",
  reativado: "Empresa reativada.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer para os usuários ao entrar. Os dados são mantidos e você pode reativar depois.`,
  raiz: RAIZ_DE_EMPRESAS,
  ehRota: (rota) => rota === RAIZ_DE_EMPRESAS || rota.startsWith(`${RAIZ_DE_EMPRESAS}/`),
};

export const RAIZ_DE_MINHAS_EMPRESAS = "empresa/empresas";

/** As empresas do próprio usuário (Configurações): ele edita, mas não cria nem inativa. */
export const CADASTRO_DE_MINHAS_EMPRESAS: TextosDoCadastro & RotasDoCadastro = {
  ...CADASTRO_DE_EMPRESAS,
  plural: "Minhas empresas",
  raiz: RAIZ_DE_MINHAS_EMPRESAS,
  ehRota: (rota) => rota === RAIZ_DE_MINHAS_EMPRESAS || rota.startsWith(`${RAIZ_DE_MINHAS_EMPRESAS}/`),
};
