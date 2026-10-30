import { useEffect, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Carregando, EstadoErro } from "@/components/Estados";
import { useConfirmar } from "@/components/Confirmacao";
import { useNotificar } from "@/components/Toasts";
import { IconeCadastros, IconeContato, IconeNota, IconePino } from "@/components/icones";
import { MapaDoEndereco } from "@/components/MapaDoEndereco";
import { CampoMarcacao, CampoMascarado, CampoSelecao, CampoTexto } from "@/form/campos";
import { SecaoDoFormulario } from "@/form/SecaoDoFormulario";
import { FormularioPadrao } from "@/form/FormularioPadrao";
import { classificarResposta, type ErroDeTela } from "@/lib/erros";
import { mascararCep, mascararDocumento, mascararTelefone, soDigitos, UFS } from "@/lib/documentos";
import { useSomenteLeitura } from "@/form/contexto";
import { useNavegacao, useTituloDaAba } from "@/lib/navegacao";
import { alterarSituacao, atualizarCliente, criarCliente, obterCliente, paraPedido, type ClienteCompleto, type ValoresDoCliente } from "./api";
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

  const titulo = !id ? "Novo cliente" : somenteLeitura ? cliente!.nome : `Editar ${cliente!.nome}`;

  return (
    <FormularioPadrao
      // Recria o formulário quando o cadastro muda no servidor (nova versão), para não editar dado velho.
      key={cliente ? `${cliente.id}:${cliente.versao}:${somenteLeitura}` : "novo"}
      titulo="Dados do cliente"
      rotuloSalvar={id ? "Salvar alterações" : "Cadastrar cliente"}
      schema={esquemaDoCliente}
      valoresIniciais={cliente ? deClienteParaValores(cliente) : VALORES_EM_BRANCO}
      somenteLeitura={somenteLeitura}
      // Cancelar sai da tela (a navegação pergunta antes se houver alterações): do cadastro novo volta à lista; da edição, à consulta.
      aoCancelar={() => void navegar(id ? `${LISTA}/${id}` : LISTA)}
      acoes={
        somenteLeitura && cliente ? (
          <>
            <Button onClick={() => void navegar(`${LISTA}/${cliente.id}/editar`)}>Editar</Button>
            <Button variante={cliente.ativo ? "contorno" : "primaria"} onClick={() => void mudarSituacao()}>
              {cliente.ativo ? "Desativar" : "Reativar"}
            </Button>
          </>
        ) : undefined
      }
      cabecalho={
        <div className="mb-2">
          <h1 className="text-xl font-semibold">{titulo}</h1>
          {cliente && !cliente.ativo && <p className="text-sm text-alerta">Cliente desativado: não aparece nas buscas de venda.</p>}
        </div>
      }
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
  );
}

