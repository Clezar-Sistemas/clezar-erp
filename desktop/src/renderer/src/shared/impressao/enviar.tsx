import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { FolhaDoDocumento, type DocumentoImpresso } from "./documento";
import { estiloDeImpressao, type ConfigDoEspelho } from "./espelho";

/** Monta a cópia que vai ao papel (com as vias), roda a ação (imprimir ou salvar o PDF) e desmonta. */
export async function comAFolhaMontada<T>(documento: DocumentoImpresso, empresa: string, config: ConfigDoEspelho, acao: () => Promise<T>): Promise<T> {
  const caixa = document.createElement("div");
  caixa.className = "impressao-de-documento";
  document.body.appendChild(caixa);
  const raiz = createRoot(caixa);
  try {
    flushSync(() =>
      raiz.render(
        <>
          <style>{estiloDeImpressao(config)}</style>
          {Array.from({ length: config.vias }, (_, via) => (
            <FolhaDoDocumento key={via} documento={documento} empresa={empresa} config={config} />
          ))}
        </>,
      ),
    );
    return await acao();
  } finally {
    raiz.unmount();
    caixa.remove();
  }
}
