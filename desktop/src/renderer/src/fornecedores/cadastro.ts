import type { CadastroDePessoa } from "@/pessoas/cadastro";
import { alterarSituacaoDoFornecedor, atualizarFornecedor, carregarFornecedores, criarFornecedor, obterFornecedor } from "./api";
import { RAIZ_DE_FORNECEDORES } from "./raiz";

export const CADASTRO_DE_FORNECEDORES: CadastroDePessoa = {
  singular: "fornecedor",
  plural: "Fornecedores",
  novo: "Novo fornecedor",
  cadastrar: "Cadastrar fornecedor",
  carregando: "Carregando fornecedor",
  avisoDesativado: "Fornecedor desativado: não aparece nas buscas de compra.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas de compra. O histórico é mantido e você pode reativar depois.`,
  raiz: () => RAIZ_DE_FORNECEDORES,
  carregar: carregarFornecedores,
  obter: obterFornecedor,
  criar: criarFornecedor,
  atualizar: atualizarFornecedor,
  alterarSituacao: alterarSituacaoDoFornecedor,
};
