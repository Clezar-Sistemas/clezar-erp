import type { CadastroDePessoa } from "@/features/pessoas/cadastro";
import { alterarSituacaoDoFornecedor, atualizarFornecedor, carregarFornecedores, criarFornecedor, obterFornecedor } from "./api";

/** O cadastro tem uma rota só, no módulo Compras. */
const RAIZ = "compras/fornecedores";

export const CADASTRO_DE_FORNECEDORES: CadastroDePessoa = {
  singular: "fornecedor",
  comCompras: true,
  plural: "Fornecedores",
  novo: "Novo fornecedor",
  cadastrar: "Cadastrar fornecedor",
  carregando: "Carregando fornecedor",
  avisoDesativado: "Fornecedor desativado: não aparece nas buscas de compra.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas de compra. O histórico é mantido e você pode reativar depois.`,
  raiz: () => RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
  carregar: carregarFornecedores,
  obter: obterFornecedor,
  criar: criarFornecedor,
  atualizar: atualizarFornecedor,
  alterarSituacao: alterarSituacaoDoFornecedor,
};
