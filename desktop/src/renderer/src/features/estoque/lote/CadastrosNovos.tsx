import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
import type { CadastroNovo, ColunaDaImportacao, OpcoesDaImportacao } from "./api";

interface Props {
  novos: CadastroNovo[];
  opcoes: OpcoesDaImportacao | null;
  criarCadastros: boolean;
  /** Troca o nome em todas as linhas que o citam. */
  aoSubstituir: (coluna: ColunaDaImportacao, de: string, para: string) => void;
}

/** O que a planilha cita e ainda não existe: a pessoa deixa criar ou troca por um cadastro existente antes de gravar. */
export function CadastrosNovos({ novos, opcoes, criarCadastros, aoSubstituir }: Props) {
  if (novos.length === 0) return null;
  return (
    <section aria-label="Cadastros novos" className="flex flex-col gap-2 text-sm">
      <h3 className="text-xs font-medium text-suave">{criarCadastros ? "Cadastros que serão criados" : "Cadastros que não existem"}</h3>
      <ul className="flex flex-col gap-3">
        {novos.map((n) => {
          const coluna = opcoes?.colunas.find((c) => c.nome === n.coluna);
          if (!coluna) return null;
          const existentes = opcoes?.cadastros[n.coluna] ?? [];
          return (
            <li key={`${n.coluna}-${n.nome}`} className="flex flex-col items-start gap-1.5">
              <span className="break-words">
                {coluna.rotulo} “{n.nome}” <span className="text-suave">· {Number(n.produtos)} {Number(n.produtos) === 1 ? "produto" : "produtos"}</span>
              </span>
              {n.parecido && (
                <Button type="button" variante="contorno" tamanho="pequeno" onClick={() => aoSubstituir(coluna, n.nome, n.parecido!)}>
                  Usar “{n.parecido}”
                </Button>
              )}
              <Combobox
                compacto
                digitavel
                somenteDaLista
                className="w-full"
                aria-label={`O que fazer com ${coluna.rotulo.toLowerCase()} ${n.nome}`}
                valor=""
                opcoes={[{ valor: "", rotulo: criarCadastros ? "Criar nova" : "Trocar por uma existente" }, ...existentes.map((e) => ({ valor: e, rotulo: e }))]}
                aoMudar={(para) => para && aoSubstituir(coluna, n.nome, para)}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
