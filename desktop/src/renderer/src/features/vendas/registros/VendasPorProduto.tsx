import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Carregando } from "@/shared/ui/Estados";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { carregarVendasPorProduto, type VendasPorProduto as Consulta } from "./api";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

function emTexto(dia: Date): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${dia.getFullYear()}-${dois(dia.getMonth() + 1)}-${dois(dia.getDate())}`;
}

/** O que se vendeu de cada produto no período, do maior total para o menor. Venda cancelada não conta. Começa no mês de hoje. */
export function VendasPorProduto() {
  const notificar = useNotificar();
  const [de, setDe] = useState(() => emTexto(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [ate, setAte] = useState(() => emTexto(new Date()));
  const [dados, setDados] = useState<Consulta | null>(null);
  const [carregando, setCarregando] = useState(true);

  const atualizar = useCallback(async () => {
    setCarregando(true);
    try {
      const resultado = await carregarVendasPorProduto(de, ate);
      if (resultado.ok) setDados(resultado.dados);
      else notificar({ tipo: "erro", texto: resultado.erro });
    } finally {
      setCarregando(false);
    }
  }, [de, ate, notificar]);

  // Só a primeira carga é automática: depois, quem muda as datas decide quando atualizar.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void atualizar(), []);

  return (
    <div className="flex flex-col gap-5 p-6">
      <header className="flex items-start gap-2">
        <VoltarDoDesvio />
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold">Vendas por produto</h1>
          <p className="text-sm text-suave">Quanto se vendeu de cada produto no período, pela data da venda e já com os descontos. As vendas canceladas não entram.</p>
        </div>
      </header>

      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void atualizar();
        }}
      >
        <Campo rotulo="De">{(id) => <Input id={id} type="date" className="w-44" value={de} onChange={(e) => setDe(e.target.value)} />}</Campo>
        <Campo rotulo="Até">{(id) => <Input id={id} type="date" className="w-44" value={ate} onChange={(e) => setAte(e.target.value)} />}</Campo>
        <Button type="submit" variante="contorno" motivoDesabilitado={carregando ? "Carregando..." : de === "" || ate === "" ? "Informe as duas datas." : undefined}>
          Atualizar
        </Button>
      </form>

      {!dados ? (
        <Carregando rotulo="Carregando as vendas" linhas={4} />
      ) : (
        <>
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
            <div className="flex flex-col gap-0.5 rounded-padrao border border-borda bg-cartao px-4 py-3">
              <dt className="text-xs text-suave">Peças vendidas</dt>
              <dd className="text-lg font-semibold tabular-nums">{Number(dados.pecas)}</dd>
            </div>
            <div className="flex flex-col gap-0.5 rounded-padrao border border-borda bg-cartao px-4 py-3">
              <dt className="text-xs text-suave">Total vendido</dt>
              <dd className="text-lg font-semibold tabular-nums">{emReais(dados.total)}</dd>
            </div>
          </dl>

          {dados.produtos.length === 0 ? (
            <p className="text-sm text-suave">Nenhuma venda neste período.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-borda">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Vendas por produto</caption>
                <thead className="text-left text-xs text-suave">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-normal">Produto</th>
                    <th scope="col" className="px-3 py-2 text-right font-normal">Peças</th>
                    <th scope="col" className="px-3 py-2 text-right font-normal">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {dados.produtos.map((p) => (
                    <tr key={p.produtoId} className="border-t border-borda">
                      <th scope="row" className="px-3 py-1.5 text-left font-normal">
                        {p.referencia} · {p.produto}
                      </th>
                      <td className="px-3 py-1.5 text-right tabular-nums">{Number(p.pecas)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{emReais(p.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
