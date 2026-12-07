import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { FolhaDoCatalogo } from "./Desenho";
import type { Cartao } from "./modelo";
import type { Folha } from "./paginar";

/** Na tela não aparece; na impressão é a única coisa que aparece, uma folha por página A4. */
const ESTILO = `
@media screen { .impressao-do-catalogo { display: none; } }
@media print {
  @page { size: A4; margin: 0; }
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

/** Monta o catálogo inteiro fora da vista e avisa `aoFicarPronto` quando dá para imprimir. */
export function Impressao({ folhas, cartao, aoFicarPronto }: { folhas: Folha[]; cartao: Cartao; aoFicarPronto: () => void }) {
  const raiz = useRef<HTMLDivElement>(null);
  const avisado = useRef(false);

  useEffect(() => {
    if (!raiz.current || avisado.current) return;
    void imagensProntas(raiz.current).then(() => {
      if (avisado.current) return;
      avisado.current = true;
      aoFicarPronto();
    });
  }, [aoFicarPronto]);

  return createPortal(
    <div ref={raiz} className="impressao-do-catalogo">
      <style>{ESTILO}</style>
      {folhas.map((folha, i) => (
        <FolhaDoCatalogo key={i} folha={folha} cartao={cartao} />
      ))}
    </div>,
    document.body,
  );
}
