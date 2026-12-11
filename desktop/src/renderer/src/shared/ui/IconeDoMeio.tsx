import type { SVGProps } from "react";

type Props = SVGProps<SVGSVGElement>;

/** Os tipos de meio de pagamento que têm ícone (os mesmos que o servidor publica). */
export type TipoComIcone = "Dinheiro" | "Pix" | "CartaoDeDebito" | "CartaoDeCredito" | "Boleto" | "Transferencia" | "Outros";

function Base({ children, ...props }: Props) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
      {children}
    </svg>
  );
}

const Dinheiro = (p: Props) => (
  <Base {...p}>
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.75" />
    <path d="M6 9.5v.01M18 14.5v.01" />
  </Base>
);

/** O losango do PIX, com as quatro pontas que se encontram no meio. */
const Pix = (p: Props) => (
  <Base {...p}>
    <path d="m12 3 4 4M12 3 8 7M12 21l4-4M12 21l-4-4" />
    <path d="M3 12l4-4h2.2a2 2 0 0 1 1.4.6L12 10l1.4-1.4a2 2 0 0 1 1.4-.6H17l4 4-4 4h-2.2a2 2 0 0 1-1.4-.6L12 14l-1.4 1.4a2 2 0 0 1-1.4.6H7z" />
  </Base>
);

const Cartao = (p: Props) => (
  <Base {...p}>
    <rect x="2.5" y="5" width="19" height="14" rx="2" />
    <path d="M2.5 10h19" />
  </Base>
);

const CartaoDeCredito = (p: Props) => (
  <Base {...p}>
    <rect x="2.5" y="5" width="19" height="14" rx="2" />
    <path d="M2.5 10h19M6 15h4" />
  </Base>
);

const CartaoDeDebito = (p: Props) => (
  <Base {...p}>
    <rect x="2.5" y="5" width="19" height="14" rx="2" />
    <path d="M2.5 10h19M6 15h2M10 15h2" />
  </Base>
);

const Boleto = (p: Props) => (
  <Base {...p}>
    <path d="M4 5v14M7 5v14M11 5v14M14 5v14M17 5v14M20 5v14" strokeWidth="1.5" />
  </Base>
);

const Transferencia = (p: Props) => (
  <Base {...p}>
    <path d="M4 8h15m0 0-3.5-3.5M19 8l-3.5 3.5" />
    <path d="M20 16H5m0 0 3.5-3.5M5 16l3.5 3.5" />
  </Base>
);

const Outros = (p: Props) => (
  <Base {...p}>
    <circle cx="6" cy="12" r="1" />
    <circle cx="12" cy="12" r="1" />
    <circle cx="18" cy="12" r="1" />
  </Base>
);

const ICONES: Record<TipoComIcone, (p: Props) => React.JSX.Element> = {
  Dinheiro,
  Pix,
  CartaoDeDebito,
  CartaoDeCredito,
  Boleto,
  Transferencia,
  Outros,
};

/** O ícone do tipo de meio de pagamento (dinheiro, PIX, cartão...). Tipo que o sistema não conhece ganha o cartão genérico. */
export function IconeDoMeio({ tipo, ...props }: { tipo: string } & Props) {
  const Icone = (ICONES as Record<string, (p: Props) => React.JSX.Element>)[tipo] ?? Cartao;
  return <Icone {...props} />;
}

/**
 * O tipo do meio a partir do nome, para telas cujo dado não traz o tipo (o pagamento de uma venda já registrada só guarda o nome do
 * meio). Nome que não lembra nenhum tipo fica sem tipo e ganha o cartão genérico.
 */
export function tipoDoMeioPeloNome(nome: string | null): string {
  const n = (nome ?? "").toLowerCase();
  if (n.includes("pix")) return "Pix";
  if (n.includes("dinheiro")) return "Dinheiro";
  if (n.includes("boleto")) return "Boleto";
  if (n.includes("transfer") || n.includes("ted") || n.includes("doc")) return "Transferencia";
  if (n.includes("déb") || n.includes("deb")) return "CartaoDeDebito";
  if (n.includes("créd") || n.includes("cred") || n.includes("cartão") || n.includes("cartao")) return "CartaoDeCredito";
  return "";
}
