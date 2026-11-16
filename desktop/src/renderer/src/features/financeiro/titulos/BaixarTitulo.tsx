import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { carregarContasBancarias } from "@/features/financeiro/contas/api";
import { carregarMeios } from "@/features/financeiro/meios/api";
import { baixarTitulo, carregarBaixas, type Baixa, type ContaAPagar, type ContaAReceber, type LadoDoTitulo } from "./api";
import { Campo } from "./Campo";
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

  const contas = useOpcoesDoCadastro(carregarContasBancarias, "", null, "financeiro/contas", "as contas");
  const meios = useOpcoesDoCadastro(carregarMeios, "", null, "financeiro/meios-de-pagamento", "os meios de pagamento");

  useEffect(() => {
    let atual = true;
    void carregarBaixas(lado, titulo.id).then((b) => atual && setBaixas(b ?? []));
    return () => {
      atual = false;
    };
  }, [lado, titulo.id]);

  const taxaPrevista = !receber ? 0 : taxa ?? taxaPeloPercentual(valor, (titulo as ContaAReceber).taxaPercentual);
  const movimentado = valorMovimentado({ valor, juros, multa, desconto, taxa: taxaPrevista });
  const motivoDeNaoBaixar = valor <= 0 ? "Informe o valor."
    : valor > saldo ? `O valor passa do saldo (${reais(titulo.saldo)}).`
    : contaId === "" ? "Escolha a conta."
    : data === "" ? "Informe a data."
    : undefined;

  async function baixar() {
    if (motivoDeNaoBaixar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await baixarTitulo(lado, titulo.id, {
        data,
        valor: centavosParaDecimal(valor),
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
              </tr>
            </thead>
            <tbody>
              {baixas.map((b) => (
                <tr key={b.id} className="border-t border-borda">
                  <td className="py-1">{formatarData(b.data)}</td>
                  <td className="py-1">{b.conta}</td>
                  <td className="py-1 text-right tabular-nums">{reais(b.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Data">{(id) => <Input id={id} type="date" data-foco-inicial value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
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
            {(id) => <Combobox id={id} valor={contaId} aoMudar={setContaId} opcoes={contas.opcoes} somenteDaLista placeholder="Escolha a conta" />}
          </Campo>
          <Campo rotulo="Meio (opcional)">
            {(id) => <Combobox id={id} valor={meioId} aoMudar={setMeioId} opcoes={[{ valor: "", rotulo: "Não informado" }, ...meios.opcoes]} somenteDaLista />}
          </Campo>
        </div>

        <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={500} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>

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
    </Dialogo>
  );
}
