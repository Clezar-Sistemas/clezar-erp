import { useCallback } from "react";
import { abrirImpressao } from "./fila";
import { aplicarEspelho, CONFIG_PADRAO, type ConfigDoEspelho, type TipoDeDocumento } from "./espelho";

/** Um papel do sistema (romaneio, pedido, recibo, lista): quem monta só diz o que vai nele. */
export interface DocumentoImpresso {
  /** De que documento se trata: define os espelhos que servem a ele. */
  tipo: TipoDeDocumento;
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

export function FolhaDoDocumento({ documento: original, empresa, config = CONFIG_PADRAO }: { documento: DocumentoImpresso; empresa: string; config?: ConfigDoEspelho }) {
  const documento = aplicarEspelho(original, config);
  const classe = (i: number) => (documento.colunas[i]?.numero ? "numero" : undefined);
  return (
    <div className="folha-impressa">
      {config.mostrarEmpresa && <p>{empresa}</p>}
      {config.cabecalho.trim() && <p>{config.cabecalho.trim()}</p>}
      <h1>{documento.titulo}</h1>
      {documento.campos.map(([rotulo, valor]) => (
        <p key={rotulo}>
          <strong>{rotulo}:</strong> {valor}
        </p>
      ))}
      {documento.colunas.length > 0 && (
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
      )}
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
    </div>
  );
}

/** Abre o documento na pré-visualização, de onde se imprime ou exporta. */
export function useImprimirDocumento() {
  return useCallback((documento: DocumentoImpresso) => abrirImpressao(documento), []);
}
