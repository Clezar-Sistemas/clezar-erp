import type { ReactNode, SVGProps } from "react";

type Props = SVGProps<SVGSVGElement>;

function Icone({ children, ...props }: Props & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export const IconeInicio = (p: Props) => (
  <Icone {...p}>
    <path d="M4 10.6 12 3.5l8 7.1V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <path d="M9.5 21v-5a2.5 2.5 0 0 1 5 0v5" />
  </Icone>
);
export const IconeCadastros = (p: Props) => (
  <Icone {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
    <path d="M18 14.3c2 .7 3.5 2.5 3.5 5.7" />
  </Icone>
);
export const IconeEstoque = (p: Props) => (
  <Icone {...p}>
    <path d="M12 1.88L17 4.75V10.5L12 13.38L7 10.5V4.75z" />
    <path d="M7 4.75L12 7.62L17 4.75M12 7.62V13.38" />
    <path d="M7 10.5L12 13.38V19.12L7 22L2 19.12V13.38z" />
    <path d="M2 13.38L7 16.25L12 13.38M7 16.25V22" />
    <path d="M17 10.5L22 13.38V19.12L17 22L12 19.12V13.38z" />
    <path d="M12 13.38L17 16.25L22 13.38M17 16.25V22" />
  </Icone>
);
export const IconeVendas = (p: Props) => (
  <Icone {...p}>
    <path d="M3.5 5.5A2 2 0 0 1 5.5 3.5h5.3a2 2 0 0 1 1.4.6l8.1 8.1a2 2 0 0 1 0 2.8l-5.3 5.3a2 2 0 0 1-2.8 0L3.9 12.2a2 2 0 0 1-.6-1.4z" />
    <circle cx="8" cy="8" r="1.6" />
  </Icone>
);
export const IconeFinanceiro = (p: Props) => (
  <Icone {...p}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M15 8.8c-.6-.9-1.7-1.4-3-1.4-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.5 0 1.3-1.3 2.3-3 2.3-1.4 0-2.5-.6-3.2-1.6" />
    <path d="M12 5.5v13" />
  </Icone>
);
export const IconeFichas = (p: Props) => (
  <Icone {...p}>
    <rect x="5" y="3.5" width="14" height="17.5" rx="3" />
    <path d="M9 3.5V2.5h6v1" />
    <path d="M9 10h6M9 14h6M9 18h3" />
  </Icone>
);
export const IconeEncomendas = (p: Props) => (
  <Icone {...p}>
    <path d="M20 11V7.5a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3V17a3 3 0 0 0 3 3h4" />
    <path d="M4 9.5h16M8 2.5v4M16 2.5v4" />
    <circle cx="16.5" cy="16.5" r="4.5" />
    <path d="M16.5 14.2v2.4l1.6 1" />
  </Icone>
);
export const IconeCompras = (p: Props) => (
  <Icone {...p}>
    <circle cx="9.5" cy="20" r="1.6" />
    <circle cx="17.5" cy="20" r="1.6" />
    <path d="M2.5 3.5h2.3a1.2 1.2 0 0 1 1.2.9L8 15.3a1.5 1.5 0 0 0 1.5 1.2h7.6a1.5 1.5 0 0 0 1.5-1.1l1.6-6.3a1 1 0 0 0-1-1.2H6.4" />
  </Icone>
);
export const IconeFiscal = (p: Props) => (
  <Icone {...p}>
    <path d="M8.5 12.5v-6a3.5 3.5 0 0 1 7 0v6" />
    <path d="M5 12.5h14a2 2 0 0 1 2 2V17H3v-2.5a2 2 0 0 1 2-2z" />
    <path d="M3.5 21h17" />
  </Icone>
);
export const IconePadroes = (p: Props) => (
  <Icone {...p}>
    <rect x="3" y="3" width="7.5" height="7.5" rx="2.5" />
    <rect x="13.5" y="3" width="7.5" height="7.5" rx="2.5" />
    <rect x="3" y="13.5" width="7.5" height="7.5" rx="2.5" />
    <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2.5" />
  </Icone>
);
export const IconeMenu = (p: Props) => (
  <Icone {...p}>
    <rect x="3" y="4" width="18" height="16" rx="3.5" />
    <path d="M9.5 4v16" />
  </Icone>
);
export const IconeSol = (p: Props) => (
  <Icone {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </Icone>
);
export const IconeLua = (p: Props) => (
  <Icone {...p}>
    <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
  </Icone>
);
export const IconeSeta = (p: Props) => (
  <Icone {...p} width="16" height="16">
    <path d="m6 9 6 6 6-6" />
  </Icone>
);
export const IconeOlho = (p: Props) => (
  <Icone {...p}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </Icone>
);
export const IconeOlhoRiscado = (p: Props) => (
  <Icone {...p}>
    <path d="M9.9 5.2A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3 3.8M6.1 6.6A17 17 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 4.2-.9" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </Icone>
);
export const IconeFechar = (p: Props) => (
  <Icone {...p} width="14" height="14">
    <path d="M6 6l12 12M18 6 6 18" />
  </Icone>
);
export const IconeFiltro = (p: Props) => (
  <Icone {...p}>
    <path d="M3 4.5h18l-7 8.5v6l-4 2v-8z" />
  </Icone>
);
export const IconeColunas = (p: Props) => (
  <Icone {...p}>
    <rect x="3" y="4" width="18" height="16" rx="3.5" />
    <path d="M9 4v16M15 4v16" />
  </Icone>
);
export const IconeConfirmar = (p: Props) => (
  <Icone {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icone>
);
export const IconeMais = (p: Props) => (
  <Icone {...p} strokeWidth="2.5">
    <path d="M12 5v14M5 12h14" />
  </Icone>
);
export const IconeBusca = (p: Props) => (
  <Icone {...p} width="16" height="16">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Icone>
);
export const IconeSetaCima = (p: Props) => (
  <Icone {...p} width="16" height="16">
    <path d="m6 15 6-6 6 6" />
  </Icone>
);
export const IconeEsquerda = (p: Props) => (
  <Icone {...p} width="16" height="16">
    <path d="m15 6-6 6 6 6" />
  </Icone>
);
export const IconeDireita = (p: Props) => (
  <Icone {...p} width="16" height="16">
    <path d="m9 6 6 6-6 6" />
  </Icone>
);
export const IconeSalvar = (p: Props) => (
  <Icone {...p}>
    <path d="M5 4h11l3 3v13H5z" />
    <path d="M8 4v5h7V4M8 20v-6h8v6" />
  </Icone>
);
export const IconeTeclado = (p: Props) => (
  <Icone {...p}>
    <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
    <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
  </Icone>
);

export const IconeGrade = (p: Props) => (
  <Icone {...p}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </Icone>
);
export const IconeCategoria = (p: Props) => (
  <Icone {...p}>
    <rect x="3" y="3" width="7" height="5" rx="1" />
    <rect x="14" y="10" width="7" height="5" rx="1" />
    <rect x="14" y="17" width="7" height="4" rx="1" />
    <path d="M6.5 8v10a1 1 0 0 0 1 1H14M6.5 12.5H14" />
  </Icone>
);
export const IconeMarca = (p: Props) => (
  <Icone {...p}>
    <path d="M3 12.5V4a1 1 0 0 1 1-1h8.5a1 1 0 0 1 .7.3l7.5 7.5a1 1 0 0 1 0 1.4l-8.5 8.5a1 1 0 0 1-1.4 0L3.3 13.2a1 1 0 0 1-.3-.7z" />
    <circle cx="8" cy="8" r="1.5" />
  </Icone>
);
export const IconeColecao = (p: Props) => (
  <Icone {...p}>
    <path d="M12 3 3 8l9 5 9-5-9-5z" />
    <path d="m3 12.5 9 5 9-5" />
    <path d="m3 17 9 5 9-5" />
  </Icone>
);
export const IconeComposicao = (p: Props) => (
  <Icone {...p}>
    <path d="M3 6c3-2.5 6 2.5 9 0s6 2.5 9 0" />
    <path d="M3 12c3-2.5 6 2.5 9 0s6 2.5 9 0" />
    <path d="M3 18c3-2.5 6 2.5 9 0s6 2.5 9 0" />
  </Icone>
);
export const IconeSelo = (p: Props) => (
  <Icone {...p}>
    <circle cx="12" cy="9" r="6" />
    <path d="m8.5 14-1.5 7 5-2.5 5 2.5-1.5-7" />
  </Icone>
);
export const IconeProduto = (p: Props) => (
  <Icone {...p}>
    <path d="M8 3 3 6v4l3 1v10h12V11l3-1V6l-5-3-2.5 2a2.5 2.5 0 0 1-5 0L8 3z" />
  </Icone>
);
export const IconeFoto = (p: Props) => (
  <Icone {...p}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="1.8" />
    <path d="m21 16-5-5-8 9" />
  </Icone>
);
/** Estrela de "foto principal": vazada, ou cheia quando é a escolhida. */
export const IconeEstrela = ({ cheia, ...p }: Props & { cheia?: boolean }) => (
  <Icone {...p} fill={cheia ? "currentColor" : "none"}>
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3z" />
  </Icone>
);
/** Imagem com um "+": o espaço de uma foto que ainda não foi adicionada. */
export const IconeImagemMais = (p: Props) => (
  <Icone {...p}>
    <path d="M13 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m4 17 5-5 4 4 3-3 4 4" />
    <path d="M18 3v6M15 6h6" />
  </Icone>
);
export const IconeInfo = (p: Props) => (
  <Icone {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 7.9v.1" />
  </Icone>
);
export const IconeCaixa = IconeEstoque;
export const IconeDocumento = IconeFiscal;
export const IconeLapis = (p: Props) => (
  <Icone {...p}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
    <path d="m13.5 6.5 4 4" />
  </Icone>
);
export const IconeImportar = (p: Props) => (
  <Icone {...p}>
    <path d="M12 15V3M7 8l5-5 5 5" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </Icone>
);
export const IconeExportar = (p: Props) => (
  <Icone {...p}>
    <path d="M12 3v12M7 10l5 5 5-5" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </Icone>
);
export const IconeImprimir = (p: Props) => (
  <Icone {...p}>
    <path d="M7 9V3h10v6" />
    <rect x="3" y="9" width="18" height="8" rx="3" />
    <path d="M7 14h10v7H7z" />
  </Icone>
);
export const IconePino = (p: Props) => (
  <Icone {...p}>
    <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </Icone>
);
export const IconeNota = (p: Props) => (
  <Icone {...p}>
    <path d="M5 4h14v12l-5 5H5z" />
    <path d="M14 21v-5h5M8 9h8M8 13h4" />
  </Icone>
);
export const IconeTresPontos = (p: Props) => (
  <Icone {...p} fill="currentColor" stroke="none">
    <circle cx="12" cy="5" r="1.75" />
    <circle cx="12" cy="12" r="1.75" />
    <circle cx="12" cy="19" r="1.75" />
  </Icone>
);
/** Seta em L: o item é filho do que está acima (subcategoria, subnível). */
export const IconeSubnivel = (p: Props) => (
  <Icone {...p}>
    <path d="m15 10 5 5-5 5" />
    <path d="M4 4v7a4 4 0 0 0 4 4h12" />
  </Icone>
);
/** Quadrado com uma seta para fora: abrir o registro. */
export const IconeAbrir = (p: Props) => (
  <Icone {...p}>
    <path d="M14 4h6v6" />
    <path d="m20 4-9 9" />
    <path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
  </Icone>
);
export const IconeInativar = (p: Props) => (
  <Icone {...p}>
    <path d="M12 3v8" />
    <path d="M7 5.8a8 8 0 1 0 10 0" />
  </Icone>
);
export const IconeReativar = IconeInativar;
export const IconeCopiar = (p: Props) => (
  <Icone {...p}>
    <rect x="9" y="9" width="11" height="11" rx="3" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
  </Icone>
);
export const IconeArrastar = (p: Props) => (
  <Icone {...p} width="16" height="16" fill="currentColor" stroke="none">
    <circle cx="9" cy="6" r="1.5" />
    <circle cx="15" cy="6" r="1.5" />
    <circle cx="9" cy="12" r="1.5" />
    <circle cx="15" cy="12" r="1.5" />
    <circle cx="9" cy="18" r="1.5" />
    <circle cx="15" cy="18" r="1.5" />
  </Icone>
);
export const IconeRestaurar = (p: Props) => (
  <Icone {...p}>
    <path d="M4 12a8 8 0 1 0 2.6-5.9" />
    <path d="M4 4v4.5h4.5" />
  </Icone>
);
export const IconeLixeira = (p: Props) => (
  <Icone {...p}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </Icone>
);
export const IconeAgrupar = (p: Props) => (
  <Icone {...p}>
    <path d="M4 5h16M4 9h8" />
    <path d="M4 14h16M4 18h8" />
  </Icone>
);

export const IconeSoma = (p: Props) => (
  <Icone {...p}>
    <path d="M18 7V5H6l6.5 7L6 19h12v-2" />
  </Icone>
);

export const IconeAtualizar = (p: Props) => (
  <Icone {...p}>
    <path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4" />
    <path d="M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" />
  </Icone>
);

export const IconeEnviar = (p: Props) => (
  <Icone {...p}>
    <path d="m21 3-9.5 9.5" />
    <path d="M21 3 14.5 21l-3-8.5L3 9.5 21 3Z" />
  </Icone>
);

// Ícones das telas do Financeiro, no mesmo traço dos outros.
export const IconeBanco = (p: Props) => (
  <Icone {...p}>
    <path d="M3 10 12 4l9 6" />
    <path d="M5.5 10v7.5M9.8 10v7.5M14.2 10v7.5M18.5 10v7.5" />
    <path d="M3 20.5h18" />
  </Icone>
);
export const IconeCartao = (p: Props) => (
  <Icone {...p}>
    <rect x="2.5" y="5" width="19" height="14" rx="3" />
    <path d="M2.5 10h19M6.5 15h4" />
  </Icone>
);
export const IconeReceber = (p: Props) => (
  <Icone {...p}>
    <path d="M12 4v11m0 0-4-4m4 4 4-4" />
    <path d="M5 19.5h14" />
  </Icone>
);
export const IconePagar = (p: Props) => (
  <Icone {...p}>
    <path d="M12 15V4m0 0L8 8m4-4 4 4" />
    <path d="M5 19.5h14" />
  </Icone>
);
export const IconeCarteira = (p: Props) => (
  <Icone {...p}>
    <path d="M17.5 8V6.5A1.5 1.5 0 0 0 16 5H6a2.5 2.5 0 0 0-2.5 2.5" />
    <rect x="3" y="7.5" width="18" height="12" rx="3" />
    <path d="M21 12h-3.5a2 2 0 0 0 0 4H21" />
  </Icone>
);
export const IconeExtrato = (p: Props) => (
  <Icone {...p}>
    <path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z" />
    <path d="M9.5 8.5h5M9.5 12.5h5" />
  </Icone>
);
export const IconeConciliacao = (p: Props) => (
  <Icone {...p}>
    <circle cx="8.8" cy="12" r="5.3" />
    <circle cx="15.2" cy="12" r="5.3" />
  </Icone>
);
export const IconeFluxo = (p: Props) => (
  <Icone {...p}>
    <path d="M4 4.5v15h16" />
    <path d="m7.5 15 3.5-4 3 3 5-6" />
  </Icone>
);
export const IconeAgenda = (p: Props) => (
  <Icone {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4M7.5 14.5h4" />
  </Icone>
);
export const IconeEngrenagem = (p: Props) => (
  <Icone {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Icone>
);
export const IconeWhatsapp = (p: Props) => (
  <Icone {...p}>
    <path d="M3 21l1.6-4.7A9 9 0 1 1 7.8 19.4z" />
    <path
      fill="currentColor"
      stroke="none"
      d="M9.1 7.3c.3 0 .6 0 .8.5l.8 1.9c.1.2 0 .5-.1.7l-.6.7c.8 1.5 2 2.6 3.6 3.4l.7-.8c.2-.2.4-.3.7-.2l1.8.9c.3.1.4.3.4.5 0 1.200-1.100 2.100-2.400 2.100-3.400 0-7.600-4.100-7.600-7.300 0-1.300 1-2.4 1.900-2.4z"
    />
  </Icone>
);
export const IconeSair = (p: Props) => (
  <Icone {...p}>
    <path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" />
    <path d="m16 17 5-5-5-5" />
    <path d="M21 12H9" />
  </Icone>
);

export const IconeUsuario = (p: Props) => (
  <Icone {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5c.9-3.6 3.8-5.5 7.5-5.5s6.6 1.9 7.5 5.5" />
  </Icone>
);
export const IconeCalendario = (p: Props) => (
  <Icone {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Icone>
);

/** O painel que abre e fecha na lateral direita: a janela com a coluna da direita marcada. */
export const IconePainelLateral = (p: Props) => (
  <Icone {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <path d="M15 4.5v15" />
  </Icone>
);

export const IconeChave = (p: Props) => (
  <Icone {...p}>
    <circle cx="7.5" cy="15.5" r="4.5" />
    <path d="m10.7 12.3 9.8-9.8M16 7l3 3" />
  </Icone>
);