function CamposDoCliente({ form }: { form: UseFormReturn<ValoresDoCliente> }) {
  const revendedora = form.watch("ehRevendedora");
  const statusDoCep = useBuscaDeCep(form);

  // Revendedora compra a preço de atacado: o campo acompanha e fica travado.
  useEffect(() => {
    if (revendedora && form.getValues("tipoDePreco") !== "Atacado") form.setValue("tipoDePreco", "Atacado", { shouldDirty: true });
  }, [revendedora, form]);

  return (
    <>
      <SecaoDoFormulario icone={<IconeCadastros />} titulo="Dados principais" descricao="Identificação e perfil comercial do cliente.">
        <div className="sm:col-span-2">
          <CampoTexto controle={form.control} nome="nome" rotulo="Nome" />
        </div>
        <CampoSelecao
          controle={form.control}
          nome="tipoDePreco"
          rotulo="Preço praticado"
          opcoes={[{ valor: "Varejo", rotulo: "Varejo" }, { valor: "Atacado", rotulo: "Atacado" }]}
          desabilitado={revendedora}
          ajuda={revendedora ? "Revendedora usa preço de atacado." : undefined}
        />
        <CampoMarcacao controle={form.control} nome="ehRevendedora" rotulo="É revendedora" ajuda="Leva mercadoria em ficha (consignação) e acerta depois pelo preço de atacado." />
      </SecaoDoFormulario>

      <SecaoDoFormulario icone={<IconeContato />} titulo="Contato e documento" descricao="Dados usados para comunicação e identificação fiscal.">
        <CampoMascarado controle={form.control} nome="telefone" rotulo="Telefone" ajuda="Com DDD." mascara={mascararTelefone} />
        <CampoTexto controle={form.control} nome="email" rotulo="E-mail" tipo="email" />
        <CampoMascarado controle={form.control} nome="documento" rotulo="CPF ou CNPJ" ajuda="Opcional. Deve ser único na empresa." mascara={mascararDocumento} />
      </SecaoDoFormulario>

      <SecaoDoFormulario icone={<IconePino />} titulo="Endereço" descricao="Onde entregar e cobrar. O CEP preenche o restante." className="sm:grid-cols-6">
        <div className="sm:col-span-2">
          <CampoMascarado controle={form.control} nome="cep" rotulo="CEP" mascara={mascararCep} />
        </div>
        <div className="sm:col-span-4">
          <CampoTexto controle={form.control} nome="logradouro" rotulo="Rua" />
        </div>
        <div className="sm:col-span-2">
          <CampoTexto controle={form.control} nome="numero" rotulo="Número" />
        </div>
        <div className="sm:col-span-4">
          <CampoTexto controle={form.control} nome="complemento" rotulo="Complemento" />
        </div>
        <div className="sm:col-span-2">
          <CampoTexto controle={form.control} nome="bairro" rotulo="Bairro" />
        </div>
        <div className="sm:col-span-3">
          <CampoTexto controle={form.control} nome="cidade" rotulo="Cidade" />
        </div>
        <div className="sm:col-span-1">
          <CampoSelecao controle={form.control} nome="uf" rotulo="UF" vazio="—" opcoes={UFS.map((u) => ({ valor: u, rotulo: u }))} />
        </div>
        <div className="sm:col-span-6">
          <LocalizacaoDoEndereco form={form} statusDoCep={statusDoCep} />
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario icone={<IconeNota />} titulo="Observações" descricao="Anotações internas sobre o cliente.">
        <div className="sm:col-span-2">
          <CampoTexto controle={form.control} nome="observacao" rotulo="Observações" />
        </div>
      </SecaoDoFormulario>
    </>
  );
}

const enderecoNaPonte = () => window.clezar?.endereco;

type StatusDaBusca = { tipo: "ocioso" } | { tipo: "buscando" } | { tipo: "ok" } | { tipo: "erro"; mensagem: string };

/**
 * Ao completar os 8 dígitos do CEP, consulta o ViaCEP e preenche rua, bairro, cidade e UF; o foco vai para o
 * número. Cadastro que já existe não é consultado ao abrir, e mudar o CEP limpa a posição no mapa (ela era de outro endereço).
 */
function useBuscaDeCep(form: UseFormReturn<ValoresDoCliente>): StatusDaBusca {
  const somenteLeitura = useSomenteLeitura();
  const [status, setStatus] = useState<StatusDaBusca>({ tipo: "ocioso" });
  const digitos = soDigitos(form.watch("cep"));
  const ultimoConsultado = useRef(soDigitos(form.getValues("cep")));

  useEffect(() => {
    if (somenteLeitura || digitos.length !== 8 || digitos === ultimoConsultado.current) return;
    ultimoConsultado.current = digitos;
    let vigente = true;
    form.setValue("latitude", "", { shouldDirty: true });
    form.setValue("longitude", "", { shouldDirty: true });
    const ponte = enderecoNaPonte();
    if (!ponte) {
      setStatus({ tipo: "erro", mensagem: "A consulta de CEP não está disponível. Preencha o endereço manualmente." });
      return;
    }
    setStatus({ tipo: "buscando" });
    ponte
      .consultarCep(digitos)
      .then((r) => {
        if (!vigente) return;
        if (!r.ok) return setStatus({ tipo: "erro", mensagem: r.erro });
        const opcoes = { shouldDirty: true, shouldValidate: true } as const;
        if (r.logradouro) form.setValue("logradouro", r.logradouro, opcoes);
        if (r.bairro) form.setValue("bairro", r.bairro, opcoes);
        if (r.cidade) form.setValue("cidade", r.cidade, opcoes);
        if (r.uf) form.setValue("uf", r.uf, opcoes);
        setStatus({ tipo: "ok" });
        form.setFocus("numero");
      })
      .catch(() => vigente && setStatus({ tipo: "erro", mensagem: "Não foi possível consultar o CEP agora. Preencha o endereço manualmente." }));
    return () => {
      vigente = false;
    };
  }, [digitos, somenteLeitura, form]);

  return status;
}

