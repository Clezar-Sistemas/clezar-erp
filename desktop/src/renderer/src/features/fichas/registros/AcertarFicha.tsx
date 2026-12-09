import { useMemo, useState } from "react";
import { hojeEmTexto } from "@/shared/lib/datas";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import { PagamentosDaVenda } from "@/shared/pdv/PagamentosDaVenda";
import { pagamentoEmBranco, restanteDosPagamentos, type PagamentoEmEdicao, motivoDosMeios } from "@/shared/pdv/tipos";
import { cn } from "@/shared/lib/utils";
import { acertarFicha, buscarProdutosParaFicha, carregarMeiosParaFicha, type Ficha, type ResultadoDoAcerto } from "./api";
import { CarrinhoDaFicha } from "./CarrinhoDaFicha";
import { adicionarAFicha, comissaoDoTexto, montarPedidoDeAcerto, quantidadeDoAcerto, resumoDoAcerto, sobraDoItem, type LinhaDaFicha, type LinhaDoAcerto } from "./valores";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";

interface Props {
  ficha: Ficha | null;
  aoFechar: () => void;
  /** Depois de acertar: a ficha e a lista se atualizam. */
  aoAcertada: (resultado: ResultadoDoAcerto) => void;
}

/** Os campos só existem enquanto o diálogo está aberto: cada abertura começa do zero. */
export function AcertarFicha(props: Props) {
  return props.ficha ? <FormularioDoAcerto {...props} ficha={props.ficha} /> : null;
}

