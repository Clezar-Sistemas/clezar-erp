import { useMemo, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { Campo } from "@/shared/ui/Campo";
import { IconeFechar, IconeMais } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { cn } from "@/shared/lib/utils";
import { carregarOperadoras } from "@/features/financeiro/operadoras/api";
import { substituirTitulos, type ContaAReceber } from "./api";
import { centavosDoValor, devedorDoTitulo, dividirEmParcelas, hojeEmTexto, reais, type NovoDaSubstituicao } from "./valores";

interface Props {
  /** Os títulos escolhidos para trocar; nulo fecha o diálogo. */
  titulos: ContaAReceber[] | null;
  aoFechar: () => void;
  /** Depois de substituir: a lista se atualiza e a seleção se limpa. */
  aoSubstituido: () => void;
}

/** Os campos só existem enquanto há títulos escolhidos: cada substituição começa do zero. */
export function SubstituirTitulos(props: Props) {
  return props.titulos ? <FormularioDaSubstituicao {...props} titulos={props.titulos} /> : null;
}

interface LinhaNova extends NovoDaSubstituicao {
  chave: string;
}

const nova = (n: NovoDaSubstituicao): LinhaNova => ({ ...n, chave: crypto.randomUUID() });

/**
 * Troca os títulos escolhidos (todos da mesma pessoa) por um ou mais títulos novos. Os trocados ficam como Substituído, sem baixa nem lançamento
 * no extrato. Se os novos somam mais que o saldo, a diferença é juros; se somam menos, é desconto. Com uma operadora escolhida, ela passa a dever
 * os títulos novos (o cliente deixa de dever).
 */
function FormularioDaSubstituicao({ titulos, aoFechar, aoSubstituido }: Props & { titulos: ContaAReceber[] }) {
  const notificar = useNotificar();
  const saldo = titulos.reduce((soma, t) => soma + centavosDoValor(t.saldo), 0);
  const primeiroVencimento = useMemo(() => [...titulos].map((t) => t.vencimento).sort()[0]!, [titulos]);
  const [linhas, setLinhas] = useState<LinhaNova[]>(() => [nova({ valor: saldo, vencimento: primeiroVencimento })]);
  const [operadoraId, setOperadoraId] = useState("");
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const operadoras = useOpcoesDoCadastro(carregarOperadoras, "", null, "financeiro/operadoras", "as operadoras");

  const totalNovo = linhas.reduce((soma, l) => soma + l.valor, 0);
  const diferenca = totalNovo - saldo;
  const mesmaPessoa = new Set(titulos.map(devedorDoTitulo)).size === 1;
  const pessoa = titulos[0]!.pessoa;

  const motivoDeNaoSubstituir = !mesmaPessoa ? "Os títulos escolhidos precisam ser da mesma pessoa."
    : linhas.length === 0 ? "Informe pelo menos um título novo."
    : linhas.some((l) => l.valor <= 0) ? "Todo título novo precisa de valor maior que zero."
    : linhas.some((l) => l.vencimento === "") ? "Informe o vencimento de todos os títulos novos."
    : undefined;

  /** Divide o saldo em n títulos iguais, mês a mês a partir do primeiro vencimento que está na tela. */
  function dividir(n: number) {
    setLinhas(dividirEmParcelas(saldo, n, linhas[0]?.vencimento || primeiroVencimento).map(nova));
  }

  async function substituir() {
    if (motivoDeNaoSubstituir || salvando) return;
    setSalvando(true);
    try {
      const resultado = await substituirTitulos({
        data: hojeEmTexto(),
        titulosIds: titulos.map((t) => t.id),
        novos: linhas.map((l) => ({ valor: centavosParaDecimal(l.valor), vencimento: l.vencimento, descricao: null })),
        operadoraId: operadoraId === "" ? null : operadoraId,
        observacao: observacao.trim() || null,
      });
      if (!resultado.ok) {
        notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível substituir os títulos." });
        return;
      }
      notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia}: ${titulos.length} título(s) trocado(s) por ${linhas.length}.` });
      aoSubstituido();
      aoFechar();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Substituir títulos" largura="max-w-2xl">
      <form
        className="flex flex-col gap-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void substituir();
        }}
      >
        <section aria-label="Títulos atuais" className="flex flex-col gap-2 rounded-2xl bg-fundo-suave p-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate font-medium">{mesmaPessoa ? pessoa : "Pessoas diferentes"}</span>
            <strong className="text-xl tabular-nums">{reais(saldo / 100)}</strong>
          </div>
          <ul className="flex max-h-28 flex-wrap gap-1.5 overflow-auto text-xs">
            {titulos.map((t) => (
              <li key={t.id} className="inline-flex items-center gap-1.5 rounded-full border border-borda bg-cartao px-2.5 py-1" title={`Vence em ${formatarData(t.vencimento)}`}>
                <span className="text-suave">{t.referencia}</span>
                <span className="tabular-nums">{reais(t.saldo)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Novos títulos" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium">Novos títulos</h3>
            <div role="group" aria-label="Dividir em" className="flex gap-1">
              {[1, 2, 3, 4, 6, 12].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={linhas.length === n}
                  className="h-8 min-w-10 cursor-pointer rounded-full px-2.5 text-sm tabular-nums text-suave transition-colors hover:bg-realce hover:text-texto aria-pressed:bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] aria-pressed:font-medium aria-pressed:text-tinta"
                  onClick={() => dividir(n)}
                >
                  {n}x
                </button>
              ))}
            </div>
          </div>
          <div aria-hidden="true" className="grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem] gap-2 text-xs text-suave">
            <span />
            <span>Valor</span>
            <span>Vencimento</span>
          </div>
          <ul className="flex max-h-64 flex-col gap-2 overflow-auto">
            {linhas.map((l, i) => (
              <li key={l.chave} className="surgir grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem] items-center gap-2">
                <span className="text-sm tabular-nums text-suave">{i + 1}</span>
                <CampoMoeda aria-label={`Valor do título novo ${i + 1}`} valor={l.valor} aoMudar={(valor) => setLinhas((c) => c.map((x) => (x.chave === l.chave ? { ...x, valor } : x)))} />
                <Input type="date" aria-label={`Vencimento do título novo ${i + 1}`} value={l.vencimento} onChange={(e) => setLinhas((c) => c.map((x) => (x.chave === l.chave ? { ...x, vencimento: e.target.value } : x)))} />
                {linhas.length > 1 ? (
                  <Button type="button" variante="fantasma" className="size-10 px-0 text-suave" aria-label={`Remover o título novo ${i + 1}`} title="Remover" onClick={() => setLinhas((c) => c.filter((x) => x.chave !== l.chave))}>
                    <IconeFechar className="size-4" />
                  </Button>
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ul>
          <Button type="button" variante="fantasma" tamanho="pequeno" className="gap-1.5 self-start text-tinta" onClick={() => setLinhas((c) => [...c, nova({ valor: 0, vencimento: c[c.length - 1]?.vencimento ?? primeiroVencimento })])}>
            <IconeMais className="size-4" />
            Adicionar
          </Button>
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Cobrar de" ajuda="Com uma operadora, ela passa a dever os novos títulos no lugar do cliente.">
            {(id) => <Combobox id={id} valor={operadoraId} aoMudar={setOperadoraId} opcoes={[{ valor: "", rotulo: pessoa }, ...operadoras.opcoes]} somenteDaLista vazioSemTexto={false} />}
          </Campo>
          <Campo rotulo="Observação">{(id) => <Input id={id} maxLength={500} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borda pt-4">
          <p className="flex items-baseline gap-2 text-sm" aria-live="polite">
            <span className="text-suave">Total</span>
            <strong className="text-lg tabular-nums">{reais(totalNovo / 100)}</strong>
            {diferenca !== 0 && (
              <span className={cn("rounded-full bg-fundo-suave px-2.5 py-0.5 text-xs font-medium tabular-nums", diferenca > 0 ? "text-alerta" : "text-sucesso")}>
                {diferenca > 0 ? `Juros ${reais(diferenca / 100)}` : `Desconto ${reais(-diferenca / 100)}`}
              </span>
            )}
          </p>
          <div className="flex gap-3">
            <Button type="button" variante="fantasma" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button type="submit" lado="acima" dica="fim" motivoDesabilitado={salvando ? "Substituindo..." : motivoDeNaoSubstituir}>
              {salvando ? "Substituindo..." : "Substituir"}
            </Button>
          </div>
        </div>
      </form>
    </Dialogo>
  );
}