/** Botão "Localizar no mapa" (OpenStreetMap), o mapa com o alfinete e a mensagem da busca de CEP. */
function LocalizacaoDoEndereco({ form, statusDoCep }: { form: UseFormReturn<ValoresDoCliente>; statusDoCep: StatusDaBusca }) {
  const somenteLeitura = useSomenteLeitura();
  const [busca, setBusca] = useState<StatusDaBusca>({ tipo: "ocioso" });
  const cidade = form.watch("cidade");
  const logradouro = form.watch("logradouro");
  const bairro = form.watch("bairro");
  const latitude = Number(form.watch("latitude"));
  const longitude = Number(form.watch("longitude"));
  const temPosicao = form.watch("latitude") !== "" && form.watch("longitude") !== "" && Number.isFinite(latitude) && Number.isFinite(longitude);
  const mensagem = busca.tipo === "buscando" || busca.tipo === "erro" ? busca : statusDoCep;

  async function localizar() {
    const ponte = enderecoNaPonte();
    if (!ponte) return setBusca({ tipo: "erro", mensagem: "A localização no mapa não está disponível." });
    setBusca({ tipo: "buscando" });
    try {
      const v = form.getValues();
      const r = await ponte.localizar({ logradouro: v.logradouro, numero: v.numero, bairro: v.bairro, cidade: v.cidade, uf: v.uf });
      if (!r.ok) return setBusca({ tipo: "erro", mensagem: r.erro });
      form.setValue("latitude", r.latitude.toFixed(6), { shouldDirty: true });
      form.setValue("longitude", r.longitude.toFixed(6), { shouldDirty: true });
      setBusca({ tipo: "ok" });
    } catch {
      setBusca({ tipo: "erro", mensagem: "Não foi possível consultar o mapa agora. Tente de novo em instantes." });
    }
  }

  function remover() {
    form.setValue("latitude", "", { shouldDirty: true });
    form.setValue("longitude", "", { shouldDirty: true });
    setBusca({ tipo: "ocioso" });
  }

  const motivoSemEndereco = !cidade.trim() || (!logradouro.trim() && !bairro.trim()) ? "Informe a cidade e a rua (ou o bairro) para localizar no mapa." : undefined;

  return (
    <div className="flex flex-col gap-3">
      {!somenteLeitura && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variante="contorno" tamanho="pequeno" motivoDesabilitado={busca.tipo === "buscando" ? "Localizando..." : motivoSemEndereco} onClick={() => void localizar()}>
            {temPosicao ? "Localizar de novo" : "Localizar no mapa"}
          </Button>
          {temPosicao && (
            <Button type="button" variante="fantasma" tamanho="pequeno" onClick={remover}>
              Remover localização
            </Button>
          )}
          <p role="status" className={mensagem.tipo === "erro" ? "text-sm text-perigo" : "text-sm text-suave"}>
            {statusDoCep.tipo === "buscando" && busca.tipo !== "buscando" ? "Buscando o CEP..." : mensagem.tipo === "buscando" ? "Localizando..." : mensagem.tipo === "erro" ? mensagem.mensagem : ""}
          </p>
        </div>
      )}
      {temPosicao && <MapaDoEndereco latitude={latitude} longitude={longitude} />}
    </div>
  );
}
