import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Dialogo } from "@/shared/ui/Dialogo";
import { IconeExportar } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";
import type { OpcoesDaImportacao } from "./api";
import { MAXIMO_DE_LINHAS, nomeDoTipo } from "./valores";

interface Props {
  aberto: boolean;
  lendo: boolean;
  opcoes: OpcoesDaImportacao | null;
  aoFechar: () => void;
  aoBaixarModelo: () => void;
  aoEscolher: (arquivo: File | undefined) => void;
}

/** Preencher a grade com uma planilha: o arquivo, o modelo e a explicação de cada campo. */
export function PainelDaPlanilha({ aberto, lendo, opcoes, aoFechar, aoBaixarModelo, aoEscolher }: Props) {
  const [sobre, setSobre] = useState(false);
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo="Importar planilha" largura="max-w-3xl">
      <div className="flex flex-col gap-4 pt-4">
        <p className="text-sm text-suave">As linhas da planilha entram na grade, um produto por linha (até {MAXIMO_DE_LINHAS}). Nada é gravado antes de você criar os produtos.</p>

        <label
          className={cn("flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-borda-forte px-4 py-8 text-center text-sm transition-colors hover:bg-realce focus-within:border-foco", sobre && "bg-realce")}
          onDragOver={(e) => {
            e.preventDefault();
            setSobre(true);
          }}
          onDragLeave={() => setSobre(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSobre(false);
            aoEscolher(e.dataTransfer.files[0]);
          }}
        >
          <span className="font-medium">{lendo ? "Lendo..." : "Arraste a planilha para cá ou clique para escolher"}</span>
          <span className="text-suave">Excel (.xlsx) ou CSV, até 5 MB</span>
          <input
            type="file"
            className="sr-only"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label="Planilha de produtos"
            disabled={lendo}
            onChange={(e) => {
              aoEscolher(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium">Campos da planilha</p>
          <Button type="button" variante="contorno" tamanho="pequeno" className="gap-2 [&_svg]:size-4" motivoDesabilitado={!opcoes ? "Carregando os campos..." : undefined} onClick={aoBaixarModelo}>
            <IconeExportar />
            Baixar o modelo em Excel
          </Button>
        </div>

        <div className="max-h-[40vh] overflow-auto rounded-xl border border-borda">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-cartao text-left text-xs text-suave">
              <tr>
                <th scope="col" className="px-3 py-2 font-normal">Coluna</th>
                <th scope="col" className="px-3 py-2 font-normal">Tipo</th>
                <th scope="col" className="px-3 py-2 font-normal">Regra</th>
              </tr>
            </thead>
            <tbody>
              {opcoes?.colunas.map((c) => {
                const nome = c.porTamanho ? `${c.nome}_<tamanho>` : c.nome;
                return (
                  <tr key={nome} className="border-t border-borda align-top">
                    <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium">
                      {nome}
                      {c.obrigatoria && (
                        <>
                          <span aria-hidden="true" className="text-perigo"> *</span>
                          <span className="sr-only"> (obrigatória)</span>
                        </>
                      )}
                    </th>
                    <td className="whitespace-nowrap px-3 py-2">{nomeDoTipo(c.tipo)}</td>
                    <td className="px-3 py-2 text-suave">{c.regra}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Dialogo>
  );
}
