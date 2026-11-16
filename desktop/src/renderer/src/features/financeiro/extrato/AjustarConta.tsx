import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox, type OpcaoDaLista } from "@/shared/ui/combobox";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import { Campo } from "@/features/financeiro/titulos/Campo";
import { hojeEmTexto } from "@/features/financeiro/titulos/valores";
import { ajustarConta } from "./api";

interface Props {
  aberto: boolean;
  contas: OpcaoDaLista[];
  /** A conta já escolhida ao abrir (a do cartão de onde se clicou). */
  contaInicial?: string;
  aoFechar: () => void;
  aoAjustado: () => void;
}

export function AjustarConta(props: Props) {
  return props.aberto ? <Formulario {...props} /> : null;
}

/** O valor que o servidor recebe: o digitado é sempre positivo, e o sentido diz se soma (positivo) ou tira (negativo) do saldo. */
export function decimalDoAjuste(centavos: number, sentido: "entrada" | "saida"): string {
  return `${sentido === "saida" ? "-" : ""}${centavosParaDecimal(centavos)}`;
}

function Formulario({ contas, contaInicial = "", aoFechar, aoAjustado }: Props) {
  const notificar = useNotificar();
  const [contaId, setContaId] = useState(contaInicial);
  const [sentido, setSentido] = useState<"entrada" | "saida">("entrada");
  const [data, setData] = useState(hojeEmTexto());
  const [valor, setValor] = useState(0);
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);

  const motivoDeNaoAjustar = contaId === "" ? "Escolha a conta."
    : valor <= 0 ? "Informe o valor."
    : motivo.trim() === "" ? "Explique o motivo do ajuste."
    : data === "" ? "Informe a data."
    : undefined;

  async function ajustar() {
    if (motivoDeNaoAjustar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await ajustarConta({ contaBancariaId: contaId, data, valor: decimalDoAjuste(valor, sentido), motivo: motivo.trim() });
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: "Ajuste lançado." });
        aoAjustado();
        aoFechar();
        return;
      }
      notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível ajustar." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Ajustar saldo da conta">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void ajustar();
        }}
      >
        <Campo rotulo="Conta">{(id) => <Combobox id={id} valor={contaId} aoMudar={setContaId} opcoes={contas} somenteDaLista placeholder="Escolha a conta" />}</Campo>
        <div role="group" aria-label="Sentido do ajuste" className="flex items-center gap-2">
          {(
            [
              ["entrada", "Soma ao saldo"],
              ["saida", "Tira do saldo"],
            ] as const
          ).map(([valorDoSentido, rotulo]) => (
            <Button key={valorDoSentido} type="button" variante={sentido === valorDoSentido ? "primaria" : "fantasma"} aria-pressed={sentido === valorDoSentido} onClick={() => setSentido(valorDoSentido)}>
              {rotulo}
            </Button>
          ))}
          <DicaDeAjuda texto="Ajuste corrige o saldo de uma conta (diferença de caixa, tarifa não lançada). Não mexe em nenhum título: explique o motivo." />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Data">{(id) => <Input id={id} type="date" value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
          <Campo rotulo="Valor">{(id) => <CampoMoeda id={id} valor={valor} aoMudar={setValor} />}</Campo>
        </div>
        <Campo rotulo="Motivo">{(id) => <Input id={id} maxLength={150} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: diferença na contagem do caixa" />}</Campo>
        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={salvando ? "Lançando..." : motivoDeNaoAjustar}>
            {salvando ? "Lançando..." : "Ajustar"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
