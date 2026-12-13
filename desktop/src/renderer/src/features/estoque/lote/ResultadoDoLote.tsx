import { Button } from "@/shared/ui/button";
import { IconeAtualizar, IconeProduto } from "@/shared/ui/icones";
import type { ColunaDaImportacao, ResultadoDaImportacao } from "./api";
import { CorpoDoLote } from "./CorpoDoLote";

export interface FalhaDeFoto {
  produto: string;
  foto: string;
  motivo: string;
}

interface Props {
  resultado: ResultadoDaImportacao;
  fotosEnviadas: number;
  falhas: FalhaDeFoto[];
  colunas: ColunaDaImportacao[];
  aoVerProdutos?: () => void;
  aoRecomecar: () => void;
}

export function ResultadoDoLote({ resultado, fotosEnviadas, falhas, colunas, aoVerProdutos, aoRecomecar }: Props) {
  const itens = [
    ["Produtos", resultado.importados],
    ...(fotosEnviadas > 0 ? [["Fotos", fotosEnviadas] as const] : []),
    ...resultado.criados.map((c) => [`${colunas.find((x) => x.nome === c.coluna)?.rotulo ?? c.coluna} (novos)`, c.quantidade] as const),
  ] as const;
  return (
    <CorpoDoLote
      acoes={
        <>
          <Button type="button" variante="fantasma" className="gap-2 [&_svg]:size-4" onClick={aoRecomecar}>
            <IconeAtualizar />
            Criar mais produtos
          </Button>
          {aoVerProdutos && (
            <Button type="button" className="gap-2 [&_svg]:size-4" onClick={aoVerProdutos}>
              <IconeProduto />
              Ver produtos
            </Button>
          )}
        </>
      }
    >
      <p className="rounded-padrao bg-sucesso-suave px-3 py-2 text-sm text-sucesso">Produtos criados.</p>
      <section aria-label="Resultado">
        <dl className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-6">
          {itens.map(([rotulo, valor]) => (
            <div key={rotulo} className="flex flex-col gap-0.5">
              <dt className="text-xs text-suave">{rotulo}</dt>
              <dd className="text-lg font-semibold tabular-nums">{Number(valor)}</dd>
            </div>
          ))}
        </dl>
      </section>
      {falhas.length > 0 && (
        <section aria-label="Fotos que não foram enviadas" className="flex flex-col gap-2 rounded-padrao bg-alerta-suave px-3 py-2 text-sm text-alerta">
          <p className="font-medium">Os produtos foram criados, mas estas fotos não subiram. Adicione-as no cadastro de cada produto.</p>
          <ul className="flex flex-col gap-0.5 text-xs">
            {falhas.map((f, i) => (
              <li key={i}>
                {f.produto}: {f.foto} ({f.motivo})
              </li>
            ))}
          </ul>
        </section>
      )}
    </CorpoDoLote>
  );
}
