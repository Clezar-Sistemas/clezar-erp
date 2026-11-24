import type { CadastroDePessoa } from "@/features/pessoas/cadastro";
import { alterarSituacaoDoRevendedor, atualizarRevendedor, carregarRevendedores, criarRevendedor, obterRevendedor } from "./api";

/** O cadastro tem uma rota só, no módulo Fichas. */
const RAIZ = "fichas/revendedores";

export const CADASTRO_DE_REVENDEDORES: CadastroDePessoa = {
  singular: "revendedor",
  comVendas: true,
  comComissaoPadrao: true,
  plural: "Revendedores",
  novo: "Novo revendedor",
  cadastrar: "Cadastrar revendedor",
  carregando: "Carregando revendedor",
  avisoDesativado: "Revendedor desativado: não aparece nas buscas de ficha.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas de ficha. O histórico é mantido e você pode reativar depois.`,
  raiz: () => RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
  carregar: carregarRevendedores,
  obter: obterRevendedor,
  criar: criarRevendedor,
  atualizar: atualizarRevendedor,
  alterarSituacao: alterarSituacaoDoRevendedor,
};
