import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Dialogo } from "@/shared/ui/Dialogo";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { Carregando } from "@/shared/ui/Estados";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { Campo } from "@/shared/ui/Campo";
import { cancelarCompra, obterCompra, type Compra, type StatusDaCompra } from "./api";
import { rotuloDoStatus } from "./valores";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

const TOM_DO_STATUS: Record<StatusDaCompra, TomDoSelo> = { Registrada: "sucesso", Cancelada: "neutro" };
const TOM_DA_PARCELA = { Aberto: "neutro", Parcial: "alerta", Quitado: "sucesso", Cancelado: "neutro", Substituido: "neutro" } as const;

interface Props {
  /** A compra a mostrar; nulo mantém o diálogo fechado. */
  compraId: string | null;
  aoFechar: () => void;
  /** Depois de cancelar: a lista se atualiza. */
  aoCancelada: () => void;
  /** Já abre fazendo isto (veio do menu da lista). */
  acaoInicial?: "cancelar";
}

/** A compra por inteiro (dados, itens e parcelas) e o cancelamento, que pede o motivo. */
export function DetalheDaCompra({ compraId, aoFechar, aoCancelada, acaoInicial }: Props) {
  return (
    <Dialogo aberto={compraId !== null} aoFechar={aoFechar} titulo="Compra" largura="max-w-3xl">
      {compraId && <ConteudoDaCompra key={compraId} compraId={compraId} aoFechar={aoFechar} aoCancelada={aoCancelada} acaoInicial={acaoInicial} />}
    </Dialogo>
  );
}

function ConteudoDaCompra({ compraId, aoFechar, aoCancelada, acaoInicial }: { compraId: string; aoFechar: () => void; aoCancelada: () => void; acaoInicial?: "cancelar" }) {
  const notificar = useNotificar();
  const [compra, setCompra] = useState<Compra | null>(null);
  const [cancelando, setCancelando] = useState(acaoInicial === "cancelar");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let atual = true;
    void obterCompra(compraId).then(({ registro }) => {
      if (!atual) return;
      if (registro) setCompra(registro);
      else {
        notificar({ tipo: "erro", texto: "Não foi possível abrir a compra." });
        aoFechar();
      }
    });
    return () => {
      atual = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compraId]);

  async function cancelar() {
    if (!compra || enviando) return;
    setEnviando(true);
    try {
      const resultado = await cancelarCompra(compra.id, motivo.trim());
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} cancelada, com as parcelas dela.` });
        aoCancelada();
        setCompra(resultado.registro);
        setCancelando(false);
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível cancelar a compra." });
    } finally {
      setEnviando(false);
    }
  }

  if (!compra) return <Carregando rotulo="Carregando a compra" linhas={5} />;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            {compra.referencia} · {compra.fornecedor}
          </h2>
          <p className="text-sm text-suave">
            {formatarData(compra.data)}
            {compra.documentoDoFornecedor ? ` · ${compra.documentoDoFornecedor}` : ""} · {compra.categoria} · {compra.condicaoDePagamento}
          </p>
        </div>
        <Selo tom={TOM_DO_STATUS[compra.status]}>{rotuloDoStatus(compra.status)}</Selo>
      </header>

      {compra.status === "Cancelada" && (
        <p className="rounded-padrao bg-fundo-suave px-3 py-2 text-sm">
          Cancelada{compra.canceladaEm ? ` em ${formatarData(compra.canceladaEm)}` : ""}: {compra.motivoDoCancelamento}
        </p>
      )}

      <div className="max-h-60 overflow-auto rounded-padrao border border-borda">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Itens da compra</caption>
          <thead className="sticky top-0 bg-fundo text-left text-xs text-suave">
            <tr>
              <th scope="col" className="px-3 py-1.5 font-normal">Item</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Quantidade</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Valor unitário</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody>
            {compra.itens.map((i) => (
              <tr key={i.id} className="border-t border-borda">
                <td className="px-3 py-1.5">{i.descricao}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">
                  {String(Number(i.quantidade)).replace(".", ",")} {i.unidade}
                </td>
                <td className="px-3 py-1.5 text-right tabular-nums">{emReais(i.valorUnitario)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{emReais(i.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="ml-auto grid grid-cols-[auto_auto] gap-x-6 gap-y-0.5 text-sm tabular-nums">
        <dt className="text-suave">Itens</dt>
        <dd className="text-right">{emReais(compra.subtotal)}</dd>
        {Number(compra.desconto) > 0 && (
          <>
            <dt className="text-suave">Desconto</dt>
            <dd className="text-right">-{emReais(compra.desconto)}</dd>
          </>
        )}
        {Number(compra.frete) > 0 && (
          <>
            <dt className="text-suave">Frete e outras despesas</dt>
            <dd className="text-right">{emReais(compra.frete)}</dd>
          </>
        )}
        <dt className="font-medium">Total</dt>
        <dd className="text-right font-semibold">{emReais(compra.total)}</dd>
      </dl>

      <section aria-label="Parcelas" className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">Contas a pagar geradas</h3>
        <ul className="flex flex-col divide-y divide-borda rounded-padrao border border-borda text-sm">
          {compra.parcelas.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
              <span>
                {p.referencia}
                {compra.parcelas.length > 1 ? ` · parcela ${p.parcela}/${compra.parcelas.length}` : ""} · vence {formatarData(p.vencimento)}
              </span>
              <span className="flex items-center gap-3 tabular-nums">
                {emReais(p.valor)}
                <Selo tom={TOM_DA_PARCELA[p.status]}>{p.status === "Aberto" ? "Aberta" : p.status === "Parcial" ? "Parcial" : p.status === "Quitado" ? "Paga" : p.status === "Substituido" ? "Substituída" : "Cancelada"}</Selo>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {compra.observacao && <p className="text-sm text-suave">{compra.observacao}</p>}

      {cancelando ? (
        <form
          className="flex flex-col gap-3 rounded-padrao border border-perigo px-3 py-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void cancelar();
          }}
        >
          <p className="text-sm">As parcelas da compra são canceladas junto. Se alguma já foi paga, estorne a baixa dela antes.</p>
          <Campo rotulo="Motivo do cancelamento">{(id) => <Input id={id} data-foco-inicial maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <div className="flex justify-end gap-3">
            <Button type="button" variante="fantasma" onClick={() => setCancelando(false)}>
              Voltar
            </Button>
            <Button type="submit" variante="perigo" motivoDesabilitado={enviando ? "Cancelando..." : motivo.trim().length < 3 ? "Explique o motivo do cancelamento." : undefined}>
              {enviando ? "Cancelando..." : "Cancelar compra"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex justify-end gap-3">
          {compra.status === "Registrada" && (
            <Button type="button" variante="contorno" onClick={() => setCancelando(true)}>
              Cancelar compra
            </Button>
          )}
          <Button type="button" onClick={aoFechar}>
            Fechar
          </Button>
        </div>
      )}
    </div>
  );
}
