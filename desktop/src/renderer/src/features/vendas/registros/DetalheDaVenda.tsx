import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { VerHistorico } from "@/app/VerHistorico";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Dialogo } from "@/shared/ui/Dialogo";
import { CarregandoConsulta, TelaDeConsulta } from "@/shared/pdv/TelaDeConsulta";
import { IconeCartao, IconeNota, IconeUsuario } from "@/shared/ui/icones";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { useNotificar } from "@/shared/ui/Toasts";
import { BlocoLateral, LinhaDoResumo } from "@/shared/pdv/TelaDeLancamento";
import { ItemDaConsulta, ValorDoItem } from "@/shared/pdv/ItemDaConsulta";
import { emReais } from "@/shared/relatorios/quadro";
import { formatarData } from "@/shared/lib/formatos";
import { reciboDaVenda } from "./recibo";
import { EditarVenda } from "./EditarVenda";
import { useFecharComDescarte } from "@/shared/ui/useFecharComDescarte";
import { IconeDoMeio, tipoDoMeioPeloNome } from "@/shared/ui/IconeDoMeio";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { DevolverVenda } from "./DevolverVenda";
import { cancelarVenda, obterVenda, type StatusDaVenda, type Venda } from "./api";
import { rotuloDaOrigem, rotuloDoStatus } from "./valores";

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
  const [alterado, setAlterado] = useState(false);
  const fechar = useFecharComDescarte(alterado, aoFechar);
  return (
    <Dialogo aberto={vendaId !== null} aoFechar={fechar} titulo="Venda" telaCheia semCabecalho>
      {vendaId && <ConteudoDaVenda key={vendaId} vendaId={vendaId} aoFechar={fechar} aoCancelada={aoCancelada} acaoInicial={acaoInicial} alterado={alterado} aoMudarAlterado={setAlterado} />}
    </Dialogo>
  );
}

