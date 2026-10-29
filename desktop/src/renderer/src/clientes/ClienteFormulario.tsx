import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Carregando, EstadoErro } from "@/components/Estados";
import { useConfirmar } from "@/components/Confirmacao";
import { useNotificar } from "@/components/Toasts";
import { CampoMarcacao, CampoMascarado, CampoSelecao, CampoTexto } from "@/form/campos";
import { FormularioPadrao } from "@/form/FormularioPadrao";
import { classificarResposta, type ErroDeTela } from "@/lib/erros";
import { mascararCep, mascararDocumento, mascararTelefone, UFS } from "@/lib/documentos";
import { useNavegacao, useTituloDaAba } from "@/lib/navegacao";
import { alterarSituacao, atualizarCliente, criarCliente, obterCliente, paraPedido, type ClienteCompleto } from "./api";
import { deClienteParaValores, esquemaDoCliente, VALORES_EM_BRANCO } from "./esquema";

const LISTA = "cadastros/clientes";

/** Cadastro, consulta (somente leitura) e edição de cliente. */
export function ClienteFormulario({ id, editar }: { id?: string; editar?: boolean }) {
  const { navegar } = useNavegacao();
  const notificar = useNotificar();
  const confirmar = useConfirmar();
  const [cliente, setCliente] = useState<ClienteCompleto | null>(null);
  const [erro, setErro] = useState<ErroDeTela | null>(null);
  const [tentativa, setTentativa] = useState(0);
  useTituloDaAba(cliente ? (editar ? `Editar ${cliente.nome}` : cliente.nome) : null);

  useEffect(() => {
    if (!id) return;
    let atual = true;
    setCliente(null);
    setErro(null);
    obterCliente(id)
      .then(({ cliente: c, status }) => {
        if (!atual) return;
        if (c) setCliente(c);
        else setErro(classificarResposta(status));
      })
      .catch(() => atual && setErro(classificarResposta(503, { title: "Não foi possível conectar ao servidor." })));
    return () => {
      atual = false;
    };
  }, [id, tentativa]);

  if (id && erro) return <EstadoErro erro={erro} aoTentarNovamente={() => setTentativa((t) => t + 1)} />;
  if (id && !cliente) return <Carregando rotulo="Carregando cliente" linhas={6} />;

  const somenteLeitura = Boolean(id) && !editar;

  async function mudarSituacao() {
    if (!cliente) return;
    const desativar = cliente.ativo;
    if (desativar) {
      const sim = await confirmar({
        titulo: "Desativar cliente?",
        mensagem: `${cliente.nome} deixa de aparecer nas buscas de venda, ficha e encomenda. O histórico é mantido e você pode reativar depois.`,
        confirmar: "Desativar",
        perigo: true,
      });
      if (!sim) return;
    }
    if (await alterarSituacao(cliente.id, !desativar)) {
      notificar({ tipo: "sucesso", texto: desativar ? "Cliente desativado." : "Cliente reativado." });
      setTentativa((t) => t + 1);
    } else {
      notificar({ tipo: "erro", texto: "Não foi possível alterar a situação do cliente." });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <button type="button" className="w-fit text-sm text-primaria underline" onClick={() => void navegar(LISTA)}>
            ← Voltar para a lista
          </button>
          <h1 className="text-xl font-semibold">{!id ? "Novo cliente" : somenteLeitura ? cliente!.nome : `Editar ${cliente!.nome}`}</h1>
          {cliente && !cliente.ativo && <p className="text-sm text-alerta">Cliente desativado: não aparece nas buscas de venda.</p>}
        </div>
        {somenteLeitura && cliente && (
          <div className="flex gap-2">
            <Button onClick={() => void navegar(`${LISTA}/${cliente.id}/editar`)}>Editar</Button>
            <Button variante={cliente.ativo ? "contorno" : "primaria"} onClick={() => void mudarSituacao()}>
              {cliente.ativo ? "Desativar" : "Reativar"}
            </Button>
          </div>
        )}
      </header>

      <FormularioPadrao
        // Recria o formulário quando o cadastro muda no servidor (nova versão), para não editar dado velho.
        key={cliente ? `${cliente.id}:${cliente.versao}:${somenteLeitura}` : "novo"}
        titulo="Dados do cliente"
        schema={esquemaDoCliente}
        valoresIniciais={cliente ? deClienteParaValores(cliente) : VALORES_EM_BRANCO}
        somenteLeitura={somenteLeitura}
        aoSalvar={async (valores) => {
          const pedido = paraPedido(valores, cliente?.versao ?? null);
          const resultado = id ? await atualizarCliente(id, pedido) : await criarCliente(pedido);
          if (resultado.ok && resultado.cliente) {
            // Acabou de salvar: vai para a consulta do cadastro sem perguntar se quer descartar alterações.
            void navegar(`${LISTA}/${resultado.cliente.id}`, { forcar: true });
          }
          return resultado;
        }}
      >
        {(form) => <CamposDoCliente form={form} />}
      </FormularioPadrao>
    </div>
  );
}

function CamposDoCliente({ form }: { form: import("react-hook-form").UseFormReturn<import("./api").ValoresDoCliente> }) {
  const revendedora = form.watch("ehRevendedora");

  // Revendedora compra a preço de atacado: o campo acompanha e fica travado.
  useEffect(() => {
    if (revendedora && form.getValues("tipoDePreco") !== "Atacado") form.setValue("tipoDePreco", "Atacado", { shouldDirty: true });
  }, [revendedora, form]);

  return (
    <>
      <CampoTexto controle={form.control} nome="nome" rotulo="Nome" />
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoMascarado controle={form.control} nome="documento" rotulo="CPF ou CNPJ" ajuda="Opcional. Deve ser único na empresa." mascara={mascararDocumento} />
        <CampoMascarado controle={form.control} nome="telefone" rotulo="Telefone" ajuda="Com DDD." mascara={mascararTelefone} />
        <CampoTexto controle={form.control} nome="email" rotulo="E-mail" tipo="email" />
        <CampoSelecao
          controle={form.control}
          nome="tipoDePreco"
          rotulo="Preço praticado"
          opcoes={[{ valor: "Varejo", rotulo: "Varejo" }, { valor: "Atacado", rotulo: "Atacado" }]}
          desabilitado={revendedora}
          ajuda={revendedora ? "Revendedora usa preço de atacado." : undefined}
        />
      </div>
      <CampoMarcacao controle={form.control} nome="ehRevendedora" rotulo="É revendedora" ajuda="Leva mercadoria em ficha (consignação) e acerta depois pelo preço de atacado." />
      <fieldset className="flex flex-col gap-4 border-t border-borda pt-4">
        <legend className="px-1 text-sm font-medium">Endereço</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <CampoMascarado controle={form.control} nome="cep" rotulo="CEP" mascara={mascararCep} />
          <div className="sm:col-span-2">
            <CampoTexto controle={form.control} nome="logradouro" rotulo="Rua" />
          </div>
          <CampoTexto controle={form.control} nome="numero" rotulo="Número" />
          <CampoTexto controle={form.control} nome="complemento" rotulo="Complemento" />
          <CampoTexto controle={form.control} nome="bairro" rotulo="Bairro" />
          <CampoTexto controle={form.control} nome="cidade" rotulo="Cidade" />
          <CampoSelecao controle={form.control} nome="uf" rotulo="UF" vazio="—" opcoes={UFS.map((u) => ({ valor: u, rotulo: u }))} />
        </div>
      </fieldset>
      <CampoTexto controle={form.control} nome="observacao" rotulo="Observações" />
    </>
  );
}
