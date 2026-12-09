import { useCallback } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { useNotificarSeHouver } from "@/shared/ui/Toasts";

/** Um papel do sistema (romaneio, pedido, recibo): quem monta só diz o que vai nele. */
export interface DocumentoImpresso {
  titulo: string;
  campos: [string, string][];
  colunas: { titulo: string; numero?: boolean }[];
  linhas: string[][];
  totais: [string, string][];
  observacao?: string | null;
  /** Nome sob a linha de assinatura; sem ele, não há onde assinar. */
  assinatura?: string;
  rodape?: string;
}

/** Na tela não aparece; na impressão é a única coisa que aparece, em A4 e sempre em preto no branco. */
const ESTILO = `
@media screen { .impressao-de-documento { display: none; } }
@media print {
  @page { size: A4; margin: 14mm; }
  html, body { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; background: white !important; }
  body > *:not(.impressao-de-documento) { display: none !important; }
  .impressao-de-documento { color: black; font-size: 10.5pt; line-height: 1.4; }
  .impressao-de-documento h1 { font-size: 15pt; margin: 0 0 3mm; }
  .impressao-de-documento p { margin: 0 0 1mm; }
  .impressao-de-documento table { width: 100%; border-collapse: collapse; margin-top: 5mm; }
  .impressao-de-documento th, .impressao-de-documento td { border-bottom: 1px solid silver; padding: 1.2mm 2mm; text-align: left; }
  .impressao-de-documento .numero { text-align: right; white-space: nowrap; }
  .impressao-de-documento tr { break-inside: avoid; }
  .impressao-de-documento .totais { margin-top: 4mm; text-align: right; }
  .impressao-de-documento .assinatura { margin: 20mm auto 0; width: 90mm; border-top: 1px solid black; padding-top: 1mm; text-align: center; break-inside: avoid; }
  .impressao-de-documento .rodape { margin-top: 6mm; font-size: 9pt; color: dimgray; }
}
`;

export function FolhaDoDocumento({ documento, empresa }: { documento: DocumentoImpresso; empresa: string }) {
  const classe = (i: number) => (documento.colunas[i]?.numero ? "numero" : undefined);
  return (
    <>
      <style>{ESTILO}</style>
      <p>{empresa}</p>
      <h1>{documento.titulo}</h1>
      {documento.campos.map(([rotulo, valor]) => (
        <p key={rotulo}>
          <strong>{rotulo}:</strong> {valor}
        </p>
      ))}
      <table>
        <thead>
          <tr>
            {documento.colunas.map((c, i) => (
              <th key={c.titulo} className={classe(i)}>
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {documento.linhas.map((linha, n) => (
            <tr key={n}>
              {linha.map((valor, i) => (
                <td key={i} className={classe(i)}>
                  {valor}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="totais">
        {documento.totais.map(([rotulo, valor]) => (
          <p key={rotulo}>
            {rotulo}: <strong>{valor}</strong>
          </p>
        ))}
      </div>
      {documento.observacao && <p>Observação: {documento.observacao}</p>}
      {documento.assinatura && <div className="assinatura">{documento.assinatura}</div>}
      {documento.rodape && <p className="rodape">{documento.rodape}</p>}
    </>
  );
}

/** Salva o documento em PDF (o visualizador do computador imprime) e diz o que aconteceu em um toast. */
export function useImprimirDocumento() {
  const notificar = useNotificarSeHouver();
  return useCallback(
    async (documento: DocumentoImpresso) => {
      const sessao = await window.clezar.sessao.estado();
      const empresa = sessao.empresas.find((e) => e.id === sessao.empresaAtivaId)?.nome ?? "";
      const caixa = document.createElement("div");
      caixa.className = "impressao-de-documento";
      document.body.appendChild(caixa);
      const raiz = createRoot(caixa);
      try {
        flushSync(() => raiz.render(<FolhaDoDocumento documento={documento} empresa={empresa} />));
        const resultado = await window.clezar.impressao.salvarPdf(documento.titulo);
        if (resultado.ok) notificar({ tipo: "sucesso", texto: "PDF salvo." });
        else if (!resultado.cancelado) notificar({ tipo: "erro", texto: resultado.erro ?? "Não foi possível salvar o PDF." });
      } finally {
        raiz.unmount();
        caixa.remove();
      }
    },
    [notificar],
  );
}
