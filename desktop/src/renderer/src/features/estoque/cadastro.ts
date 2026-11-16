import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import type { components } from "@comum/api/schema";

/**
 * Marca e coleção têm os mesmos dados (só o nome e a situação) e a mesma tela. O que muda é o nome, os textos e o
 * servidor que guarda. Cada cadastro entrega um `CadastroComNome`.
 */
// Os contratos de marca e de coleção têm o mesmo formato; o da marca serve de molde para o tipo comum.
export type RegistroCompleto = components["schemas"]["MarcaDto"];
export type RegistroResumo = components["schemas"]["MarcaResumoDto"];
export type PedidoDeRegistro = components["schemas"]["MarcaRequest"];
export type ResultadoDoRegistro = ResultadoDoSalvar & { registro?: RegistroCompleto };

// Os textos e as rotas são os mesmos em qualquer módulo; ficam em app/cadastro para o Financeiro usar também.
export type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";
import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

/** O que só lê: quem apenas lista ou busca registros (um seletor, por exemplo) depende só disto. */
export interface LeituraDoCadastro {
  carregar(params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<RegistroResumo>>;
  obter(id: string): Promise<{ registro?: RegistroCompleto; status: number }>;
}

/** O que grava. */
export interface GravacaoDoCadastro {
  criar(pedido: PedidoDeRegistro): Promise<ResultadoDoRegistro>;
  atualizar(id: string, pedido: PedidoDeRegistro): Promise<ResultadoDoRegistro>;
  alterarSituacao(id: string, ativo: boolean): Promise<boolean>;
}

/** Tudo que a tela de um cadastro com nome precisa. Cada cadastro entrega um destes. */
export interface CadastroComNome extends TextosDoCadastro, RotasDoCadastro, LeituraDoCadastro, GravacaoDoCadastro {}
