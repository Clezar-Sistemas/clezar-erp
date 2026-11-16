import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox, type OpcaoDaLista } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import { Campo } from "@/features/financeiro/titulos/Campo";
import { hojeEmTexto } from "@/features/financeiro/titulos/valores";
import { transferirEntreContas } from "./api";

interface Props {
  aberto: boolean;
  /** As contas ativas, para escolher a de origem e a de destino. */
  contas: OpcaoDaLista[];
  aoFechar: () => void;
  aoTransferido: () => void;
}

export function TransferirEntreContas(props: Props) {
  return props.aberto ? <Formulario {...props} /> : null;
}

function Formulario({ contas, aoFechar, aoTransferido }: Props) {
  const notificar = useNotificar();
  const [origem, setOrigem] = useState("");
  const [destino, setDestino] = useState("");
  const [data, setData] = useState(hojeEmTexto());
  const [valor, setValor] = useState(0);
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);

  const motivo = origem === "" ? "Escolha a conta de origem."
    : destino === "" ? "Escolha a conta de destino."
    : origem === destino ? "A origem e o destino precisam ser contas diferentes."
    : valor <= 0 ? "Informe o valor."
    : data === "" ? "Informe a data."
    : undefined;

  async function transferir() {
    if (motivo || salvando) return;
    setSalvando(true);
    try {
      const resultado = await transferirEntreContas({ contaDeOrigemId: origem, contaDeDestinoId: destino, data, valor: centavosParaDecimal(valor), observacao: observacao.trim() || null });
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: "Transferência lançada." });
        aoTransferido();
        aoFechar();
        return;
      }
      notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível transferir." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Transferir entre contas">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void transferir();
        }}
      >
        <Campo rotulo="Sai da conta">{(id) => <Combobox id={id} valor={origem} aoMudar={setOrigem} opcoes={contas} somenteDaLista placeholder="Escolha a conta" />}</Campo>
        <Campo rotulo="Entra na conta">{(id) => <Combobox id={id} valor={destino} aoMudar={setDestino} opcoes={contas} somenteDaLista placeholder="Escolha a conta" />}</Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Data">{(id) => <Input id={id} type="date" value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
          <Campo rotulo="Valor">{(id) => <CampoMoeda id={id} valor={valor} aoMudar={setValor} />}</Campo>
        </div>
        <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={100} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={salvando ? "Transferindo..." : motivo}>
            {salvando ? "Transferindo..." : "Transferir"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
