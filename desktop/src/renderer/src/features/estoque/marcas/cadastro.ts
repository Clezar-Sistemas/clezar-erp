import type { CadastroComNome } from "@/features/estoque/cadastro";
import { alterarSituacaoDaMarca, atualizarMarca, carregarMarcas, criarMarca, obterMarca } from "./api";

/** O cadastro tem uma rota só, no módulo Estoque. */
const RAIZ = "estoque/marcas";

export const CADASTRO_DE_MARCAS: CadastroComNome = {
  singular: "marca",
  plural: "Marcas",
  novo: "Nova marca",
  cadastrar: "Cadastrar marca",
  carregando: "Carregando marca",
  dados: "Dados da marca",
  avisoDesativado: "Marca desativada: não aparece nas buscas de produto.",
  inativado: "Marca inativada.",
  reativado: "Marca reativada.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas de produto. O histórico é mantido e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
  carregar: carregarMarcas,
  obter: obterMarca,
  criar: criarMarca,
  atualizar: atualizarMarca,
  alterarSituacao: alterarSituacaoDaMarca,
};
