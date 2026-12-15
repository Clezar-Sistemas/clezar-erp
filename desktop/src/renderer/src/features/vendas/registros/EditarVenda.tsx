import { useState, type FormEvent } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoDePessoa } from "@/shared/form/CampoDePessoa";
import { carregarClientesParaEdicao, editarVenda, type Venda } from "./api";

interface Props {
  /** A venda a corrigir; nulo mantém o diálogo fechado. */
  venda: Venda | null;
  aoFechar: () => void;
  aoAlterada: (venda: Venda) => void;
}

/** Cliente, data e observação: o que não move peça nem dinheiro. Para o resto, cancela e refaz. */
export function EditarVenda({ venda, aoFechar, aoAlterada }: Props) {
  return (
    <Dialogo aberto={venda !== null} aoFechar={aoFechar} titulo={`Editar ${venda?.referencia ?? "venda"}`}>
      {venda && <Formulario key={venda.id} venda={venda} aoFechar={aoFechar} aoAlterada={aoAlterada} />}
    </Dialogo>
  );
}

function Formulario({ venda, aoFechar, aoAlterada }: { venda: Venda; aoFechar: () => void; aoAlterada: (v: Venda) => void }) {
  const notificar = useNotificar();
  const [clienteId, setClienteId] = useState(venda.clienteId ?? "");
  const [data, setData] = useState(venda.data);
  const [observacao, setObservacao] = useState(venda.observacao ?? "");
  const [salvando, setSalvando] = useState(false);
  const mudaCliente = venda.origem === "Balcao" || venda.origem === "WhatsApp";

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || data === "") return;
    setSalvando(true);
    try {
      const resultado = await editarVenda(venda.id, { clienteId: mudaCliente ? clienteId || null : venda.clienteId, data, observacao: observacao.trim() || null, versao: venda.versao });
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} alterada.` });
        aoAlterada(resultado.registro);
      } else notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível salvar a venda." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form className="flex flex-col gap-3" noValidate onSubmit={(e) => void salvar(e)}>
      <p className="text-sm text-suave">Peças e pagamentos não se editam: cancele e refaça, ou use a troca. O dinheiro que já entrou continua no dia em que entrou.</p>
      {mudaCliente ? (
        <CampoDePessoa rotulo="Cliente" valor={clienteId} nomeAtual={venda.pessoa} raiz="pessoas/clientes" semPessoa="Consumidor final" carregar={carregarClientesParaEdicao} aoMudar={setClienteId} />
      ) : (
        <p className="text-sm">{venda.pessoa} (venda de ficha ou encomenda: quem comprou é quem está no documento)</p>
      )}
      <Campo rotulo="Data da venda">{(id) => <CampoDeData id={id} value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
      <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
      <div className="flex justify-end gap-3">
        <Button type="button" variante="fantasma" onClick={aoFechar}>
          Voltar
        </Button>
        <Button type="submit" ocupado={salvando} motivoDesabilitado={data === "" ? "Informe a data." : undefined}>
          {salvando ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
