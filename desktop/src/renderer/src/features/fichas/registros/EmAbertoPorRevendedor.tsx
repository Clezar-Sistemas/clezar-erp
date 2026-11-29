import { useEffect, useState } from "react";
import { Carregando } from "@/shared/ui/Estados";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { carregarEmAbertoPorRevendedor, type LinhaDeRevendedor } from "./api";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

/** As fichas em aberto por revendedor: quantas peças e quanto no atacado estão com cada um, as atrasadas e a ficha mais antiga. */
export function EmAbertoPorRevendedor() {
  const [linhas, setLinhas] = useState<LinhaDeRevendedor[] | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let atual = true;
    void carregarEmAbertoPorRevendedor().then((dados) => {
      if (!atual) return;
      if (dados) setLinhas(dados);
      else setFalhou(true);
    });
    return () => {
      atual = false;
    };
  }, []);

  return (
    <div className="flex flex-col gap-5 p-6">
      <header className="flex items-start gap-2">
        <VoltarDoDesvio />
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold">Fichas em aberto por revendedor</h1>
          <p className="text-sm text-suave">O que está com cada revendedor agora (fichas abertas e parciais), do maior valor para o menor.</p>
        </div>
      </header>

      {falhou ? (
        <p className="text-sm text-perigo">Não foi possível carregar as fichas.</p>
      ) : !linhas ? (
        <Carregando rotulo="Carregando as fichas" linhas={4} />
      ) : linhas.length === 0 ? (
        <p className="text-sm text-suave">Nenhuma ficha em aberto.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-borda">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Fichas em aberto por revendedor</caption>
            <thead className="text-left text-xs text-suave">
              <tr>
                <th scope="col" className="px-3 py-2 font-normal">Revendedor</th>
                <th scope="col" className="px-3 py-2 text-right font-normal">Fichas</th>
                <th scope="col" className="px-3 py-2 text-right font-normal">Atrasadas</th>
                <th scope="col" className="px-3 py-2 text-right font-normal">Peças</th>
                <th scope="col" className="px-3 py-2 text-right font-normal">Valor no atacado</th>
                <th scope="col" className="px-3 py-2 text-right font-normal">Mais antiga desde</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.revendedorId} className="border-t border-borda">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal">{l.revendedor}</th>
                  <td className="px-3 py-1.5 text-right tabular-nums">{Number(l.fichas)}</td>
                  <td className={Number(l.atrasadas) > 0 ? "px-3 py-1.5 text-right tabular-nums text-perigo" : "px-3 py-1.5 text-right tabular-nums"}>{Number(l.atrasadas)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{Number(l.pecasEmPoder)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{emReais(l.valorEmPoder)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{l.fichaMaisAntiga ? formatarData(l.fichaMaisAntiga) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
