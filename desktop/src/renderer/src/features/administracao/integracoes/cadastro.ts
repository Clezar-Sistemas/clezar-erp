import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

export const RAIZ_DE_INTEGRACOES = "administracao/integracoes";

export const CADASTRO_DE_INTEGRACOES: TextosDoCadastro & RotasDoCadastro = {
  singular: "integração",
  plural: "Integrações",
  novo: "Nova integração",
  cadastrar: "Salvar integração",
  carregando: "Carregando integração",
  dados: "Configuração",
  avisoDesativado: "Integração inativa: ainda não está em uso.",
  inativado: "Integração inativada.",
  reativado: "Integração reativada.",
  mensagemInativar: (nome) => `${nome} deixa de ser usada.`,
  raiz: RAIZ_DE_INTEGRACOES,
  ehRota: (rota) => rota === RAIZ_DE_INTEGRACOES || rota.startsWith(`${RAIZ_DE_INTEGRACOES}/`),
};
