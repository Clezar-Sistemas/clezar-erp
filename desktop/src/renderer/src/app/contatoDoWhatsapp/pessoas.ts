import { carregarRevendedores, criarRevendedor } from "@/features/pessoas/revendedores/api";
import { criarCliente, type ClienteResumo } from "@/features/pessoas/clientes/api";
import type { PedidoDePessoa } from "@/features/pessoas/cadastro";
import { vincularCliente, vincularRevendedor, type Conversa } from "@/features/whatsapp/inbox/api";

/** O que muda entre ligar o contato a um cliente e a um revendedor. */
export interface TipoDeContato {
  nome: "cliente" | "revendedor";
  rotulo: string;
  /** O módulo onde o cadastro mora: dá a cor dos botões. */
  modulo: string;
  rotaDoCadastro: (id: string) => string;
  idNaConversa: (c: Conversa) => string | null;
  nomeNaConversa: (c: Conversa) => string | null;
  vincular: (conversaId: string, pessoaId: string) => Promise<string | null>;
  criar: typeof criarCliente;
  /** Sem ela, o seletor busca clientes. */
  buscar?: (termo: string) => Promise<ClienteResumo[]>;
}

export const CLIENTE: TipoDeContato = {
  nome: "cliente",
  rotulo: "Cliente",
  modulo: "cadastros",
  rotaDoCadastro: (id) => `cadastros/clientes/${id}`,
  idNaConversa: (c) => c.clienteId,
  nomeNaConversa: (c) => c.clienteNome,
  vincular: vincularCliente,
  criar: criarCliente,
};

export const REVENDEDOR: TipoDeContato = {
  nome: "revendedor",
  rotulo: "Revendedor",
  modulo: "fichas",
  rotaDoCadastro: (id) => `fichas/revendedores/${id}`,
  idNaConversa: (c) => c.revendedorId,
  nomeNaConversa: (c) => c.revendedorNome,
  vincular: vincularRevendedor,
  criar: async (pedido: PedidoDePessoa) => {
    const resultado = await criarRevendedor(pedido);
    return resultado.ok ? { ...resultado, cliente: resultado.registro } : resultado;
  },
  buscar: async (termo) => (await carregarRevendedores({ busca: termo, pagina: 1, tamanho: 8, ordenar: [{ coluna: "nome", direcao: "asc" }], filtros: { ativo: "true" } })).itens,
};
