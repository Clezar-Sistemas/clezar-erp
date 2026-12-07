import type { ComponentType, SVGProps } from "react";
import type { ItemDeModulo } from "@/app/modulos";
import {
  IconeAgenda,
  IconeBanco,
  IconeCadastros,
  IconeCaixa,
  IconeCarteira,
  IconeCartao,
  IconeConciliacao,
  IconeEngrenagem,
  IconeExtrato,
  IconeFluxo,
  IconePagar,
  IconeReceber,
  IconeCategoria,
  IconeColecao,
  IconeComposicao,
  IconeSelo,
  IconeGrade,
  IconeMarca,
  IconeProduto,
  IconeDocumento,
  IconeMais,
  IconeCompras,
  IconeEncomendas,
  IconeEstoque,
  IconeFichas,
  IconeFinanceiro,
  IconeFiscal,
  IconeInicio,
  IconePadroes,
  IconeVendas,
  IconeWhatsapp,
} from "@/shared/ui/icones";

const ICONES: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  inicio: IconeInicio,
  cadastros: IconeCadastros,
  estoque: IconeEstoque,
  vendas: IconeVendas,
  financeiro: IconeFinanceiro,
  fichas: IconeFichas,
  encomendas: IconeEncomendas,
  compras: IconeCompras,
  fiscal: IconeFiscal,
  exemplo: IconePadroes,
  administracao: IconeCadastros,
  empresa: IconeEngrenagem,
  relatorios: IconeFluxo,
  whatsapp: IconeWhatsapp,
};

export function IconeDoModulo({ id }: { id: string }) {
  const Icone = ICONES[id] ?? IconePadroes;
  return <Icone />;
}

const ICONES_DE_ITEM = {
  mais: IconeMais,
  caixa: IconeCaixa,
  prancheta: IconeFichas,
  documento: IconeDocumento,
  pessoas: IconeCadastros,
  grade: IconeGrade,
  categoria: IconeCategoria,
  marca: IconeMarca,
  colecao: IconeColecao,
  composicao: IconeComposicao,
  selo: IconeSelo,
  produto: IconeProduto,
  banco: IconeBanco,
  cartao: IconeCartao,
  receber: IconeReceber,
  pagar: IconePagar,
  carteira: IconeCarteira,
  extrato: IconeExtrato,
  conciliacao: IconeConciliacao,
  fluxo: IconeFluxo,
  agenda: IconeAgenda,
};

/** Ícone de uma tela de módulo (nova, consultar, cadastro...). Sem ícone declarado, usa o de documento. */
export function IconeDoItemDeModulo({ icone }: { icone?: ItemDeModulo["icone"] }) {
  const Icone = ICONES_DE_ITEM[icone ?? "documento"];
  return <Icone />;
}
