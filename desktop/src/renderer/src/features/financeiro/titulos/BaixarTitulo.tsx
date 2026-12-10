import { useEffect, useState } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { cn } from "@/shared/lib/utils";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { carregarContasBancarias } from "@/features/financeiro/contas/api";
import { carregarMeios } from "@/features/financeiro/meios/api";
import { baixarTitulo, carregarBaixas, estornarBaixa, type Baixa, type ContaAPagar, type ContaAReceber, type LadoDoTitulo } from "./api";
import { Campo } from "@/shared/ui/Campo";
import { centavosDoValor, hojeEmTexto, reais, taxaPeloPercentual, valorMovimentado } from "./valores";

type Titulo = ContaAReceber | ContaAPagar;

interface Props {
  lado: LadoDoTitulo;
  /** O título a baixar; nulo fecha o diálogo. */
  titulo: Titulo | null;
  aoFechar: () => void;
  /** Depois de baixar: a lista se atualiza. */
  aoBaixado: () => void;
}

/** Os campos só existem enquanto há um título: cada baixa começa do zero e só então busca as listas dos seletores. */
export function BaixarTitulo(props: Props) {
  return props.titulo ? <FormularioDaBaixa {...props} titulo={props.titulo} /> : null;
}

function FormularioDaBaixa({ lado, titulo, aoFechar, aoBaixado }: Props & { titulo: Titulo }) {
  const notificar = useNotificar();
  const receber = lado === "receber";
  const saldo = centavosDoValor(titulo.saldo);
  const [data, setData] = useState(hojeEmTexto());
  const [valor, setValor] = useState(saldo);
  const [juros, setJuros] = useState(0);
  const [multa, setMulta] = useState(0);
  const [desconto, setDesconto] = useState(0);
  // Sem taxa informada, o servidor usa a que copiou no título; aqui só se mostra a estimativa.
  const [taxa, setTaxa] = useState<number | null>(null);
  const [contaId, setContaId] = useState("");
  const [meioId, setMeioId] = useState("");
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [baixas, setBaixas] = useState<Baixa[] | null>(null);
  const [estornando, setEstornando] = useState<Baixa | null>(null);

  const contas = useOpcoesDoCadastro(carregarContasBancarias, "", null, "financeiro/contas", "as contas");
  const meios = useOpcoesDoCadastro(carregarMeios, "", null, "financeiro/meios-de-pagamento", "os meios de pagamento");

  useEffect(() => {
    let atual = true;
    void carregarBaixas(lado, titulo.id).then((b) => atual && setBaixas(b ?? []));
    return () => {
      atual = false;
    };
  }, [lado, titulo.id]);

  // Com o meio em dinheiro se pode entregar mais que o devido: abate o saldo e o resto é troco.
  const meio = meios.registros?.find((m) => m.id === meioId);
  const sobraEmDinheiro = receber && valor > saldo && meio?.tipo === "Dinheiro";
  const devido = saldo + juros + multa - desconto;
  const abatido = sobraEmDinheiro ? saldo : valor;
  const troco = sobraEmDinheiro ? Math.max(valor - devido, 0) : 0;
  const taxaPrevista = !receber ? 0 : taxa ?? taxaPeloPercentual(abatido, (titulo as ContaAReceber).taxaPercentual);
  const movimentado = valorMovimentado({ valor: abatido, juros, multa, desconto, taxa: taxaPrevista });
  const motivoDeNaoBaixar = valor <= 0 ? "Informe o valor."
    : abatido > saldo ? `O valor passa do saldo (${reais(titulo.saldo)}).${receber ? " Para dar troco, escolha o meio em dinheiro." : ""}`
    : sobraEmDinheiro && valor < devido ? `Para quitar com juros e multa são ${reais(devido / 100)}.`
    : contaId === "" ? "Escolha a conta."
    : data === "" ? "Informe a data."
    : undefined;

  async function baixar() {
    if (motivoDeNaoBaixar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await baixarTitulo(lado, titulo.id, {
        data,
        valor: centavosParaDecimal(abatido),
        ...(troco > 0 ? { troco: centavosParaDecimal(troco) } : {}),
        juros: centavosParaDecimal(juros),
        multa: centavosParaDecimal(multa),
        desconto: centavosParaDecimal(desconto),
        taxa: receber && taxa !== null ? centavosParaDecimal(taxa) : null,
        contaBancariaId: contaId,
        meioDePagamentoId: meioId || null,
        observacao: observacao.trim() || null,
      });
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: receber ? "Recebimento lançado." : "Pagamento lançado." });
        aoBaixado();
        aoFechar();
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível lançar a baixa." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={`${receber ? "Receber" : "Pagar"} · ${titulo.referencia}`} largura="max-w-xl">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void baixar();
        }}
      >
        <p className="text-sm text-suave">
          {titulo.descricao} · vence em {formatarData(titulo.vencimento)} · valor {reais(titulo.valor)} · <strong className="text-texto">saldo {reais(titulo.saldo)}</strong>
        </p>

        {baixas && baixas.length > 0 && (
          <table className="w-full text-sm" aria-label="Baixas já feitas">
            <thead>
              <tr className="text-left text-xs text-suave">
                <th className="py-1 font-medium">Data</th>
                <th className="py-1 font-medium">Conta</th>
                <th className="py-1 text-right font-medium">Valor</th>
                <th className="py-1" />
              </tr>
            </thead>
            <tbody>
              {baixas.map((b) => (
                <tr key={b.id} className="border-t border-borda">
                  <td className={cn("py-1", b.estornadaEm && "text-suave line-through")}>{formatarData(b.data)}</td>
                  <td className={cn("py-1", b.estornadaEm && "text-suave line-through")}>{b.conta}</td>
                  <td className={cn("py-1 text-right tabular-nums", b.estornadaEm && "text-suave line-through")}>{reais(b.valor)}
                    {Number(b.troco) > 0 && <span className="block text-xs text-suave">troco {reais(b.troco!)}</span>}
                  </td>
                  <td className="py-1 text-right">
                    {b.estornadaEm ? (
                      <span className="text-xs text-suave" title={b.motivoDoEstorno ?? undefined}>
                        Estornada em {formatarData(b.estornadaEm)}
                      </span>
                    ) : (
                      <Button type="button" tamanho="pequeno" variante="fantasma" aria-label={`Estornar a baixa de ${formatarData(b.data)}`} onClick={() => setEstornando(b)}>
                        Estornar
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Data">{(id) => <CampoDeData id={id} data-foco-inicial value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
          <Campo rotulo={receber ? "Valor recebido" : "Valor pago"}>{(id) => <CampoMoeda id={id} valor={valor} aoMudar={setValor} />}</Campo>
        </div>

        <div className={receber ? "grid grid-cols-4 gap-3" : "grid grid-cols-3 gap-3"}>
          <Campo rotulo="Juros">{(id) => <CampoMoeda id={id} valor={juros} aoMudar={setJuros} />}</Campo>
          <Campo rotulo="Multa">{(id) => <CampoMoeda id={id} valor={multa} aoMudar={setMulta} />}</Campo>
          <Campo rotulo="Desconto">{(id) => <CampoMoeda id={id} valor={desconto} aoMudar={setDesconto} />}</Campo>
          {receber && <Campo rotulo="Taxa da operadora">{(id) => <CampoMoeda id={id} valor={taxa ?? taxaPrevista} aoMudar={setTaxa} />}</Campo>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo={receber ? "Conta que recebe" : "Conta que paga"}>
            {(id) => <Combobox id={id} valor={contaId} aoMudar={setContaId} opcoes={contas.opcoes} somenteDaLista />}
          </Campo>
          <Campo rotulo="Meio (opcional)">
            {(id) => <Combobox id={id} valor={meioId} aoMudar={setMeioId} opcoes={[{ valor: "", rotulo: "Não informado" }, ...meios.opcoes]} somenteDaLista />}
          </Campo>
        </div>

        <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={500} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>

        {troco > 0 && (
          <p className="text-base" role="status">
            Troco: <strong className="tabular-nums">{reais(troco / 100)}</strong>
          </p>
        )}

        <p className="text-sm" aria-live="polite">
          {receber ? "Entra na conta" : "Sai da conta"}: <strong className="tabular-nums">{reais(movimentado / 100)}</strong>
          {receber && taxa === null && taxaPrevista > 0 && <span className="text-suave"> (já descontada a taxa do cartão, {reais(taxaPrevista / 100)})</span>}
        </p>

        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={salvando ? "Lançando..." : motivoDeNaoBaixar}>
            {salvando ? "Lançando..." : receber ? "Receber" : "Pagar"}
          </Button>
        </div>
      </form>
      <EstornarUmaBaixa
        key={estornando?.id ?? "nenhuma"}
        baixa={estornando}
        aoFechar={() => setEstornando(null)}
        aoConfirmar={async (motivo) => {
          const resultado = await estornarBaixa(lado, titulo.id, estornando!.id, motivo);
          if (!resultado.ok) {
            notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível estornar a baixa." });
            return;
          }
          notificar({ tipo: "sucesso", texto: "Baixa estornada." });
          aoBaixado();
          aoFechar();
        }}
      />
    </Dialogo>
  );
}

/** Pergunta o motivo antes de estornar: o estorno fica no histórico da baixa e no extrato da conta. */
function EstornarUmaBaixa({ baixa, aoFechar, aoConfirmar }: { baixa: Baixa | null; aoFechar: () => void; aoConfirmar: (motivo: string) => Promise<void> }) {
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const curto = motivo.trim().length < 3;

  async function confirmar() {
    if (curto || enviando) return;
    setEnviando(true);
    try {
      await aoConfirmar(motivo.trim());
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialogo aberto={baixa !== null} aoFechar={aoFechar} titulo="Estornar a baixa" largura="max-w-md">
      {baixa && (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void confirmar();
          }}
        >
          <p className="text-sm text-suave">
            A baixa de {reais(baixa.valor)} em {formatarData(baixa.data)} deixa de valer: o título volta a dever esse valor e a conta {baixa.conta} recebe o lançamento contrário. A baixa fica no histórico.
          </p>
          <Campo rotulo="Motivo">{(id) => <Input id={id} data-foco-inicial maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <div className="flex justify-end gap-3">
            <Button type="button" variante="fantasma" onClick={aoFechar}>
              Voltar
            </Button>
            <Button type="submit" variante="perigo" motivoDesabilitado={enviando ? "Estornando..." : curto ? "Explique o motivo do estorno." : undefined}>
              {enviando ? "Estornando..." : "Estornar baixa"}
            </Button>
          </div>
        </form>
      )}
    </Dialogo>
  );
}
