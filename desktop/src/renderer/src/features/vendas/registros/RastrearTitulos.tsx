import { useEffect, useState } from "react";
import { Dialogo } from "@/shared/ui/Dialogo";
import { Carregando } from "@/shared/ui/Estados";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { carregarTitulosDaVenda, type TituloDaVenda } from "./api";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

const SITUACAO: Record<TituloDaVenda["status"], { rotulo: string; tom: TomDoSelo }> = {
  Aberto: { rotulo: "A receber", tom: "neutro" },
  Parcial: { rotulo: "Parcial", tom: "alerta" },
  Quitado: { rotulo: "Recebido", tom: "sucesso" },
  Cancelado: { rotulo: "Cancelado", tom: "neutro" },
  Substituido: { rotulo: "Substituído", tom: "neutro" },
};

/** De onde o título veio e para onde foi, numa substituição. */
const caminho = (t: TituloDaVenda) =>
  [t.substituicaoDeOrigemReferencia && `Veio de ${t.substituicaoDeOrigemReferencia}`, t.substituicaoReferencia && `Trocado em ${t.substituicaoReferencia}`].filter(Boolean).join(" · ") || "—";

/** Os títulos da venda (e os que os substituíram), para saber quem deve, quanto e para onde cada um foi. */
export function RastrearTitulos({ venda, aoFechar }: { venda: { id: string; referencia: string } | null; aoFechar: () => void }) {
  return (
    <Dialogo aberto={venda !== null} aoFechar={aoFechar} titulo={venda ? `Títulos da ${venda.referencia}` : "Títulos"} largura="max-w-4xl">
      {venda && <Titulos key={venda.id} vendaId={venda.id} />}
    </Dialogo>
  );
}

function Titulos({ vendaId }: { vendaId: string }) {
  const [titulos, setTitulos] = useState<TituloDaVenda[] | null | "erro">(null);

  useEffect(() => {
    let atual = true;
    void carregarTitulosDaVenda(vendaId).then((t) => atual && setTitulos(t ?? "erro"));
    return () => {
      atual = false;
    };
  }, [vendaId]);

  if (titulos === null) return <Carregando rotulo="Carregando os títulos" linhas={4} />;
  if (titulos === "erro") return <p className="text-sm text-perigo">Não foi possível carregar os títulos.</p>;
  if (titulos.length === 0) return <p className="text-sm text-suave">Esta venda não gerou título.</p>;

  return (
    <div className="max-h-[60vh] overflow-auto rounded-2xl border border-borda">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">Títulos da venda</caption>
        <thead className="sticky top-0 bg-fundo text-left text-xs text-suave">
          <tr>
            {["Título", "Quem deve", "Parcela", "Vencimento"].map((c) => (
              <th key={c} scope="col" className="px-3 py-2 font-normal">{c}</th>
            ))}
            <th scope="col" className="px-3 py-2 text-right font-normal">Valor</th>
            <th scope="col" className="px-3 py-2 text-right font-normal">Saldo</th>
            <th scope="col" className="px-3 py-2 font-normal">Situação</th>
            <th scope="col" className="px-3 py-2 font-normal">Substituição</th>
          </tr>
        </thead>
        <tbody>
          {titulos.map((t) => (
            <tr key={t.id} className="border-t border-borda">
              <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium">{t.referencia}</th>
              <td className="px-3 py-2">{t.pessoa}</td>
              <td className="px-3 py-2 tabular-nums">{Number(t.parcela)}/{Number(t.totalDeParcelas)}</td>
              <td className="px-3 py-2 tabular-nums">{formatarData(t.vencimento)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{emReais(t.valor)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{t.status === "Aberto" || t.status === "Parcial" ? emReais(t.saldo) : "—"}</td>
              <td className="px-3 py-2">
                <Selo tom={SITUACAO[t.status].tom}>{SITUACAO[t.status].rotulo}</Selo>
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-suave">{caminho(t)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
