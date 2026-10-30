import type { CadastroDePessoa } from "@/pessoas/cadastro";
import { alterarSituacaoDoRevendedor, atualizarRevendedor, carregarRevendedores, criarRevendedor, obterRevendedor } from "./api";
import { RAIZ_DE_REVENDEDORES } from "./raiz";

export const CADASTRO_DE_REVENDEDORES: CadastroDePessoa = {
  singular: "revendedor",
  plural: "Revendedores",
  novo: "Novo revendedor",
  cadastrar: "Cadastrar revendedor",
  carregando: "Carregando revendedor",
  avisoDesativado: "Revendedor desativado: não aparece nas buscas de ficha.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas de ficha. O histórico é mantido e você pode reativar depois.`,
  raiz: () => RAIZ_DE_REVENDEDORES,
  carregar: carregarRevendedores,
  obter: obterRevendedor,
  criar: criarRevendedor,
  atualizar: atualizarRevendedor,
  alterarSituacao: alterarSituacaoDoRevendedor,
};