function FormularioDoAcerto({ ficha, aoFechar, aoAcertada }: Props & { ficha: Ficha }) {
  const notificar = useNotificar();
  const itens = ficha.itens.filter((i) => Number(i.saldo) > 0);
  const [data, setData] = useState(hojeEmTexto());
  const [linhas, setLinhas] = useState<LinhaDoAcerto[]>(() => itens.map((i) => ({ itemDeFichaId: i.id, vendida: "", devolvida: "" })));
  const [pagamentos, setPagamentos] = useState<PagamentoEmEdicao[]>([]);
  const [vencimento, setVencimento] = useState("");
  const [observacao, setObservacao] = useState("");
  const [manter, setManter] = useState(false);
  const [prazoNova, setPrazoNova] = useState("");
  const [comissaoNova, setComissaoNova] = useState("");
  const [novos, setNovos] = useState<LinhaDaFicha[]>([]);
  const [salvando, setSalvando] = useState(false);

  const meios = useOpcoesDoCadastro(carregarMeiosParaFicha, "", null, "financeiro/meios-de-pagamento", "os meios de pagamento");
  const meiosRegistrados = meios.registros ?? [];
  const meiosComParcelas = useMemo(() => new Set(meiosRegistrados.filter((m) => m.aceitaParcelas).map((m) => m.id)), [meiosRegistrados]);
  const meiosDeCartao = useMemo(() => new Set(meiosRegistrados.filter((m) => m.tipo === "CartaoDeCredito" || m.tipo === "CartaoDeDebito").map((m) => m.id)), [meiosRegistrados]);

  const resumo = useMemo(() => resumoDoAcerto(ficha, linhas), [ficha, linhas]);
  const restante = restanteDosPagamentos(resumo.total, pagamentos);
  const linhaDe = (id: string) => linhas.find((l) => l.itemDeFichaId === id)!;

  function alterar(id: string, campo: "vendida" | "devolvida", valor: string) {
    setLinhas((atual) => atual.map((l) => (l.itemDeFichaId === id ? { ...l, [campo]: valor.replace(/\D/g, "").slice(0, 5) } : l)));
  }

  const confuso = itens.some((i) => Number.isNaN(quantidadeDoAcerto(linhaDe(i.id).vendida)) || Number.isNaN(quantidadeDoAcerto(linhaDe(i.id).devolvida)));
  const passaDoSaldo = itens.some((i) => Number.isNaN(sobraDoItem(i, linhaDe(i.id))));
  const motivoDeNaoAcertar = data === "" ? "Informe a data do acerto."
    : data > hojeEmTexto() ? "A data do acerto não pode ser no futuro."
    : confuso ? "Confira as quantidades."
    : passaDoSaldo ? "Vendida mais devolvida passa do que está com o revendedor."
    : resumo.vendidas === 0 && resumo.devolvidas === 0 && !manter ? "Informe o que foi vendido ou devolvido."
    : pagamentos.some((p) => p.meioId === "") ? "Escolha o meio de cada pagamento."
    : motivoDosMeios(pagamentos, meiosRegistrados) ? motivoDosMeios(pagamentos, meiosRegistrados)
    : pagamentos.some((p) => p.valor <= 0) ? "Há pagamento sem valor."
    : restante < 0 ? "Os pagamentos passam do total da venda."
    : resumo.vendidas > 0 && restante > 0 && vencimento === "" ? "Informe até quando o restante será pago."
    : manter && Number.isNaN(comissaoDoTexto(comissaoNova)) ? "A comissão da nova ficha vai de 0 a 100%."
    : manter && resumo.mantidas === 0 && novos.length === 0 ? "A nova ficha ficaria sem peça: não sobra saldo nem há item novo."
    : undefined;

  async function acertar() {
    if (motivoDeNaoAcertar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await acertarFicha(
        ficha.id,
        montarPedidoDeAcerto({
          data,
          linhas,
          pagamentos: resumo.vendidas > 0 ? pagamentos : [],
          vencimentoDoRestante: resumo.vendidas > 0 && restante > 0 ? vencimento : "",
          meiosComParcelas,
          meiosDeCartao,
          observacao,
          novaFicha: manter ? { prazoDeAcerto: prazoNova, comissao: comissaoNova, carrinho: novos } : null,
        }),
      );
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `Acerto da ${ficha.referencia} registrado${resultado.registro.novaFichaId ? " e nova ficha aberta" : ""}.` });
        aoAcertada(resultado.registro);
        aoFechar();
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível registrar o acerto." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={`Acertar ${ficha.referencia}`} largura="max-w-4xl">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void acertar();
        }}
      >
        <p className="text-sm text-suave">
          {ficha.revendedor} · comissão de {String(Number(ficha.comissaoPercentual)).replace(".", ",")}% sobre o que vendeu. <DicaDeAjuda texto="Digite o que foi vendido e o que voltou; o que sobra continua com o revendedor." />
        </p>

        <div className="max-h-72 overflow-auto rounded-padrao border border-borda">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Itens da ficha para acertar</caption>
            <thead className="sticky top-0 bg-fundo text-left text-xs text-suave">
              <tr>
                <th scope="col" className="px-2 py-1.5 font-normal">Produto</th>
                <th scope="col" className="w-24 px-2 py-1.5 text-right font-normal">Com ele</th>
                <th scope="col" className="w-24 px-2 py-1.5 text-right font-normal">Vendeu</th>
                <th scope="col" className="w-24 px-2 py-1.5 text-right font-normal">Devolveu</th>
                <th scope="col" className="w-24 px-2 py-1.5 text-right font-normal">Fica</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => {
                const nome = `${i.referencia} ${i.tamanho}`;
                const linha = linhaDe(i.id);
                const sobra = sobraDoItem(i, linha);
                return (
                  <tr key={i.id} className="border-t border-borda">
                    <td className="px-2 py-1">
                      <span className="font-medium">{i.referencia}</span> · {i.produto} · <span className="font-medium">{i.tamanho}</span>
                    </td>
                    <td className="px-2 py-1 text-right tabular-nums">{Number(i.saldo)}</td>
                    <td className="px-1.5 py-1">
                      <Input aria-label={`Vendeu de ${nome}`} inputMode="numeric" autoComplete="off" className="text-right tabular-nums" value={linha.vendida} onFocus={(e) => e.currentTarget.select()} onChange={(e) => alterar(i.id, "vendida", e.target.value)} />
                    </td>
                    <td className="px-1.5 py-1">
                      <Input aria-label={`Devolveu de ${nome}`} inputMode="numeric" autoComplete="off" className="text-right tabular-nums" value={linha.devolvida} onFocus={(e) => e.currentTarget.select()} onChange={(e) => alterar(i.id, "devolvida", e.target.value)} />
                    </td>
                    <td className={cn("px-2 py-1 text-right tabular-nums", Number.isNaN(sobra) && "text-perigo")}>{Number.isNaN(sobra) ? "—" : sobra}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Campo rotulo="Data do acerto">{(id) => <CampoDeData id={id} max={hojeEmTexto()} value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
          <dl aria-label="Resumo do acerto" className="grid grid-cols-[auto_auto] gap-x-6 gap-y-0.5 text-sm tabular-nums sm:col-span-3 sm:ml-auto">
            <dt className="text-suave">Vendido ({resumo.vendidas} {resumo.vendidas === 1 ? "peça" : "peças"})</dt>
            <dd className="text-right">{formatarCentavos(resumo.bruto)}</dd>
            <dt className="text-suave">Comissão</dt>
            <dd className="text-right">-{formatarCentavos(resumo.comissao)}</dd>
            <dt className="font-medium">Total da venda</dt>
            <dd className="text-right font-semibold">{formatarCentavos(resumo.total)}</dd>
            <dt className="text-suave">Devolvido ao estoque</dt>
            <dd className="text-right">{resumo.devolvidas} {resumo.devolvidas === 1 ? "peça" : "peças"}</dd>
            <dt className="text-suave">Continua com o revendedor</dt>
            <dd className="text-right">{resumo.mantidas} {resumo.mantidas === 1 ? "peça" : "peças"}</dd>
          </dl>
        </div>

        {resumo.total > 0 && (
          <>
            <PagamentosDaVenda total={resumo.total} pagamentos={pagamentos} meios={meiosRegistrados} aoMudar={setPagamentos} restanteFicaAReceber repassaTaxa />
            {restante > 0 && (
              <Campo rotulo="O restante será pago até" className="flex max-w-xs flex-col gap-1.5">
                {(id) => <CampoDeData id={id} value={vencimento} onChange={(e) => setVencimento(e.target.value)} />}
              </Campo>
            )}
          </>
        )}

        <div className="flex items-center gap-1.5">
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={manter} onChange={(e) => setManter(e.target.checked)} />
            <span className="font-medium">Manter o saldo numa nova ficha</span>
          </label>
          <DicaDeAjuda texto="O que continua com o revendedor passa para uma ficha nova (sem mexer no estoque), e dá para mandar peças novas junto. A ficha atual fica finalizada." />
        </div>

        {manter && (
          <div className="flex flex-col gap-3 rounded-padrao border border-borda p-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Campo rotulo="Prazo de acerto da nova ficha (opcional)">{(id) => <CampoDeData id={id} value={prazoNova} onChange={(e) => setPrazoNova(e.target.value)} />}</Campo>
              <Campo rotulo="Comissão da nova ficha (%)" ajuda="Vazio mantém a atual.">
                {(id) => <Input id={id} inputMode="decimal" autoComplete="off" className="text-right tabular-nums" value={comissaoNova} onChange={(e) => setComissaoNova(e.target.value.replace(/[^\d,.]/g, "").slice(0, 6))} />}
              </Campo>
            </div>
            <BuscaDeProdutos tipoDePreco="Atacado" buscar={buscarProdutosParaFicha} aoAdicionar={(produto, quantidades) => setNovos((c) => adicionarAFicha(c, produto, quantidades))} />
            <CarrinhoDaFicha linhas={novos} aoMudar={setNovos} destacarSemSaldo vazio="Sem peças novas: a nova ficha leva só o saldo mantido." />
          </div>
        )}

        <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>

        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={salvando ? "Registrando..." : motivoDeNaoAcertar}>
            {salvando ? "Registrando..." : "Registrar acerto"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
