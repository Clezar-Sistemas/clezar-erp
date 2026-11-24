import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { IconeFechar, IconeMais } from "@/shared/ui/icones";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
import { pagamentoEmBranco, restanteDosPagamentos, type BandeiraDeCartao, type MeioParaPdv, type PagamentoEmEdicao } from "./tipos";

const BANDEIRAS: { valor: BandeiraDeCartao; rotulo: string }[] = [
  { valor: "Qualquer", rotulo: "Qualquer / não informada" },
  { valor: "Visa", rotulo: "Visa" },
  { valor: "Mastercard", rotulo: "Mastercard" },
  { valor: "Elo", rotulo: "Elo" },
  { valor: "Hipercard", rotulo: "Hipercard" },
  { valor: "Amex", rotulo: "American Express" },
  { valor: "Outras", rotulo: "Outras" },
];

interface Props {
  total: number;
  pagamentos: PagamentoEmEdicao[];
  meios: MeioParaPdv[];
  aoMudar: (pagamentos: PagamentoEmEdicao[]) => void;
  /** O que faltar pagar não é erro: fica a receber (o acerto de ficha e a entrega de encomenda). */
  restanteFicaAReceber?: boolean;
  /** O documento repassa a taxa do cartão ao cliente quando o meio manda (a venda, o acerto de ficha e a entrega; o sinal da encomenda não). */
  repassaTaxa?: boolean;
}

const ehCartao = (m: MeioParaPdv | undefined) => m?.tipo === "CartaoDeCredito" || m?.tipo === "CartaoDeDebito";

/** Os pagamentos da venda: um ou mais meios, que precisam somar o total. "Falta" e "Sobra" mostram a conta; o novo pagamento já vem com o que falta. */
export function PagamentosDaVenda({ total, pagamentos, meios, aoMudar, restanteFicaAReceber = false, repassaTaxa = false }: Props) {
  const restante = restanteDosPagamentos(total, pagamentos);
  const opcoes = meios.filter((m) => m.ativo).map((m) => ({ valor: m.id, rotulo: m.nome }));

  function alterar(chave: string, mudanca: Partial<PagamentoEmEdicao>) {
    aoMudar(pagamentos.map((p) => (p.chave === chave ? { ...p, ...mudanca } : p)));
  }

  return (
    <section aria-label="Pagamentos" className="flex flex-col gap-2">
      {pagamentos.map((p, i) => {
        const meio = meios.find((m) => m.id === p.meioId);
        return (
          <div key={p.chave} className="grid grid-cols-[1fr_9rem_auto] items-end gap-2 sm:grid-cols-[1fr_9rem_5rem_11rem_auto]">
            <Combobox aria-label={`Meio do pagamento ${i + 1}`} valor={p.meioId} aoMudar={(meioId) => alterar(p.chave, { meioId, parcelas: "1" })} opcoes={opcoes} somenteDaLista vazioSemTexto placeholder="Meio de pagamento" />
            <CampoMoeda aria-label={`Valor do pagamento ${i + 1}`} valor={p.valor} aoMudar={(valor) => alterar(p.chave, { valor })} />
            {meio?.aceitaParcelas ? (
              <Input aria-label={`Parcelas do pagamento ${i + 1}`} inputMode="numeric" autoComplete="off" className="text-right tabular-nums" value={p.parcelas} onFocus={(e) => e.currentTarget.select()} onChange={(e) => alterar(p.chave, { parcelas: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
            ) : (
              <span className="hidden sm:block" />
            )}
            {ehCartao(meio) ? (
              <Combobox aria-label={`Bandeira do pagamento ${i + 1}`} valor={p.bandeira} aoMudar={(v) => alterar(p.chave, { bandeira: v as BandeiraDeCartao })} opcoes={BANDEIRAS.map((b) => ({ valor: b.valor, rotulo: b.rotulo }))} somenteDaLista />
            ) : (
              <span className="hidden sm:block" />
            )}
            <Button type="button" variante="fantasma" tamanho="pequeno" aria-label={`Remover o pagamento ${i + 1}`} onClick={() => aoMudar(pagamentos.filter((x) => x.chave !== p.chave))}>
              <IconeFechar className="size-4" />
            </Button>
          </div>
        );
      })}
      {repassaTaxa && pagamentos.some((p) => meios.find((m) => m.id === p.meioId)?.quemPagaATaxa === "Cliente" && ehCartao(meios.find((m) => m.id === p.meioId))) && (
        <p className="text-xs text-suave" role="note">
          Neste cartão a taxa fica por conta do cliente: o valor acima é o da venda, e o que ele passa na maquininha vem somado da taxa (aparece no resumo depois de registrar).
        </p>
      )}
      <div className="flex items-center justify-between">
        <Button type="button" variante="contorno" tamanho="pequeno" onClick={() => aoMudar([...pagamentos, pagamentoEmBranco(Math.max(restante, 0))])}>
          <IconeMais className="mr-1 size-4" /> Adicionar pagamento
        </Button>
        <p className={cn("text-sm tabular-nums", restante === 0 ? "text-sucesso" : restante > 0 && restanteFicaAReceber ? "text-suave" : "text-perigo")} role="status">
          {restante === 0 ? "Pago por inteiro" : restante > 0 ? (restanteFicaAReceber ? `Fica a receber ${formatarCentavos(restante)}` : `Falta ${formatarCentavos(restante)}`) : `Sobra ${formatarCentavos(-restante)}`}
        </p>
      </div>
    </section>
  );
}
