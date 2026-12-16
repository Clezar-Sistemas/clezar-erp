import { useEffect, useState, type FormEvent } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoDePessoa } from "@/shared/form/CampoDePessoa";
import { carregarClientesParaEdicao, editarEncomenda, type Encomenda } from "./api";

export function ClienteDaEncomenda({ encomenda, aoEscolher }: { encomenda: Encomenda; aoEscolher: (id: string | null) => void }) {
  const [id, setId] = useState(encomenda.clienteId);
  return (
    <CampoDePessoa
      rotulo="Cliente"
      valor={id}
      nomeAtual={encomenda.cliente}
      raiz="pessoas/clientes"
      carregar={carregarClientesParaEdicao}
      aoMudar={(novo) => {
        setId(novo);
        aoEscolher(novo || null);
      }}
    />
  );
}

/** Depois de uma entrega só a previsão e a observação mudam: entram como campos no resumo da própria tela. */
export function PrevisaoEObservacao({ encomenda, aoAlterada, aoMudarAlterado }: { encomenda: Encomenda; aoAlterada: (e: Encomenda) => void; aoMudarAlterado: (alterado: boolean) => void }) {
  const notificar = useNotificar();
  const [previsao, setPrevisao] = useState(encomenda.previsaoDeEntrega);
  const [hora, setHora] = useState(encomenda.horaDeEntrega?.slice(0, 5) ?? "");
  const [observacao, setObservacao] = useState(encomenda.observacao ?? "");
  const [salvando, setSalvando] = useState(false);
  const alterado = previsao !== encomenda.previsaoDeEntrega || hora !== (encomenda.horaDeEntrega?.slice(0, 5) ?? "") || observacao !== (encomenda.observacao ?? "");
  useEffect(() => {
    aoMudarAlterado(alterado);
    return () => aoMudarAlterado(false);
  }, [alterado, aoMudarAlterado]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || !alterado || previsao === "") return;
    setSalvando(true);
    try {
      const itens = encomenda.itens.map((i) => ({
        skuId: i.skuId,
        quantidade: i.solicitada,
        precoUnitario: i.precoUnitario,
        doEstoque: i.doEstoque,
        // A peça sob medida não tem cadastro: sem a descrição, o servidor a recusaria.
        ...(i.skuId ? {} : { descricao: i.produto, tamanho: i.tamanho }),
        ...(i.observacao ? { observacao: i.observacao } : {}),
      }));
      const resultado = await editarEncomenda(encomenda.id, { clienteId: encomenda.clienteId, dataDoPedido: encomenda.dataDoPedido, previsaoDeEntrega: previsao, ...(hora ? { horaDeEntrega: hora } : {}), itens, vencimentoDaDiferenca: null, observacao: observacao.trim() || null, versao: encomenda.versao });
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} alterada.` });
        aoAlterada(resultado.registro);
      } else notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível salvar a encomenda." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form className="flex flex-col gap-3" noValidate onSubmit={(e) => void salvar(e)}>
      <p className="text-sm text-suave">A encomenda já teve entrega: só a previsão e a observação mudam.</p>
      <Campo rotulo="Previsão de entrega" ajuda="Data e, se combinada, a hora.">{(id) => <CampoDeData id={id} value={previsao} onChange={(e) => setPrevisao(e.target.value)} hora={{ value: hora, onChange: setHora }} />}</Campo>
      <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
      <Button type="submit" ocupado={salvando} motivoDesabilitado={previsao === "" ? "Informe a previsão de entrega." : alterado ? undefined : "Nada foi alterado."}>
        {salvando ? "Salvando..." : "Salvar alterações"}
      </Button>
    </form>
  );
}
