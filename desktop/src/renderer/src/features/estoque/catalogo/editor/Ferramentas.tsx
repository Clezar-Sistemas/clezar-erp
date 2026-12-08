import type { MouseEvent } from "react";
import { cn } from "@/shared/lib/utils";
import { ATALHO_DA_FERRAMENTA } from "./atalhos";
import { CARTAO, type Novidade } from "./documento";
import { Icone, type NomeDoIcone } from "./icones";
import type { Editor, Ferramenta } from "./useEditor";

type Item =
  | { ferramenta: Ferramenta; icone: NomeDoIcone; curto: string; rotulo: string; insere?: Novidade }
  | { insere: Novidade | "imagem"; icone: NomeDoIcone; curto: string; rotulo: string; onde?: "cartao" | "pagina" };

/** As ferramentas, em grupos. "Do catálogo" são as que o sistema preenche com dados. */
const GRUPOS: { titulo: string; itens: Item[] }[] = [
  {
    titulo: "Inserir",
    itens: [
      { ferramenta: "selecionar", icone: "selecionar", curto: "Mover", rotulo: "Selecionar" },
      { ferramenta: "mao", icone: "mao", curto: "Mão", rotulo: "Arrastar a folha" },
      { ferramenta: "texto", icone: "texto", curto: "Texto", rotulo: "Texto", insere: "texto" },
      { insere: "imagem", icone: "imagem", curto: "Imagem", rotulo: "Imagem do computador" },
      { ferramenta: "retangulo", icone: "retangulo", curto: "Retâng.", rotulo: "Retângulo", insere: "retangulo" },
      { ferramenta: "circulo", icone: "circulo", curto: "Círculo", rotulo: "Círculo", insere: "circulo" },
      { ferramenta: "linha", icone: "linha", curto: "Linha", rotulo: "Linha", insere: "linha" },
      { ferramenta: "seta", icone: "seta", curto: "Seta", rotulo: "Seta", insere: "seta" },
      { ferramenta: "poligono", icone: "poligono", curto: "Polígono", rotulo: "Polígono", insere: "poligono" },
      { ferramenta: "estrela", icone: "estrela", curto: "Estrela", rotulo: "Estrela", insere: "estrela" },
    ],
  },
  {
    titulo: "Desenhar",
    itens: [
      { ferramenta: "lapis", icone: "lapis", curto: "Lápis", rotulo: "Desenho à mão livre" },
      { ferramenta: "caneta", icone: "caneta", curto: "Caneta", rotulo: "Caneta" },
    ],
  },
  {
    titulo: "Do catálogo",
    itens: [
      { insere: "logo", icone: "logo", curto: "Logo", rotulo: "Logo da empresa" },
      { insere: "botao", icone: "whatsapp", curto: "WhatsApp", rotulo: "Botão do WhatsApp" },
      { insere: "indice", icone: "indice", curto: "Índice", rotulo: "Índice", onde: "pagina" },
      { insere: "tamanhos", icone: "tamanhos", curto: "Tamanhos", rotulo: "Tamanhos", onde: "pagina" },
      { insere: "foto", icone: "foto", curto: "Foto", rotulo: "Foto do produto", onde: "cartao" },
      { insere: "selos", icone: "selos", curto: "Selos", rotulo: "Selos", onde: "cartao" },
    ],
  },
];

export function Ferramentas({ editor, aoPedirImagem }: { editor: Editor; aoPedirImagem: () => void }) {
  const cartao = editor.superficie === CARTAO;

  function usar(item: Item, e: MouseEvent) {
    if (!("ferramenta" in item)) {
      editor.setFerramenta("selecionar");
      if (item.insere === "imagem") aoPedirImagem();
      else editor.adicionar(item.insere);
      return;
    }
    // Pelo teclado não há como arrastar na folha: o elemento nasce no meio.
    if (e.detail === 0 && item.insere) editor.adicionar(item.insere);
    else editor.setFerramenta(item.ferramenta);
  }

  return (
    <div role="toolbar" aria-label="Ferramentas" aria-orientation="vertical" className="flex w-[7.75rem] shrink-0 flex-col gap-2 overflow-y-auto rounded-3xl border border-borda bg-cartao p-1.5">
      {GRUPOS.map((g) => (
        <div key={g.titulo} role="group" aria-label={g.titulo} className="grid grid-cols-2 gap-0.5">
          <span className="col-span-2 px-1 pt-0.5 text-[0.625rem] font-semibold uppercase tracking-wider text-suave">{g.titulo}</span>
          {g.itens
            .filter((i) => !("onde" in i) || !i.onde || (i.onde === "cartao") === cartao)
            .map((item) => {
              const ferramenta = "ferramenta" in item ? item.ferramenta : null;
              const ativa = ferramenta === editor.ferramenta;
              return (
                <button
                  key={item.rotulo}
                  type="button"
                  aria-label={item.rotulo}
                  aria-pressed={ferramenta ? ativa : undefined}
                  title={ferramenta ? `${item.rotulo} (${ATALHO_DA_FERRAMENTA[ferramenta]})` : item.rotulo}
                  onClick={(e) => usar(item, e)}
                  className={cn("flex h-12 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl transition-colors focus-visible:outline-2 focus-visible:outline-foco", ativa ? "bg-texto text-fundo" : "text-suave hover:bg-realce hover:text-texto")}
                >
                  <Icone nome={item.icone} />
                  <span className="text-[0.625rem] leading-none">{item.curto}</span>
                </button>
              );
            })}
        </div>
      ))}
    </div>
  );
}
