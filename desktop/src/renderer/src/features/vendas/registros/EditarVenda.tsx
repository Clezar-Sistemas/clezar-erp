import { useEffect, useState, type FormEvent } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoDePessoa } from "@/shared/form/CampoDePessoa";
import { carregarClientesParaEdicao, editarVenda, type Venda } from "./api";

/**
 * O que se muda numa venda aberta: cliente, data e observação (o que não move peça nem dinheiro), como campos no resumo da própria tela.
 * Para o resto, cancela e refaz.
 */
export function EditarVenda({ venda, aoAlterada, aoMudarAlterado }: { venda: Venda; aoAlterada: (v: Venda) => void; aoMudarAlterado: (alterado: boolean) => void }) {
  const notificar = useNotificar();
  const [clienteId, setClienteId] = useState(venda.clienteId ?? "");
  const [data, setData] = useState(venda.data);
  const [observacao, setObservacao] = useState(venda.observacao ?? "");
  const [salvando, setSalvando] = useState(false);
  const mudaCliente = venda.origem === "Balcao" || venda.origem === "WhatsApp";
  const alterado = clienteId !== (venda.clienteId ?? "") || data !== venda.data || observacao !== (venda.observacao ?? "");
  useEffect(() => {
    aoMudarAlterado(alterado);
    return () => aoMudarAlterado(false);
  }, [alterado, aoMudarAlterado]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || !alterado || data === "") return;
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
      {mudaCliente ? (
        <CampoDePessoa rotulo="Cliente" valor={clienteId} nomeAtual={venda.pessoa} raiz="pessoas/clientes" semPessoa="Consumidor final" carregar={carregarClientesParaEdicao} aoMudar={setClienteId} />
      ) : (
        <p className="text-sm">{venda.pessoa} (venda de ficha ou encomenda: quem comprou é quem está no documento)</p>
      )}
      <Campo rotulo="Data da venda">{(id) => <CampoDeData id={id} value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
      <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
      <Button type="submit" ocupado={salvando} motivoDesabilitado={data === "" ? "Informe a data." : alterado ? undefined : "Nada foi alterado."}>
        {salvando ? "Salvando..." : "Salvar alterações"}
      </Button>
    </form>
  );
}
