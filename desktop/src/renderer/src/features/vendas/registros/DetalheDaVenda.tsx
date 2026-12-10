import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { VerHistorico } from "@/app/VerHistorico";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Dialogo } from "@/shared/ui/Dialogo";
import { Carregando } from "@/shared/ui/Estados";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { reciboDaVenda } from "./recibo";
import { EditarVenda } from "./EditarVenda";
import { IconeDoMeio, tipoDoMeioPeloNome } from "@/shared/ui/IconeDoMeio";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { DevolverVenda } from "./DevolverVenda";
import { cancelarVenda, obterVenda, type StatusDaVenda, type Venda } from "./api";
import { rotuloDaOrigem, rotuloDoStatus } from "./valores";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

const TOM_DO_STATUS: Record<StatusDaVenda, TomDoSelo> = { Gerada: "sucesso", Cancelada: "neutro" };
const ROTULO_DO_TITULO = { Aberto: "A receber", Parcial: "Parcial", Quitado: "Recebido", Cancelado: "Cancelado", Substituido: "Substituído" } as const;
const TOM_DO_TITULO = { Aberto: "neutro", Parcial: "alerta", Quitado: "sucesso", Cancelado: "neutro", Substituido: "neutro" } as const;

interface Props {
  /** A venda a mostrar; nulo mantém o diálogo fechado. */
  vendaId: string | null;
  aoFechar: () => void;
  /** Depois de cancelar ou devolver: a lista se atualiza. */
  aoCancelada: () => void;
  /** Já abre fazendo isto (veio do menu da lista). */
  acaoInicial?: "devolver" | "cancelar" | "editar";
}

/** A venda por inteiro (dados, itens, pagamentos e o resumo do recebimento) e o cancelamento, que pede o motivo. */
export function DetalheDaVenda({ vendaId, aoFechar, aoCancelada, acaoInicial }: Props) {
  return (
    <Dialogo aberto={vendaId !== null} aoFechar={aoFechar} titulo="Venda" largura="max-w-3xl">
      {vendaId && <ConteudoDaVenda key={vendaId} vendaId={vendaId} aoFechar={aoFechar} aoCancelada={aoCancelada} acaoInicial={acaoInicial} />}
    </Dialogo>
  );
}