function ConteudoDaVenda({ vendaId, aoFechar, aoCancelada, acaoInicial, alterado, aoMudarAlterado }: { vendaId: string; aoFechar: () => void; aoCancelada: () => void; acaoInicial?: "devolver" | "cancelar" | "editar"; alterado: boolean; aoMudarAlterado: (alterado: boolean) => void }) {
  const notificar = useNotificar();
  const imprimir = useImprimirDocumento();
  const [venda, setVenda] = useState<Venda | null>(null);
  const [cancelando, setCancelando] = useState(acaoInicial === "cancelar");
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

  if (!venda) return <CarregandoConsulta rotulo="Carregando a venda" aoVoltar={aoFechar} />;

  const recebimento = venda.recebimento;
  const pecas = venda.itens.reduce((soma, i) => soma + Number(i.quantidade), 0);
  const salveAntes = alterado ? "Salve as alterações antes." : undefined;
  const lateral = (
    <>
      <BlocoLateral fixo titulo="Venda" icone={<IconeUsuario />}>
        {venda.status === "Gerada" ? (
          // Abrir é editar: o que a venda deixa mudar já vem como campo.
          <div className="flex flex-col gap-3">
            <dl>
              <LinhaDoResumo rotulo="Preço" valor={venda.tipoDePreco === "Atacado" ? "Atacado" : "Varejo"} />
            </dl>
            <EditarVenda
              key={venda.versao}
              venda={venda}
              aoMudarAlterado={aoMudarAlterado}
              aoAlterada={(atualizada) => {
                setVenda(atualizada);
                aoCancelada();
              }}
            />
          </div>
        ) : (
          <>
            <dl className="flex flex-col gap-1.5">
              <LinhaDoResumo rotulo="Pessoa" valor={venda.pessoa} />
              <LinhaDoResumo rotulo="Data" valor={formatarData(venda.data)} />
              <LinhaDoResumo rotulo="Preço" valor={venda.tipoDePreco === "Atacado" ? "Atacado" : "Varejo"} />
            </dl>
            {venda.observacao && <p className="mt-2 text-sm text-suave">{venda.observacao}</p>}
          </>
        )}
      </BlocoLateral>
      <BlocoLateral titulo="Resumo" icone={<IconeNota />}>
        <dl className="flex flex-col gap-1.5">
          <LinhaDoResumo rotulo="Peças" valor={pecas} />
          <LinhaDoResumo rotulo="Itens" valor={emReais(venda.subtotal)} />
          {Number(venda.desconto) > 0 && <LinhaDoResumo rotulo="Desconto da venda" valor={`-${emReais(venda.desconto)}`} />}
          {Number(venda.troco) > 0 && <LinhaDoResumo rotulo="Troco" valor={emReais(venda.troco)} />}
          <LinhaDoResumo rotulo="Total" valor={emReais(venda.total)} forte />
        </dl>
      </BlocoLateral>
      <BlocoLateral titulo="Pagamentos" icone={<IconeCartao />}>
      <section aria-label="Pagamentos" className="flex flex-col gap-1">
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
          <dl aria-label="Resumo do recebimento" className="mt-1 grid grid-cols-[1fr_auto] gap-x-6 gap-y-0.5 text-sm tabular-nums">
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
      </BlocoLateral>
    </>
  );

  return (
    <>
      <TelaDeConsulta
        titulo={`${venda.referencia} · ${venda.pessoa}`}
        subtitulo={<>
          {formatarData(venda.data)} · {rotuloDaOrigem(venda.origem)} · preço de {venda.tipoDePreco === "Atacado" ? "atacado" : "varejo"}
        </>}
        selos={<>
          <Selo tom={TOM_DO_STATUS[venda.status]}>{rotuloDoStatus(venda.status)}</Selo>
        </>}
        aoVoltar={aoFechar}
        imprimir={{ aoClicar: () => void imprimir(reciboDaVenda(venda)), motivoDesabilitado: venda.status === "Gerada" ? undefined : "Venda cancelada não tem recibo." }}
        lateral={lateral}
        rodape={cancelando ? (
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
            <Button type="submit" variante="perigo" ocupado={enviando} motivoDesabilitado={motivo.trim().length < 3 ? "Explique o motivo do cancelamento." : undefined}>
              {enviando ? "Cancelando..." : "Cancelar venda"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap justify-end gap-3">
          <VerHistorico entidade="Venda" id={venda.id} />
          {venda.status === "Gerada" && (
            <Button type="button" variante="contorno" motivoDesabilitado={venda.itens.some((i) => Number(i.quantidade) > Number(i.devolvida)) ? salveAntes : "Tudo já foi devolvido."} onClick={() => setDevolvendo(true)}>
              Trocar ou devolver
            </Button>
          )}
          {venda.status === "Gerada" && venda.devolucoes.length === 0 && (
            <Button type="button" variante="contorno" motivoDesabilitado={salveAntes} onClick={() => setCancelando(true)}>
              Cancelar venda
            </Button>
          )}
        </div>
      )}
      >
      {venda.status === "Cancelada" && (
        <p className="rounded-padrao bg-fundo-suave px-3 py-2 text-sm">
          Cancelada{venda.canceladaEm ? ` em ${formatarData(venda.canceladaEm)}` : ""}: {venda.motivoDoCancelamento}
        </p>
      )}

      <ul aria-label="Peças da venda" className="flex flex-col gap-2">
        {venda.itens.map((i) => (
          <ItemDaConsulta key={i.id} imagemUrl={i.imagemUrl} produtoId={i.produtoId ?? undefined} nome={i.produto} referencia={i.referencia} tamanho={i.tamanho} selos={Number(i.devolvida) > 0 && <Selo tom="alerta">{Number(i.devolvida)} devolvida(s)</Selo>}>
            <ValorDoItem rotulo="Qtd.">{Number(i.quantidade)}</ValorDoItem>
            <ValorDoItem rotulo="Preço">{emReais(i.precoUnitario)}</ValorDoItem>
            <ValorDoItem rotulo="Desconto">{Number(i.desconto) > 0 ? emReais(i.desconto) : "—"}</ValorDoItem>
            <ValorDoItem rotulo="Total">{emReais(i.total)}</ValorDoItem>
          </ItemDaConsulta>
        ))}
      </ul>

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
      </TelaDeConsulta>
      <DevolverVenda
        venda={devolvendo ? venda : null}
        aoFechar={() => setDevolvendo(false)}
        aoDevolvida={(atualizada) => {
          aoCancelada();
          setVenda(atualizada);
        }}
      />
    </>
  );
}
