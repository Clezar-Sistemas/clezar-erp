import type { CadastroDePessoa } from "@/features/pessoas/cadastro";
import { alterarSituacao, atualizarCliente, carregarClientes, criarCliente, obterCliente } from "./api";
import { ehRotaDeClientes, raizDosClientes } from "./raiz";

export const CADASTRO_DE_CLIENTES: CadastroDePessoa = {
  singular: "cliente",
  comVendas: true,
  rastreavel: true,
  comFoto: true,
  plural: "Clientes",
  novo: "Novo cliente",
  cadastrar: "Cadastrar cliente",
  carregando: "Carregando cliente",
  avisoDesativado: "Cliente desativado: não aparece nas buscas de venda.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas de venda e encomenda. O histórico é mantido e você pode reativar depois.`,
  raiz: raizDosClientes,
  ehRota: ehRotaDeClientes,
  carregar: carregarClientes,
  obter: async (id) => {
    const { cliente, status } = await obterCliente(id);
    return { registro: cliente, status };
  },
  criar: async (pedido) => {
    const { cliente, ...resto } = await criarCliente(pedido);
    return { ...resto, registro: cliente };
  },
  atualizar: async (id, pedido) => {
    const { cliente, ...resto } = await atualizarCliente(id, pedido);
    return { ...resto, registro: cliente };
  },
  alterarSituacao,
};
