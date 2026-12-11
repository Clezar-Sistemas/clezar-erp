import { useEffect, useState } from "react";
import { EnviarPorWhatsapp } from "@/app/EnviarPorWhatsapp";
import { Button } from "@/shared/ui/button";
import { VerHistorico } from "@/app/VerHistorico";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Dialogo } from "@/shared/ui/Dialogo";
import { IconeCartao, IconeImprimir, IconeNota, IconeUsuario, IconeEsquerda } from "@/shared/ui/icones";
import { BlocoLateral, LinhaDoResumo } from "@/shared/pdv/TelaDeLancamento";
import { emReais } from "@/shared/relatorios/quadro";
import { useBloqueioDeNavegacao } from "@/app/navegacao";
import { CarregandoConsulta, TelaDeConsulta } from "@/shared/pdv/TelaDeConsulta";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarData } from "@/shared/lib/formatos";
import type { AcaoNoDetalhe } from "./acoes";
import { pedidoDaEncomenda } from "./pedido";
import { EditarEncomenda } from "./EditarEncomenda";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { cancelarEncomenda, iniciarProducao, obterEncomenda, type Encomenda, type StatusDaEncomenda } from "./api";
import { EntregarEncomenda } from "./EntregarEncomenda";
import { ItemDaConsultaDaEncomenda } from "./ItemDaConsultaDaEncomenda";
import { useProducaoDaEncomenda } from "./useProducaoDaEncomenda";
import { quandoSeEntrega, rotuloDoStatus } from "./valores";

const TOM_DO_STATUS: Record<StatusDaEncomenda, TomDoSelo> = { Aberta: "neutro", EmProducao: "alerta", Pronta: "sucesso", Entregue: "sucesso", Cancelada: "neutro" };
const ROTULO_DO_RECEBIVEL: Record<string, string> = { Aberto: "A receber", Parcial: "Parcial", Quitado: "Recebido", Cancelado: "Cancelado", Substituido: "Substituído" };

interface Props {
  /** A encomenda a mostrar; nulo mantém o diálogo fechado. */
  encomendaId: string | null;
  aoFechar: () => void;
  /** Depois de produzir, entregar ou cancelar: a lista se atualiza. */
  aoMudar: () => void;
  /** Já abre fazendo isto (veio do menu da lista). */
  acaoInicial?: AcaoNoDetalhe;
}

/** A encomenda por inteiro (itens, recebíveis e entregas) e as operações: produção, entrega, aviso por WhatsApp e cancelamento. */
export function DetalheDaEncomenda({ encomendaId, aoFechar, aoMudar, acaoInicial }: Props) {
  return (
    <Dialogo aberto={encomendaId !== null} aoFechar={aoFechar} titulo="Encomenda" telaCheia semCabecalho>
      {encomendaId && <ConteudoDaEncomenda key={encomendaId} encomendaId={encomendaId} aoFechar={aoFechar} aoMudar={aoMudar} acaoInicial={acaoInicial} />}
    </Dialogo>
  );
}

