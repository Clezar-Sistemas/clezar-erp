import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { FolhaDoCatalogo } from "./Desenho";
import { familiaDaFonte, FontesDoModelo } from "./fontes";
import type { Cartao, FontePropria, Papel } from "./modelo";
import type { Folha } from "./paginar";

/** Na tela não aparece; na impressão é a única coisa que aparece, uma folha por página, no tamanho do modelo. */
const estilo = ({ largura, altura }: Papel) => `
@media screen { .impressao-do-catalogo { display: none; } }
@media print {
  @page { size: ${largura}mm ${altura}mm; margin: 0; }
  html, body { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; background: #fff !important; }
  body > *:not(.impressao-do-catalogo) { display: none !important; }
  .impressao-do-catalogo .folha-do-catalogo { break-after: page; }
}
`;

/** Espera as imagens baixarem (a que falhar não segura o PDF). */
async function imagensProntas(raiz: HTMLElement) {
  await Promise.all(
    [...raiz.querySelectorAll("img")].map((img) =>
      img.complete ? Promise.resolve() : new Promise<void>((pronta) => { img.addEventListener("load", () => pronta()); img.addEventListener("error", () => pronta()); }),
    ),
  );
}

/** A fonte da empresa só carrega quando alguém a usa, e a folha de impressão está escondida: pede antes de imprimir. */
async function fontesProntas(fontes: FontePropria[]) {
  if (!document.fonts) return;
  await Promise.all(fontes.map((f) => document.fonts.load(`12pt ${familiaDaFonte(f.id)}`).catch(() => undefined)));
}

/** Monta o catálogo inteiro fora da vista e avisa `aoFicarPronto` quando dá para imprimir. */
export function Impressao({ folhas, cartao, fontes = [], aoFicarPronto }: { folhas: Folha[]; cartao: Cartao; fontes?: FontePropria[]; aoFicarPronto: () => void }) {
  const raiz = useRef<HTMLDivElement>(null);
  const avisado = useRef(false);

  useEffect(() => {
    if (!raiz.current || avisado.current) return;
    void Promise.all([imagensProntas(raiz.current), fontesProntas(fontes)]).then(() => {
      if (avisado.current) return;
      avisado.current = true;
      aoFicarPronto();
    });
  }, [aoFicarPronto, fontes]);

  return createPortal(
    <div ref={raiz} className="impressao-do-catalogo">
      {folhas[0] && <style>{estilo(folhas[0].contexto.papel)}</style>}
      <FontesDoModelo fontes={fontes} />
      {folhas.map((folha, i) => (
        <FolhaDoCatalogo key={i} folha={folha} cartao={cartao} />
      ))}
    </div>,
    document.body,
  );
}
