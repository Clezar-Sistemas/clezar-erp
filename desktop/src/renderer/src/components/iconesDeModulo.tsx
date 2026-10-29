import type { ComponentType, SVGProps } from "react";
import {
  IconeCadastros,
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
