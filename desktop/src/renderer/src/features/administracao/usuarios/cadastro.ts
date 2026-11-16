import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

export const RAIZ_DE_USUARIOS = "administracao/usuarios";

export const CADASTRO_DE_USUARIOS: TextosDoCadastro & RotasDoCadastro = {
  singular: "usuário",
  plural: "Usuários",
  novo: "Novo usuário",
  cadastrar: "Cadastrar usuário",
  carregando: "Carregando usuário",
  dados: "Dados do usuário",
  avisoDesativado: "Usuário desativado: não consegue entrar no sistema.",
  inativado: "Usuário inativado.",
  reativado: "Usuário reativado.",
  mensagemInativar: (nome) => `${nome} perde o acesso agora, e as sessões abertas são encerradas. Você pode reativar depois.`,
  raiz: RAIZ_DE_USUARIOS,
  ehRota: (rota) => rota === RAIZ_DE_USUARIOS || rota.startsWith(`${RAIZ_DE_USUARIOS}/`),
};
