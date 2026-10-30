import type { ComponentType, SVGProps } from "react";
import type { ItemDeModulo } from "@/lib/modulos";
import {
  IconeCadastros,
  IconeCaixa,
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
} from "@/components/icones";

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
};

export function IconeDoModulo({ id }: { id: string }) {
  const Icone = ICONES[id] ?? IconePadroes;
  return <Icone />;
}

const ICONES_DE_ITEM = { mais: IconeMais, caixa: IconeCaixa, prancheta: IconeFichas, documento: IconeDocumento, pessoas: IconeCadastros };

/** Ícone de uma tela de módulo (nova, consultar, cadastro...). Sem ícone declarado, usa o de documento. */
export function IconeDoItemDeModulo({ icone }: { icone?: ItemDeModulo["icone"] }) {
  const Icone = ICONES_DE_ITEM[icone ?? "documento"];
  return <Icone />;
}
