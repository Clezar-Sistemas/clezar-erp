import type { ReactNode } from "react";

/** Os ícones do editor, no mesmo traço dos ícones do aplicativo. */
const CAMINHOS = {
  voltar: <path d="M19 12H5M11 18l-6-6 6-6" />,
  selecionar: <path d="M5 3.5l14 7-6 1.8-2.2 5.9z" />,
  mao: <path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11m0-5.5v-1a1.5 1.5 0 0 1 3 0V11m0-5a1.5 1.5 0 0 1 3 0v7c0 4.5-2.5 8-6.5 8-2.5 0-4-1-5.5-3.5l-2-3.5a1.5 1.5 0 0 1 2.5-1.5L8 15" />,
  texto: <path d="M5 6.5V4.5h14v2M12 4.5v15M9 19.5h6" />,
  retangulo: <rect x="3.5" y="5.5" width="17" height="13" rx="2" />,
  circulo: <circle cx="12" cy="12" r="8.5" />,
  poligono: <path d="M12 3.5l7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7z" />,
  estrela: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" />,
  linha: <path d="M5 19L19 5" />,
  seta: <path d="M5 19L19 5M9 5h10v10" />,
  lapis: <path d="M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 3L8 18.500zM14 6.500l3 3" />,
  caneta: <path d="M12 3l6 8-3 8H9l-3-8zM12 3v8M12 14a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM8 21h8" />,
  imagem: <path d="M4 5.500h16v13H4zM4 16l5-5 4 4 3-3 4 4M15.500 9.500h.01" />,
  logo: <path d="M12 3l8 3v6c0 4.500-3.500 7.500-8 9-4.500-1.500-8-4.500-8-9V6zM8.500 12l2.500 2.500 4.500-5" />,
  whatsapp: <path d="M4 20l1.300-4A8 8 0 1 1 8 18.700zM9 8.500c0 4 2.500 6.500 6.500 6.500l1-1.500-2.500-1-1 1c-1.200-.500-2-1.300-2.500-2.500l1-1-1-2.500z" />,
  indice: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  tamanhos: <path d="M3 16.500L16.500 3 21 7.500 7.500 21zM7 12.500l2 2M10 9.500l2 2M13 6.500l2 2" />,
  foto: <path d="M4 8h3l2-2.500h6L17 8h3v11H4zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z" />,
  selos: <path d="M12 14a5.500 5.500 0 1 0 0-11 5.500 5.500 0 0 0 0 11zM8.500 13L7 21l5-2.500 5 2.500-1.500-8" />,
  desfazer: <path d="M8 5L3.500 9.500 8 14M3.500 9.500H14a6 6 0 0 1 0 12h-2" />,
  refazer: <path d="M16 5l4.500 4.500L16 14M20.500 9.500H10a6 6 0 0 0 0 12h2" />,
  menos: <path d="M5 12h14" />,
  mais: <path d="M12 5v14M5 12h14" />,
  ajustar: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  opcoes: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
  olho: <path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />,
  olhoFechado: <path d="M3 3l18 18M10 5.700c.600-.100 1.300-.200 2-.200 6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-2.700 3.500M6.500 7C4 8.800 2.500 12 2.500 12S6 18.500 12 18.500c1.600 0 3-.400 4.200-1.100" />,
  cadeado: <path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3" />,
  cadeadoAberto: <path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 6.800-1.200" />,
  lixeira: <path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5" />,
  duplicar: <path d="M9 9h11v11H9zM5 15H4V4h11v1" />,
  grupo: <path d="M3.500 7V3.500H7M17 3.500h3.500V7M20.500 17v3.500H17M7 20.500H3.500V17M7.500 7.500h6v6h-6zM13.500 10.500h3v6h-6v-3" />,
  abrir: <path d="M9 6l6 6-6 6" />,
  raio: <path d="M13 2.500L5 13.500h6l-1 8 8-11h-6z" />,
  repetir: <path d="M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4" />,
  negrito: <path d="M7 5h6a3.500 3.500 0 0 1 0 7H7zM7 12h7a3.500 3.500 0 0 1 0 7H7z" />,
  italico: <path d="M11 5h6M7 19h6M14 5l-4 14" />,
  sublinhado: <path d="M7 4v7a5 5 0 0 0 10 0V4M6 20.500h12" />,
  esquerda: <path d="M4 6h16M4 12h10M4 18h13" />,
  centro: <path d="M4 6h16M7 12h10M5.500 18h13" />,
  direita: <path d="M4 6h16M10 12h10M7 18h13" />,
  alinharEsquerda: <path d="M4 3v18M8 6h10v4H8zM8 14h6v4H8z" />,
  alinharCentro: <path d="M12 3v3M12 10v4M12 18v3M6 6h12v4H6zM8 14h8v4H8z" />,
  alinharDireita: <path d="M20 3v18M6 6h10v4H6zM10 14h6v4h-6z" />,
  alinharTopo: <path d="M3 4h18M6 8h4v10H6zM14 8h4v6h-4z" />,
  alinharMeio: <path d="M3 12h3M10 12h4M18 12h3M6 6h4v12H6zM14 8h4v8h-4z" />,
  alinharBase: <path d="M3 20h18M6 6h4v10H6zM14 10h4v6h-4z" />,
  distribuirH: <path d="M4 3v18M20 3v18M10 7h4v10h-4z" />,
  distribuirV: <path d="M3 4h18M3 20h18M7 10h10v4H7z" />,
  paraFrente: <path d="M12 19V6M7 11l5-5 5 5M5 3h14" />,
  paraTras: <path d="M12 5v13M7 13l5 5 5-5M5 21h14" />,
  painel: <path d="M4 4.500h16v15H4zM9.500 4.500v15" />,
  teclado: <path d="M3 6.500h18v11H3zM7 10h.01M11 10h.01M15 10h.01M8 14h8" />,
} satisfies Record<string, ReactNode>;

export type NomeDoIcone = keyof typeof CAMINHOS;

export function Icone({ nome, tamanho = 18 }: { nome: NomeDoIcone; tamanho?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {CAMINHOS[nome]}
    </svg>
  );
}

/** Botão só com ícone: o nome e o atalho aparecem ao passar o mouse. */
export function BotaoDeIcone({ nome, rotulo, atalho, ativo, desabilitado, aoClicar, tamanho = 18 }: { nome: NomeDoIcone; rotulo: string; atalho?: string; ativo?: boolean; desabilitado?: boolean; aoClicar: (e: React.MouseEvent) => void; tamanho?: number }) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      aria-pressed={ativo}
      aria-disabled={desabilitado || undefined}
      title={atalho ? `${rotulo} (${atalho})` : rotulo}
      onClick={(e) => !desabilitado && aoClicar(e)}
      className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-suave transition-colors hover:bg-realce hover:text-texto focus-visible:bg-realce focus-visible:text-texto focus-visible:outline-2 focus-visible:outline-foco aria-disabled:cursor-default aria-disabled:opacity-35 aria-disabled:hover:bg-transparent aria-pressed:bg-texto aria-pressed:text-fundo"
    >
      <Icone nome={nome} tamanho={tamanho} />
    </button>
  );
}

const MAC = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);

/** O atalho como se escreve no sistema da pessoa: tecla("mod", "Z") é ⌘Z no Mac e Ctrl+Z no Windows. */
export const tecla = (...partes: string[]) => partes.map((p) => (p === "mod" ? (MAC ? "⌘" : "Ctrl") : p === "shift" ? (MAC ? "⇧" : "Shift") : p)).join(MAC ? "" : "+");
