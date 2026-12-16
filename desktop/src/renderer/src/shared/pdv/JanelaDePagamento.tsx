import { useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { IconeConfirmar, IconeEsquerda, IconeFechar } from "@/shared/ui/icones";
import { IconeDoMeio } from "@/shared/ui/IconeDoMeio";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
import { BANDEIRAS, limitarParcelas, motivoDoMeioIndisponivel, type BandeiraDeCartao, type MeioParaPdv, type PagamentoEmEdicao } from "./tipos";

interface Props {
  total: number;
  /** Os pagamentos já lançados na tela; o que ainda não tem meio é ignorado. */
  pagamentos: PagamentoEmEdicao[];
  meios: MeioParaPdv[];
  /** Cada pagamento parcial entra na tela por aqui, para não se perder se a janela for fechada. */
  aoMudar: (pagamentos: PagamentoEmEdicao[]) => void;
  /** O último pagamento fechou o total: devolve a lista completa para registrar. */
  aoConcluir: (pagamentos: PagamentoEmEdicao[]) => void;
  aoFechar: () => void;
  salvando?: boolean;
  rotuloDoConcluir?: string;
  /**
   * "registrar": a janela da hora de registrar (valor menor que o total lança e volta à lista até fechar o total).
   * "lancar": adiciona ou corrige um pagamento na tela e fecha; o que falta continua falta (ou fica a receber).
   */
  modo?: "registrar" | "lancar";
  /** Chave do pagamento que está sendo corrigido: a janela abre direto no valor dele. */
  editar?: string;
  /** Texto do que sobra sem pagar, no modo "lancar" (ex.: "fica a receber"); padrão: "falta". */
  restanteFicaAReceber?: boolean;
  /** Quando o pagamento é opcional: o botão que segue sem informar nenhum. */
  semPagamento?: { rotulo: string; aoEscolher: () => void };
}

const ehCartao = (m: MeioParaPdv | undefined) => m?.tipo === "CartaoDeCredito" || m?.tipo === "CartaoDeDebito";

/**
 * Pagar em duas etapas, uma coisa por vez: primeiro o meio (lista com ícones), depois o valor recebido, grande e já com o que falta.
 * Valor menor que o total lança um pagamento parcial e volta à lista para o próximo meio, até fechar o total.
 */
export function JanelaDePagamento({ total, pagamentos, meios, aoMudar, aoConcluir, aoFechar, salvando = false, rotuloDoConcluir = "Concluir venda", modo = "registrar", editar, restanteFicaAReceber = false, semPagamento }: Props) {
  const emEdicao = editar ? pagamentos.find((p) => p.chave === editar) : undefined;
  const lancados = pagamentos.filter((p) => p.meioId !== "" && p.chave !== editar);
  const soma = lancados.reduce((s, p) => s + p.valor, 0);
  // Na hora de registrar, se o que está lançado já cobre (ou passa) o total, recomeça: a janela é para completar o que falta.
  const [fechados, setFechados] = useState<PagamentoEmEdicao[]>(modo === "registrar" && total - soma <= 0 ? [] : lancados);
  const [etapa, setEtapa] = useState<"meio" | "valor">(emEdicao?.meioId ? "valor" : "meio");
  const [meioId, setMeioId] = useState(emEdicao?.meioId ?? "");
  const [valor, setValor] = useState((emEdicao?.valor ?? 0) + (emEdicao?.troco ?? 0));
  const [parcelas, setParcelas] = useState(emEdicao?.parcelas ?? "1");
  const [bandeira, setBandeira] = useState<BandeiraDeCartao>(emEdicao?.bandeira ?? "Qualquer");

  const restante = total - fechados.reduce((s, p) => s + p.valor, 0);
  const ativos = meios.filter((m) => m.ativo);
  const meio = meios.find((m) => m.id === meioId);
  // Em dinheiro se pode receber a mais: o pagamento vale o que falta e o resto é troco.
  const troco = meio?.tipo === "Dinheiro" && restante > 0 ? Math.max(valor - restante, 0) : 0;
  const aplicado = valor - troco;
  const completa = modo === "lancar" || aplicado === restante;
  const motivoDoValor = valor <= 0 ? "Informe o valor recebido." : aplicado > restante ? `O valor passa do que falta em ${formatarCentavos(aplicado - restante)}.` : undefined;

  function avancar() {
    if (!meio) return;
    setValor(Math.max(restante, 0));
    setParcelas("1");
    setBandeira("Qualquer");
    setEtapa("valor");
  }

  function lancar(e?: FormEvent) {
    e?.preventDefault();
    // O evento de envio sobe pela árvore do React, atravessando o portal, até o formulário da tela: sem isto, confirmar o pagamento registraria o documento.
    e?.stopPropagation();
    if (!meio || motivoDoValor || salvando) return;
    const novo = [...fechados, { chave: editar ?? crypto.randomUUID(), meioId: meio.id, valor: aplicado, parcelas: String(Math.max(Number(parcelas) || 1, 1)), bandeira, ...(troco > 0 ? { troco } : {}) }];
    if (modo === "registrar") aoMudar(novo);
    if (completa) {
      aoConcluir(novo);
      return;
    }
    setFechados(novo);
    setMeioId("");
    setEtapa("meio");
  }

  function remover(chave: string) {
    const novo = fechados.filter((p) => p.chave !== chave);
    setFechados(novo);
    aoMudar(novo);
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={etapa === "meio" ? "Meio de pagamento" : "Valor recebido"} largura="max-w-md">
      {/* Altura fixa nas duas etapas: nada muda de tamanho nem de lugar ao escolher, avançar ou voltar. */}
      {etapa === "meio" ? (
        <div className="flex h-[32rem] max-h-[calc(100vh-10rem)] flex-col gap-4">
          <p className="text-center text-sm text-suave">
            {fechados.length === 0 ? "Total" : "Falta"} <strong className="text-base text-texto tabular-nums">{formatarCentavos(Math.max(fechados.length === 0 ? total : restante, 0))}</strong>
          </p>
          {fechados.length > 0 && (
            <ul aria-label="Pagamentos lançados" className="flex flex-wrap justify-center gap-1.5">
              {fechados.map((p) => (
                <li key={p.chave} className="inline-flex items-center gap-1.5 rounded-full border border-borda bg-realce py-1 pl-3 pr-1 text-xs tabular-nums">
                  {meios.find((m) => m.id === p.meioId)?.nome} {formatarCentavos(p.valor)}
                  <button type="button" aria-label={`Remover o pagamento de ${formatarCentavos(p.valor)}`} className="inline-flex size-5 items-center justify-center rounded-full text-suave hover:bg-borda hover:text-texto" onClick={() => remover(p.chave)}>
                    <IconeFechar className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div role="radiogroup" aria-label="Meio de pagamento" className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-xl border border-borda">
            {ativos.map((m) => {
              const escolhido = m.id === meioId;
              const indisponivel = motivoDoMeioIndisponivel(m);
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={escolhido}
                  disabled={!!indisponivel}
                  data-foco-inicial={m === ativos[0] ? "" : undefined}
                  className={cn("flex w-full cursor-pointer items-center gap-3 border-b border-borda px-4 py-3 text-left text-sm transition-colors last:border-b-0 disabled:cursor-not-allowed disabled:opacity-60", escolhido ? "bg-[color-mix(in_oklab,var(--primaria)_10%,transparent)] font-semibold" : "hover:bg-realce")}
                  onClick={() => setMeioId(m.id)}
                  onDoubleClick={() => {
                    if (indisponivel) return;
                    setMeioId(m.id);
                    setValor(Math.max(restante, 0));
                    setParcelas("1");
                    setBandeira("Qualquer");
                    setEtapa("valor");
                  }}
                >
                  <IconeDoMeio tipo={m.tipo} className="size-7 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    {m.nome}
                    {indisponivel && <span className="text-xs font-normal text-perigo">{indisponivel}</span>}
                  </span>
                  {escolhido && <IconeConfirmar className="size-5 text-primaria" />}
                </button>
              );
            })}
            {ativos.length === 0 && <p className="px-4 py-6 text-center text-sm text-suave">Nenhum meio de pagamento ativo. Cadastre um em Financeiro.</p>}
          </div>
          <Button type="button" className="h-12 w-full rounded-xl text-sm font-semibold uppercase tracking-wide" disabled={!meio} onClick={avancar}>
            Avançar para valor
          </Button>
          {semPagamento && (
            <Button type="button" variante="contorno" className="h-11 w-full rounded-xl" disabled={salvando} onClick={semPagamento.aoEscolher}>
              {semPagamento.rotulo}
            </Button>
          )}
        </div>
      ) : (
        <form className="flex h-[32rem] max-h-[calc(100vh-10rem)] flex-col items-center gap-4" noValidate onSubmit={lancar}>
          <Button type="button" variante="fantasma" tamanho="pequeno" className="gap-1.5 self-start" onClick={() => setEtapa("meio")}>
            <IconeEsquerda className="size-4" />
            Trocar meio
          </Button>
          <p className="text-sm text-suave">
            {fechados.length === 0 ? "Total" : "Falta"}: <strong className="text-base text-texto tabular-nums">{formatarCentavos(Math.max(restante, 0))}</strong>
          </p>
          <span aria-hidden="true" className="inline-flex size-20 items-center justify-center rounded-3xl bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] text-tinta">
            {meio && <IconeDoMeio tipo={meio.tipo} className="size-11" />}
          </span>
          <label className="flex w-full flex-col items-center gap-2 text-sm text-suave">
            Valor recebido em {meio?.nome}
            <CampoMoeda aria-label="Valor recebido" data-foco-inicial="" className="!text-center h-14 !text-3xl font-semibold" valor={valor} aoMudar={setValor} />
          </label>
          <div className="flex min-h-[7rem] w-full flex-col gap-2">
            {meio?.operadora && ehCartao(meio) && (
              <p className="text-center text-xs text-suave">
                Quem paga: <strong className="text-texto">{meio.operadora}</strong>
              </p>
            )}
            {meio?.aceitaParcelas && (
              <div className={cn("grid w-full gap-2", ehCartao(meio) ? "grid-cols-[6rem_1fr]" : "grid-cols-[6rem]")}>
                <label className="flex flex-col gap-1 text-xs text-suave">
                  Parcelas
                  <Input aria-label="Parcelas" inputMode="numeric" autoComplete="off" className="text-right tabular-nums" value={parcelas} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setParcelas(limitarParcelas(e.target.value))} />
                </label>
                {ehCartao(meio) && (
                  <label className="flex flex-col gap-1 text-xs text-suave">
                    Bandeira
                    <Combobox aria-label="Bandeira" valor={bandeira} aoMudar={(v) => setBandeira(v as BandeiraDeCartao)} opcoes={BANDEIRAS.map((b) => ({ valor: b.valor, rotulo: b.rotulo }))} somenteDaLista />
                  </label>
                )}
              </div>
            )}
            {meio?.aceitaParcelas && Number(parcelas) > 1 && valor > 0 && (
              <p className="text-xs tabular-nums text-suave">
                {Number(parcelas)}× de <strong className="text-texto">{formatarCentavos(Math.round(valor / Number(parcelas)))}</strong>
              </p>
            )}
          </div>
          <div className="mt-auto flex min-h-14 w-full items-center rounded-xl bg-realce px-4 py-2 text-sm text-suave">
            {motivoDoValor
              ? motivoDoValor
              : troco > 0
                ? <p className="w-full text-center text-base">Troco <strong className="text-xl text-texto tabular-nums">{formatarCentavos(troco)}</strong></p>
              : modo === "lancar"
                ? valor < restante ? `${restanteFicaAReceber ? "Fica a receber" : "Falta"} ${formatarCentavos(restante - valor)} do total.` : "Este pagamento fecha o total."
                : !completa
                  ? `Este pagamento não cobre tudo: depois dele você escolhe o meio de ${formatarCentavos(restante - valor)} que faltam.`
                  : fechados.length === 0
                    ? "Registre mais de um pagamento digitando um valor menor que o total."
                    : "Este pagamento fecha o total."}
          </div>
          <Button type="submit" className="h-12 w-full gap-2 rounded-xl text-sm font-semibold uppercase tracking-wide [&_svg]:size-5" disabled={salvando || !!motivoDoValor}>
            <IconeConfirmar />
            {salvando ? "Registrando..." : completa ? (editar && modo === "lancar" ? "Salvar pagamento" : rotuloDoConcluir) : "Lançar e escolher o próximo"}
          </Button>
        </form>
      )}
    </Dialogo>
  );
}
