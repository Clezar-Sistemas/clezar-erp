import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

const RAIZ = "empresa/modelos-de-catalogo";

export const ROTA_DE_GERAR_CATALOGO = "estoque/gerar-catalogo";

export const CADASTRO_DE_MODELOS: TextosDoCadastro & RotasDoCadastro = {
  singular: "modelo",
  plural: "Modelos de catálogo",
  novo: "Novo modelo",
  cadastrar: "Salvar modelo",
  carregando: "Carregando modelo",
  dados: "Desenho do modelo",
  avisoDesativado: "Modelo desativado: não aparece em Gerar catálogo.",
  inativado: "Modelo inativado.",
  reativado: "Modelo reativado.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer em Gerar catálogo. Você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};