function ConteudoDaVenda({ vendaId, aoFechar, aoCancelada, acaoInicial }: { vendaId: string; aoFechar: () => void; aoCancelada: () => void; acaoInicial?: "devolver" | "cancelar" | "editar" }) {
  const notificar = useNotificar();
  const imprimir = useImprimirDocumento();
  const [venda, setVenda] = useState<Venda | null>(null);
  const [cancelando, setCancelando] = useState(acaoInicial === "cancelar");
  const [editando, setEditando] = useState(acaoInicial === "editar");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [devolvendo, setDevolvendo] = useState(acaoInicial === "devolver");

  useEffect(() => {
    let atual = true;
    void obterVenda(vendaId).then(({ registro }) => {
      if (!atual) return;
      if (registro) setVenda(registro);
      else {
        notificar({ tipo: "erro", texto: "Não foi possível abrir a venda." });
        aoFechar();
      }
    });
    return () => {
      atual = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendaId]);

  async function cancelar() {
    if (!venda || enviando) return;
    setEnviando(true);
    try {
      const resultado = await cancelarVenda(venda.id, motivo.trim());
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} cancelada: as peças voltaram ao estoque.` });
        aoCancelada();
        setVenda(resultado.registro);
        setCancelando(false);
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível cancelar a venda." });
    } finally {
      setEnviando(false);
    }
  }

  if (!venda) return <Carregando rotulo="Carregando a venda" linhas={5} />;

  const recebimento = venda.recebimento;
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            {venda.referencia} · {venda.pessoa}
          </h2>
          <p className="text-sm text-suave">
            {formatarData(venda.data)} · {rotuloDaOrigem(venda.origem)} · preço de {venda.tipoDePreco === "Atacado" ? "atacado" : "varejo"}
          </p>
        </div>
        <Selo tom={TOM_DO_STATUS[venda.status]}>{rotuloDoStatus(venda.status)}</Selo>
      </header>

      {venda.status === "Cancelada" && (
        <p className="rounded-padrao bg-fundo-suave px-3 py-2 text-sm">
          Cancelada{venda.canceladaEm ? ` em ${formatarData(venda.canceladaEm)}` : ""}: {venda.motivoDoCancelamento}
        </p>
      )}

      <div className="max-h-60 overflow-auto rounded-padrao border border-borda">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Itens da venda</caption>
          <thead className="sticky top-0 bg-fundo text-left text-xs text-suave">
            <tr>
              <th scope="col" className="px-3 py-1.5 font-normal">Produto</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Qtd.</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Preço</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Desconto</th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody>
            {venda.itens.map((i) => (
              <tr key={i.id} className="border-t border-borda">
                <td className="px-3 py-1.5">
                  {i.referencia} · {i.produto} · {i.tamanho}
                  {Number(i.devolvida) > 0 && <span className="ml-2 text-xs text-suave">{Number(i.devolvida)} devolvida(s)</span>}
                </td>
                <td className="px-3 py-1.5 text-right tabular-nums">{Number(i.quantidade)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{emReais(i.precoUnitario)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{Number(i.desconto) > 0 ? emReais(i.desconto) : "—"}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{emReais(i.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="ml-auto grid grid-cols-[auto_auto] gap-x-6 gap-y-0.5 text-sm tabular-nums">
        <dt className="text-suave">Itens</dt>
        <dd className="text-right">{emReais(venda.subtotal)}</dd>
        {Number(venda.desconto) > 0 && (
          <>
            <dt className="text-suave">Desconto da venda</dt>
            <dd className="text-right">-{emReais(venda.desconto)}</dd>
          </>
        )}
        <dt className="font-medium">Total</dt>
        <dd className="text-right font-semibold">{emReais(venda.total)}</dd>
        {Number(venda.troco) > 0 && (
          <>
            <dt className="text-suave">Troco</dt>
            <dd className="text-right">{emReais(venda.troco)}</dd>
          </>
        )}
      </dl>

      <section aria-label="Pagamentos" className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">Pagamentos</h3>
        <ul className="flex flex-col divide-y divide-borda overflow-hidden rounded-2xl border border-borda text-sm">
          {venda.pagamentos.map((p) => (
            <li key={p.tituloId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <span aria-hidden="true" className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] text-tinta">
                <IconeDoMeio tipo={tipoDoMeioPeloNome(p.meio)} className="size-5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">
                  {p.meio ?? "Sem meio"}
                  {Number(p.totalDeParcelas) > 1 ? <span className="font-normal text-suave"> · parcela {p.parcela}/{p.totalDeParcelas}</span> : null}
                </span>
                <span className="text-xs text-suave">
                  {p.pagador !== venda.pessoa ? `paga ${p.pagador} · ` : ""}
                  {p.referencia} · {p.status === "Quitado" ? "recebido" : `vence ${formatarData(p.vencimento)}`}
                  {p.taxaPercentual != null ? ` · taxa ${String(Number(p.taxaPercentual)).replace(".", ",")}%` : ""}
                  {p.taxaPercentual != null ? ` · líquido ${emReais(p.valorLiquido)}` : ""}
                </span>
              </span>
              <span className="flex items-center gap-3 tabular-nums">
                <span className="font-medium">{emReais(p.valor)}</span>
                <Selo tom={TOM_DO_TITULO[p.status]}>{ROTULO_DO_TITULO[p.status]}</Selo>
              </span>
            </li>
          ))}
        </ul>
        {venda.status === "Gerada" && (
          <dl aria-label="Resumo do recebimento" className="ml-auto mt-1 grid grid-cols-[auto_auto] gap-x-6 gap-y-0.5 text-sm tabular-nums">
            <dt className="text-suave">Bruto</dt>
            <dd className="text-right">{emReais(recebimento.bruto)}</dd>
            <dt className="text-suave">Taxa das operadoras</dt>
            <dd className="text-right">-{emReais(recebimento.taxa)}</dd>
            {Number(recebimento.acrescimoDaTaxa) > 0 && (
              <>
                <dt className="text-suave">Taxa paga pelo cliente</dt>
                <dd className="text-right">+{emReais(recebimento.acrescimoDaTaxa)}</dd>
              </>
            )}
            <dt className="font-medium">Líquido</dt>
            <dd className="text-right font-semibold">{emReais(recebimento.liquido)}</dd>
            {recebimento.previsaoDeRecebimento && (
              <>
                <dt className="text-suave">Termina de cair em</dt>
                <dd className="text-right">{formatarData(recebimento.previsaoDeRecebimento)}</dd>
              </>
            )}
          </dl>
        )}
      </section>

      {venda.devolucoes.length > 0 && (
        <section aria-label="Devoluções" className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">Devoluções</h3>
          <ul className="flex flex-col divide-y divide-borda rounded-padrao border border-borda text-sm">
            {venda.devolucoes.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                <span>
                  {d.referencia} · {formatarData(d.data)} · {Number(d.pecas)} {Number(d.pecas) === 1 ? "peça" : "peças"} · {d.motivo}
                  {d.vendaDeTrocaReferencia ? ` · trocada na ${d.vendaDeTrocaReferencia}` : ""}
                </span>
                <span className="text-suave tabular-nums">
                  {emReais(d.valorDasPecas)}
                  {Number(d.valorEstornado) > 0 ? ` · devolvido ${emReais(d.valorEstornado)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {venda.observacao && <p className="text-sm text-suave">{venda.observacao}</p>}

      {cancelando ? (
        <form
          className="flex flex-col gap-3 rounded-padrao border border-perigo px-3 py-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void cancelar();
          }}
        >
          <p className="text-sm">As peças voltam ao estoque, o recebido na hora é estornado e o que estava a receber é cancelado. Se algo foi recebido depois (cartão conciliado, por exemplo), estorne a baixa antes.</p>
          <Campo rotulo="Motivo do cancelamento">{(id) => <Input id={id} data-foco-inicial maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <div className="flex justify-end gap-3">
            <Button type="button" variante="fantasma" onClick={() => setCancelando(false)}>
              Voltar
            </Button>
            <Button type="submit" variante="perigo" motivoDesabilitado={enviando ? "Cancelando..." : motivo.trim().length < 3 ? "Explique o motivo do cancelamento." : undefined}>
              {enviando ? "Cancelando..." : "Cancelar venda"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap justify-end gap-3">
          <VerHistorico entidade="Venda" id={venda.id} />
          <Button type="button" variante="contorno" motivoDesabilitado={venda.status === "Gerada" ? undefined : "Venda cancelada não tem recibo."} onClick={() => void imprimir(reciboDaVenda(venda))}>
            Recibo em PDF
          </Button>
          <Button type="button" variante="contorno" motivoDesabilitado={venda.status === "Gerada" ? undefined : "A venda está cancelada."} onClick={() => setEditando(true)}>
            Editar
          </Button>
          {venda.status === "Gerada" && (
            <Button type="button" variante="contorno" motivoDesabilitado={venda.itens.some((i) => Number(i.quantidade) > Number(i.devolvida)) ? undefined : "Tudo já foi devolvido."} onClick={() => setDevolvendo(true)}>
              Trocar ou devolver
            </Button>
          )}
          {venda.status === "Gerada" && venda.devolucoes.length === 0 && (
            <Button type="button" variante="contorno" onClick={() => setCancelando(true)}>
              Cancelar venda
            </Button>
          )}
          <Button type="button" onClick={aoFechar}>
            Fechar
          </Button>
        </div>
      )}
      <EditarVenda
        venda={editando && venda.status === "Gerada" ? venda : null}
        aoFechar={() => setEditando(false)}
        aoAlterada={(atualizada) => {
          setVenda(atualizada);
          setEditando(false);
          aoCancelada();
        }}
      />
      <DevolverVenda
        venda={devolvendo ? venda : null}
        aoFechar={() => setDevolvendo(false)}
        aoDevolvida={(atualizada) => {
          aoCancelada();
          setVenda(atualizada);
        }}
      />
    </div>
  );
}
