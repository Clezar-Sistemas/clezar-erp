import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Carregando } from "@/shared/ui/Estados";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { Campo } from "@/shared/ui/Campo";
import { carregarComprasPorFornecedor, type ComprasPorFornecedor as Consulta } from "./api";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

function emTexto(dia: Date): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${dia.getFullYear()}-${dois(dia.getMonth() + 1)}-${dois(dia.getDate())}`;
}

/** O que se comprou de cada fornecedor no período, do maior total para o menor. Compra cancelada não conta. Começa no mês de hoje. */
export function ComprasPorFornecedor() {
  const notificar = useNotificar();
  const [de, setDe] = useState(() => emTexto(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [ate, setAte] = useState(() => emTexto(new Date()));
  const [dados, setDados] = useState<Consulta | null>(null);
  const [carregando, setCarregando] = useState(true);

  const atualizar = useCallback(async () => {
    setCarregando(true);
    try {
      const resultado = await carregarComprasPorFornecedor(de, ate);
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
      <header className="flex items-center gap-2">
        <VoltarDoDesvio />
        <h1 className="text-lg font-semibold">Compras por fornecedor</h1>
        <DicaDeAjuda texto="Quanto se comprou de cada fornecedor no período, pela data da compra. As compras canceladas não entram." />
      </header>

      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void atualizar();
        }}
      >
        <Campo rotulo="De">{(id) => <CampoDeData id={id} className="w-44" value={de} onChange={(e) => setDe(e.target.value)} />}</Campo>
        <Campo rotulo="Até">{(id) => <CampoDeData id={id} className="w-44" value={ate} onChange={(e) => setAte(e.target.value)} />}</Campo>
        <Button type="submit" variante="contorno" ocupado={carregando} motivoDesabilitado={de === "" || ate === "" ? "Informe as duas datas." : undefined}>
          {carregando ? "Carregando..." : "Atualizar"}
        </Button>
      </form>

      {!dados ? (
        <Carregando rotulo="Carregando as compras" linhas={4} />
      ) : (
        <>
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
            <div className="flex flex-col gap-0.5 vidro rounded-padrao border px-4 py-3">
              <dt className="text-xs text-suave">Compras no período</dt>
              <dd className="text-lg font-semibold tabular-nums">{dados.totalDeCompras}</dd>
            </div>
            <div className="flex flex-col gap-0.5 vidro rounded-padrao border px-4 py-3">
              <dt className="text-xs text-suave">Total comprado</dt>
              <dd className="text-lg font-semibold tabular-nums">{emReais(dados.total)}</dd>
            </div>
          </dl>

          {dados.fornecedores.length === 0 ? (
            <p className="text-sm text-suave">Nenhuma compra neste período.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-borda">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Compras por fornecedor</caption>
                <thead className="text-left text-xs text-suave">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-normal">Fornecedor</th>
                    <th scope="col" className="px-3 py-2 text-right font-normal">Compras</th>
                    <th scope="col" className="px-3 py-2 text-right font-normal">Total</th>
                    <th scope="col" className="px-3 py-2 text-right font-normal">Última compra</th>
                  </tr>
                </thead>
                <tbody>
                  {dados.fornecedores.map((f) => (
                    <tr key={f.fornecedorId} className="border-t border-borda">
                      <th scope="row" className="px-3 py-1.5 text-left font-normal">{f.fornecedor}</th>
                      <td className="px-3 py-1.5 text-right tabular-nums">{f.compras}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{emReais(f.total)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{formatarData(f.ultimaCompra)}</td>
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