function ConteudoDaEncomenda({ encomendaId, aoFechar, aoMudar, acaoInicial }: { encomendaId: string; aoFechar: () => void; aoMudar: () => void; acaoInicial?: AcaoNoDetalhe }) {
  const notificar = useNotificar();
  const imprimir = useImprimirDocumento();
  const [encomenda, setEncomenda] = useState<Encomenda | null>(null);
  const [entregando, setEntregando] = useState(acaoInicial === "entregar");
  const [cancelando, setCancelando] = useState(acaoInicial === "cancelar");
  const [editando, setEditando] = useState(acaoInicial === "editar");
  const [motivo, setMotivo] = useState("");
  const [gerarEstoque, setGerarEstoque] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [avisando, setAvisando] = useState(acaoInicial === "avisar");

  const producao = useProducaoDaEncomenda(encomenda, (atualizada) => {
    aoMudar();
    setEncomenda(atualizada);
  });
  useBloqueioDeNavegacao(producao.digitando);

  function recarregar() {
    void obterEncomenda(encomendaId).then(({ registro }) => registro && setEncomenda(registro));
  }

  useEffect(() => {
    let atual = true;
    void obterEncomenda(encomendaId).then(({ registro }) => {
      if (!atual) return;
      if (registro) setEncomenda(registro);
      else {
        notificar({ tipo: "erro", texto: "Não foi possível abrir a encomenda." });
        aoFechar();
      }
    });
    return () => {
      atual = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encomendaId]);

  async function cancelar() {
    if (!encomenda || enviando) return;
    setEnviando(true);
    try {
      const resultado = await cancelarEncomenda(encomenda.id, motivo.trim(), gerarEstoque);
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} cancelada.` });
        aoMudar();
        setEncomenda(resultado.registro);
        setCancelando(false);
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível cancelar a encomenda." });
    } finally {
      setEnviando(false);
    }
  }

  async function colocarEmProducao() {
    if (!encomenda || enviando) return;
    setEnviando(true);
    try {
      const resultado = await iniciarProducao(encomenda.id);
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} em produção.` });
        aoMudar();
        setEncomenda(resultado.registro);
        return;
      }
      notificar({ tipo: "erro", texto: resultado.erro ?? "Não foi possível colocar em produção." });
    } finally {
      setEnviando(false);
    }
  }

  if (!encomenda) return <CarregandoConsulta rotulo="Carregando a encomenda" aoVoltar={aoFechar} />;

  const emAndamento = encomenda.status === "Aberta" || encomenda.status === "EmProducao" || encomenda.status === "Pronta";
  const temEntrega = encomenda.itens.some((i) => Number(i.entregue) > 0);
  const temPronta = encomenda.itens.some((i) => Number(i.disponivel) > 0);
  const temFabricado = encomenda.itens.some((i) => !i.doEstoque && Number(i.fabricada) > 0);
  const temProducao = encomenda.itens.some((i) => !i.doEstoque);
  const primeiroAProduzir = encomenda.itens.find((i) => !i.doEstoque)?.id;
  const pecas = encomenda.itens.reduce((soma, i) => soma + Number(i.solicitada), 0);
  const podeAvisar = (encomenda.status === "EmProducao" || encomenda.status === "Pronta") && temPronta;

  const lateral = (
    <>
      <BlocoLateral fixo titulo="Encomenda" icone={<IconeUsuario />}>
        <dl className="flex flex-col gap-1.5">
          <LinhaDoResumo rotulo="Cliente" valor={encomenda.cliente} />
          <LinhaDoResumo rotulo="Data do pedido" valor={formatarData(encomenda.dataDoPedido)} />
          <LinhaDoResumo rotulo="Entrega" valor={quandoSeEntrega(encomenda.previsaoDeEntrega, encomenda.horaDeEntrega)} />
        </dl>
        {encomenda.observacao && <p className="mt-2 text-sm text-suave">{encomenda.observacao}</p>}
      </BlocoLateral>
      <BlocoLateral titulo="Resumo" icone={<IconeNota />}>
        <dl className="flex flex-col gap-1.5">
          <LinhaDoResumo rotulo="Peças" valor={pecas} />
          <LinhaDoResumo rotulo="Já recebido" valor={emReais(encomenda.recebido)} />
          <LinhaDoResumo rotulo="Total da encomenda" valor={emReais(encomenda.total)} forte />
        </dl>
      </BlocoLateral>
      {encomenda.recebiveis.length > 0 && (
        <BlocoLateral titulo="Contas a receber" icone={<IconeCartao />}>
          <ul aria-label="Recebíveis" className="flex flex-col divide-y divide-borda text-sm">
            {encomenda.recebiveis.map((r) => (
              <li key={r.tituloId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {r.meio ?? "Restante"} · {r.referencia} · {r.status === "Quitado" ? "recebido" : `vence ${formatarData(r.vencimento)}`}
                </span>
                <span className="flex items-center gap-3 tabular-nums">
                  {emReais(r.valor)}
                  <Selo tom={r.status === "Quitado" ? "sucesso" : "neutro"}>{ROTULO_DO_RECEBIVEL[r.status] ?? r.status}</Selo>
                </span>
              </li>
            ))}
          </ul>
        </BlocoLateral>
      )}
    </>
  );

  return (
    <>
      <TelaDeConsulta
        titulo={`${encomenda.referencia} · ${encomenda.cliente}`}
        aoVoltar={aoFechar}
        subtitulo={<>
          Pedida em {formatarData(encomenda.dataDoPedido)} · entrega prevista para {quandoSeEntrega(encomenda.previsaoDeEntrega, encomenda.horaDeEntrega)}
        </>}
        selos={<>
          {encomenda.prazo === "Atrasada" && <Selo tom="perigo">Atrasada</Selo>}
          {encomenda.prazo === "Proxima" && <Selo tom="alerta">Perto do prazo</Selo>}
          <Selo tom={TOM_DO_STATUS[encomenda.status]}>{rotuloDoStatus(encomenda.status)}</Selo>
        </>}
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
          <p className="text-sm">O a receber é cancelado e o sinal recebido na hora é estornado. Se algo foi recebido depois (cartão conciliado, por exemplo), estorne a baixa antes.</p>
          {temFabricado && (
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1" checked={gerarEstoque} onChange={(e) => setGerarEstoque(e.target.checked)} />
              <span>
                <span className="font-medium">Dar entrada no estoque do que já foi fabricado</span>
                <span className="block text-suave">Sem marcar, as peças fabricadas são descartadas.</span>
              </span>
            </label>
          )}
          <Campo rotulo="Motivo do cancelamento">{(id) => <Input id={id} data-foco-inicial maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <div className="flex justify-end gap-3">
            <Button type="button" variante="fantasma" onClick={() => setCancelando(false)}>
              Voltar
            </Button>
            <Button type="submit" variante="perigo" motivoDesabilitado={enviando ? "Cancelando..." : motivo.trim().length < 3 ? "Explique o motivo do cancelamento." : undefined}>
              {enviando ? "Cancelando..." : "Cancelar encomenda"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap justify-end gap-3">
          <VerHistorico entidade="Encomenda" id={encomenda.id} />
          <Button type="button" variante="contorno" motivoDesabilitado={emAndamento ? undefined : "Só se edita a encomenda em andamento."} onClick={() => setEditando(true)}>
            Editar
          </Button>
          {emAndamento && !temEntrega && (
            <Button type="button" variante="contorno" onClick={() => setCancelando(true)}>
              Cancelar encomenda
            </Button>
          )}
          {podeAvisar && (
            <Button type="button" variante="contorno" motivoDesabilitado={encomenda.clienteTelefone ? undefined : "O cliente não tem telefone cadastrado."} onClick={() => setAvisando(true)}>
              Avisar pelo WhatsApp
            </Button>
          )}
          {encomenda.status === "Aberta" && (
            <Button type="button" variante="contorno" motivoDesabilitado={enviando ? "Enviando..." : undefined} onClick={() => void colocarEmProducao()}>
              Colocar em produção
            </Button>
          )}
          {emAndamento && (
            <Button type="button" variante="contorno" motivoDesabilitado={!temProducao ? "Todas as peças saem do estoque: não há o que produzir." : producao.salvando ? "Registrando..." : producao.motivo} onClick={() => void producao.registrar()}>
              {producao.salvando ? "Registrando..." : "Registrar produção"}
            </Button>
          )}
          {emAndamento && (
            <Button type="button" motivoDesabilitado={temPronta ? undefined : "Ainda não há peça pronta para entregar."} onClick={() => setEntregando(true)}>
              Entregar
            </Button>
          )}
        </div>
      )}
        imprimir={{ aoClicar: () => void imprimir(pedidoDaEncomenda(encomenda)) }}
      >
      {encomenda.status === "Cancelada" && (
        <p className="rounded-padrao bg-fundo-suave px-3 py-2 text-sm">
          Cancelada{encomenda.canceladaEm ? ` em ${formatarData(encomenda.canceladaEm)}` : ""}: {encomenda.motivoDoCancelamento}
        </p>
      )}

      <ul aria-label="Peças da encomenda" className="flex flex-col gap-2">
        {encomenda.itens.map((i) => (
          <ItemDaConsultaDaEncomenda
            key={i.id}
            item={i}
            producao={emAndamento && !i.doEstoque ? { valor: producao.valor(i.id), focar: acaoInicial === "produzir" && i.id === primeiroAProduzir, aoMudar: (valor) => producao.mudar(i.id, valor) } : undefined}
          />
        ))}
      </ul>

      {encomenda.entregas.length > 0 && (
        <section aria-label="Entregas" className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">Entregas</h3>
          <ul className="flex flex-col divide-y divide-borda rounded-padrao border border-borda text-sm">
            {encomenda.entregas.map((v) => (
              <li key={v.vendaId} className="flex items-center justify-between gap-2 px-3 py-1.5">
                <span>
                  {formatarData(v.data)} · {Number(v.pecas)} {Number(v.pecas) === 1 ? "peça" : "peças"}
                </span>
                <span className="text-suave">
                  {v.vendaReferencia}
                  {v.cancelada ? " (cancelada)" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      </TelaDeConsulta>

      <EditarEncomenda
        encomenda={editando && emAndamento ? encomenda : null}
        aoFechar={() => setEditando(false)}
        aoAlterada={(atualizada) => {
          setEncomenda(atualizada);
          setEditando(false);
          aoMudar();
        }}
      />
      <EnviarPorWhatsapp
        aberto={avisando}
        itens={[]}
        clienteFixo={{ nome: encomenda.cliente, telefone: encomenda.clienteTelefone }}
        mensagemInicial={encomenda.mensagemParaOCliente}
        titulo="Avisar pelo WhatsApp"
        aoFechar={() => setAvisando(false)}
        aoEnviado={() => undefined}
      />
      <EntregarEncomenda
        encomenda={entregando ? encomenda : null}
        aoFechar={() => setEntregando(false)}
        aoEntregue={() => {
          aoMudar();
          recarregar();
        }}
      />
    </>
  );
}
