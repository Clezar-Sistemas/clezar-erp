import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import type { OpcoesDaImportacao } from "./api";

/** Referência e nome são de cada produto: não faz sentido o mesmo em várias linhas. */
const SO_DE_UMA_LINHA = ["referencia", "nome"];

function sugestoesDa(coluna: string, opcoes: OpcoesDaImportacao | null): readonly string[] {
  if (opcoes?.colunas.find((c) => c.nome === coluna)?.tipo === "sim_nao") return ["sim", "não"];
  return opcoes?.cadastros[coluna] ?? [];
}

interface Props {
  selecionadas: number;
  opcoes: OpcoesDaImportacao | null;
  aoAplicar: (coluna: string, valor: string) => void;
  aoDuplicar: () => void;
  aoExcluir: () => void;
}

/** O mesmo valor em todas as linhas marcadas, ou tirá-las da importação. */
export function EdicaoEmMassa({ selecionadas, opcoes, aoAplicar, aoDuplicar, aoExcluir }: Props) {
  const [coluna, setColuna] = useState("marca");
  const [valor, setValor] = useState("");
  const sugestoes = sugestoesDa(coluna, opcoes);

  return (
    <div role="group" aria-label="Linhas marcadas" className="flex flex-wrap items-center gap-2 rounded-xl border border-borda bg-cartao px-3 py-2 text-sm">
      <span className="font-medium">
        {selecionadas} {selecionadas === 1 ? "linha marcada" : "linhas marcadas"}
      </span>
      <Combobox
        compacto
        className="w-40"
        aria-label="Campo a alterar"
        valor={coluna}
        opcoes={(opcoes?.colunas ?? []).filter((c) => !c.porTamanho && !SO_DE_UMA_LINHA.includes(c.nome)).map((c) => ({ valor: c.nome, rotulo: c.rotulo }))}
        aoMudar={(novo) => {
          setColuna(novo);
          setValor("");
        }}
      />
      {sugestoes.length > 0 ? (
        <Combobox key={coluna} compacto digitavel className="w-52" aria-label="Novo valor" valor={valor} opcoes={sugestoes.map((s) => ({ valor: s, rotulo: s }))} aoMudar={setValor} />
      ) : (
        <Input aria-label="Novo valor" className="h-8 w-40 text-xs" value={valor} onChange={(e) => setValor(e.target.value)} />
      )}
      <Button type="button" variante="contorno" tamanho="pequeno" onClick={() => aoAplicar(coluna, valor)}>
        Aplicar
      </Button>
      <Button type="button" variante="fantasma" tamanho="pequeno" onClick={aoDuplicar}>
        Duplicar
      </Button>
      <Button type="button" variante="fantasma" tamanho="pequeno" className="ml-auto text-perigo" onClick={aoExcluir}>
        Excluir
      </Button>
    </div>
  );
}
