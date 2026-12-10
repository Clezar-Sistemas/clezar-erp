import { useState, type FormEvent } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoDePessoa } from "@/shared/form/CampoDePessoa";
import { carregarClientesParaEdicao, editarEncomenda, type Encomenda } from "./api";
import { NovaEncomenda } from "./NovaEncomenda";

interface Props {
  /** A encomenda a corrigir; nulo mantém o diálogo fechado. */
  encomenda: Encomenda | null;
  aoFechar: () => void;
  aoAlterada: (encomenda: Encomenda) => void;
}

/** Sem entrega, a tela inteira do pedido; com entrega, só a previsão e a observação. */
export function EditarEncomenda({ encomenda, aoFechar, aoAlterada }: Props) {
  const teveEntrega = encomenda?.itens.some((i) => Number(i.entregue) > 0) ?? false;
  return (
    <Dialogo aberto={encomenda !== null} aoFechar={aoFechar} titulo={`Editar ${encomenda?.referencia ?? "encomenda"}`} largura="max-w-md" telaCheia={!teveEntrega}>
      {encomenda &&
        (teveEntrega ? (
          <PrevisaoEObservacao encomenda={encomenda} aoFechar={aoFechar} aoAlterada={aoAlterada} />
        ) : (
          <div className="h-full overflow-auto">
            <NovaEncomenda
              editando={encomenda}
              aoCancelar={aoFechar}
              aoRegistrada={aoAlterada}
              seletorDeCliente={(aoEscolher) => <ClienteDaEncomenda encomenda={encomenda} aoEscolher={aoEscolher} />}
            />
          </div>
        ))}
    </Dialogo>
  );
}

function ClienteDaEncomenda({ encomenda, aoEscolher }: { encomenda: Encomenda; aoEscolher: (id: string | null) => void }) {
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

function PrevisaoEObservacao({ encomenda, aoFechar, aoAlterada }: { encomenda: Encomenda; aoFechar: () => void; aoAlterada: (e: Encomenda) => void }) {
  const notificar = useNotificar();
  const [previsao, setPrevisao] = useState(encomenda.previsaoDeEntrega);
  const [hora, setHora] = useState(encomenda.horaDeEntrega?.slice(0, 5) ?? "");
  const [observacao, setObservacao] = useState(encomenda.observacao ?? "");
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || previsao === "") return;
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
      <Campo rotulo="Previsão de entrega">{(id) => <CampoDeData id={id} data-foco-inicial value={previsao} onChange={(e) => setPrevisao(e.target.value)} />}</Campo>
      <Campo rotulo="Hora da entrega (opcional)">{(id) => <Input id={id} type="time" value={hora} onChange={(e) => setHora(e.target.value)} />}</Campo>
      <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
      <div className="flex justify-end gap-3">
        <Button type="button" variante="fantasma" onClick={aoFechar}>
          Voltar
        </Button>
        <Button type="submit" motivoDesabilitado={salvando ? "Salvando..." : previsao === "" ? "Informe a previsão de entrega." : undefined}>
          Salvar
        </Button>
      </div>
    </form>
  );
}
