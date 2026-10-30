import { useEffect, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Carregando, EstadoErro } from "@/components/Estados";
import { IconeCadastros, IconeLapis, IconeNota, IconePino } from "@/components/icones";
import { MapaDoEndereco } from "@/components/MapaDoEndereco";
import { CampoInterruptor, CampoMascarado, CampoSelecao, CampoTexto } from "@/form/campos";
import { SecaoDoFormulario } from "@/form/SecaoDoFormulario";
import { FormularioPadrao } from "@/form/FormularioPadrao";
import { classificarResposta, type ErroDeTela } from "@/lib/erros";
import { mascararCep, mascararDocumento, mascararTelefone, soDigitos, UFS } from "@/lib/documentos";
import { useSomenteLeitura } from "@/form/contexto";
import { useNavegacao } from "@/lib/navegacao";
import { cn } from "@/lib/utils";
import { atualizarCliente, criarCliente, obterCliente, paraPedido, type ClienteCompleto, type ValoresDoCliente } from "./api";
import { deClienteParaValores, esquemaDoCliente, VALORES_EM_BRANCO } from "./esquema";

const LISTA = "cadastros/clientes";

/** Cadastro, consulta (somente leitura) e edição de cliente. */
export function ClienteFormulario({ id, editar, duplicar }: { id?: string; editar?: boolean; duplicar?: boolean }) {
  const { navegar, fechar } = useNavegacao();
  const [cliente, setCliente] = useState<ClienteCompleto | null>(null);
  const [erro, setErro] = useState<ErroDeTela | null>(null);
  const [tentativa, setTentativa] = useState(0);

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

  const somenteLeitura = Boolean(id) && !editar && !duplicar;
  // Cópia: sai um cadastro novo com os dados do original (menos o documento, que é único na empresa).
  const atualizando = Boolean(id) && !duplicar;

  const titulo = !id ? "Novo cliente" : duplicar ? `Novo cliente (cópia de ${cliente!.nome})` : somenteLeitura ? cliente!.nome : `Editar ${cliente!.nome}`;

  return (
    <FormularioPadrao
      // Recria o formulário quando o cadastro muda no servidor (nova versão), para não editar dado velho.
      key={cliente ? `${cliente.id}:${cliente.versao}:${somenteLeitura}:${Boolean(duplicar)}` : "novo"}
      titulo="Dados do cliente"
      rotuloSalvar={atualizando ? "Salvar alterações" : "Cadastrar cliente"}
      schema={esquemaDoCliente}
      valoresIniciais={cliente ? (duplicar ? { ...deClienteParaValores(cliente), documento: "" } : deClienteParaValores(cliente)) : VALORES_EM_BRANCO}
      somenteLeitura={somenteLeitura}
      // Editar e duplicar: salvar sem mudar nada também vale (duplicar é só querer a cópia).
      voltar={somenteLeitura ? () => void fechar() : undefined}
      salvarSemAlteracoes={atualizando || Boolean(duplicar)}
      // Cancelar fecha a aba e volta para a de origem (a navegação pergunta antes se houver alterações).
      aoCancelar={() => void fechar()}
      acoes={
        somenteLeitura && cliente ? (
          <Button className="gap-2 [&_svg]:size-4" onClick={() => void navegar(`${LISTA}/${cliente.id}/editar`)}>
            <IconeLapis />
            Editar
          </Button>
        ) : undefined
      }
      cabecalho={
        <>
          {/* O nome do registro não aparece na tela (a aba já diz "Cadastro de cliente"), mas leitores de tela o anunciam. */}
          <h1 className="sr-only">{titulo}</h1>
          {cliente && !cliente.ativo && <p className="rounded-padrao bg-alerta-suave px-3 py-2 text-sm text-alerta">Cliente desativado: não aparece nas buscas de venda.</p>}
        </>
      }
      aoSalvar={async (valores) => {
        const pedido = paraPedido(valores, atualizando ? (cliente?.versao ?? null) : null);
        const resultado = atualizando && id ? await atualizarCliente(id, pedido) : await criarCliente(pedido);
        if (resultado.ok && resultado.cliente) {
          // Acabou de salvar, sem perguntar se quer descartar alterações: fecha a aba e volta para a de origem
          // (se ela não puder fechar, como a primeira aba, vai para a consulta do cadastro).
          void fechar({ forcar: true }).then((fechou) => !fechou && navegar(`${LISTA}/${resultado.cliente!.id}`, { forcar: true }));
        }
        return resultado;
      }}
    >
      {(form) => <CamposDoCliente form={form} />}
    </FormularioPadrao>
  );
}

function CamposDoCliente({ form }: { form: UseFormReturn<ValoresDoCliente> }) {
  const statusDoCep = useBuscaDeCep(form);
  const uf = form.watch("uf");
  const cidades = useCidades(uf);

  // Trocar a UF à mão limpa a cidade (ela era de outro estado). Preenchimento pelo CEP não passa por aqui.
  useEffect(() => {
    const assinatura = form.watch((_, { name, type }) => {
      if (name === "uf" && type === "change") form.setValue("cidade", "", { shouldDirty: true });
    });
    return () => assinatura.unsubscribe();
  }, [form]);

  return (
    <>
      <SecaoDoFormulario icone={<IconeCadastros />} titulo="Dados pessoais" className="lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-3">
          <CampoTexto controle={form.control} nome="nome" rotulo="Nome" />
        </div>
        <CampoMascarado controle={form.control} nome="telefone" rotulo="Telefone" placeholder="(00) 00000-0000" mascara={mascararTelefone} />
        <CampoTexto controle={form.control} nome="email" rotulo="E-mail" placeholder="nome@exemplo.com" tipo="email" />
        <CampoMascarado controle={form.control} nome="documento" rotulo="CPF ou CNPJ" placeholder="Opcional" mascara={mascararDocumento} />
        <div className="sm:col-span-2 lg:col-span-3">
          <CampoInterruptor controle={form.control} nome="ehRevendedora" rotulo="Revendedora" ajuda="Leva mercadoria em ficha (consignação) e acerta depois." />
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario icone={<IconePino />} titulo="Endereço" className="sm:grid-cols-12">
        <div className="sm:col-span-3">
          <CampoMascarado controle={form.control} nome="cep" rotulo="CEP" placeholder="00000-000" mascara={mascararCep} />
        </div>
        <div className="sm:col-span-7">
          <CampoTexto controle={form.control} nome="logradouro" rotulo="Rua" />
        </div>
        <div className="sm:col-span-2">
          <CampoTexto controle={form.control} nome="numero" rotulo="Número" />
        </div>
        <div className="sm:col-span-5">
          <CampoTexto controle={form.control} nome="complemento" rotulo="Complemento" />
        </div>
        <div className="sm:col-span-7">
          <CampoTexto controle={form.control} nome="bairro" rotulo="Bairro" />
        </div>
        <div className="sm:col-span-3">
          <CampoSelecao controle={form.control} nome="uf" rotulo="UF" vazio="—" digitavel opcoes={UFS.map((u) => ({ valor: u, rotulo: u }))} />
        </div>
        <div className="sm:col-span-9">
          <CampoSelecao controle={form.control} nome="cidade" rotulo="Cidade" digitavel placeholder={uf ? "Digite para filtrar" : "Escolha a UF ou digite a cidade"} opcoes={cidades.map((c) => ({ valor: c, rotulo: c }))} />
        </div>
        <div className="sm:col-span-12">
          <LocalizacaoDoEndereco form={form} statusDoCep={statusDoCep} />
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario icone={<IconeNota />} titulo="Observações">
        <div className="sm:col-span-2">
          <CampoTexto controle={form.control} nome="observacao" rotulo="Observações" />
        </div>
      </SecaoDoFormulario>
    </>
  );
}

/** Pausa depois da última digitação antes de localizar o endereço no mapa. */
const ATRASO_DO_MAPA_MS = 900;

const enderecoNaPonte = () => window.clezar?.endereco;

const cidadesJaCarregadas = new Map<string, string[]>();

/** Cidades da UF para a lista do campo Cidade. Sem UF, sem ponte ou com falha, a lista fica vazia e a cidade segue digitável. */
function useCidades(uf: string): string[] {
  const [cidades, setCidades] = useState<string[]>(() => cidadesJaCarregadas.get(uf) ?? []);
  useEffect(() => {
    const ponte = enderecoNaPonte();
    const guardadas = cidadesJaCarregadas.get(uf);
    if (guardadas) return setCidades(guardadas);
    setCidades([]);
    if (!ponte || uf.length !== 2) return;
    let vigente = true;
    ponte
      .cidades(uf)
      .then((r) => {
        if (!r.ok) return;
        cidadesJaCarregadas.set(uf, r.cidades);
        if (vigente) setCidades(r.cidades);
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [uf]);
  return cidades;
}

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
  const [oculto, setOculto] = useState(false);
  const cidade = form.watch("cidade");
  const logradouro = form.watch("logradouro");
  const bairro = form.watch("bairro");
  const latitude = Number(form.watch("latitude"));
  const longitude = Number(form.watch("longitude"));
  const temPosicao = form.watch("latitude") !== "" && form.watch("longitude") !== "" && Number.isFinite(latitude) && Number.isFinite(longitude);
  const mensagem = busca.tipo === "buscando" || busca.tipo === "erro" ? busca : statusDoCep;

  const pedido = useRef(0);

  const enderecoAtual = [logradouro, form.watch("numero"), bairro, cidade, form.watch("uf")].map((t) => t.trim()).join("|");
  const enderecoNoMomento = useRef(enderecoAtual);
  enderecoNoMomento.current = enderecoAtual;
  const enderecoDoCadastro = useRef(enderecoAtual);

  /**
   * Grava a posição no formulário. Quando é o mapa se achando sozinho para o endereço como veio do cadastro
   * (ou na consulta), isso não é uma alteração da pessoa: vira o valor salvo e o formulário não fica "sujo".
   */
  function gravarPosicao(lat: string, lon: string, automatico: boolean) {
    if (automatico && (somenteLeitura || enderecoNoMomento.current === enderecoDoCadastro.current)) {
      // resetField muda o valor salvo; o setValue sem "dirty" faz o mapa (que observa os campos) atualizar.
      form.resetField("latitude", { defaultValue: lat });
      form.resetField("longitude", { defaultValue: lon });
      form.setValue("latitude", lat);
      form.setValue("longitude", lon);
    } else {
      form.setValue("latitude", lat, { shouldDirty: true });
      form.setValue("longitude", lon, { shouldDirty: true });
    }
  }

  /** `automatico`: o endereço mudou. Se o mapa não achar, a posição antiga (de outro endereço) é descartada. */
  async function localizar(automatico = false) {
    const ponte = enderecoNaPonte();
    if (!ponte) return setBusca({ tipo: "erro", mensagem: "A localização no mapa não está disponível." });
    const meu = ++pedido.current;
    setBusca({ tipo: "buscando" });
    const descartarPosicao = () => {
      if (automatico) gravarPosicao("", "", true);
    };
    try {
      const v = form.getValues();
      const r = await ponte.localizar({ logradouro: v.logradouro, numero: v.numero, bairro: v.bairro, cidade: v.cidade, uf: v.uf });
      if (meu !== pedido.current) return; // o endereço mudou de novo: vale a resposta do último pedido
      if (!r.ok) {
        descartarPosicao();
        return setBusca({ tipo: "erro", mensagem: r.erro });
      }
      gravarPosicao(r.latitude.toFixed(6), r.longitude.toFixed(6), automatico);
      setBusca({ tipo: "ok" });
      setOculto(false);
    } catch {
      if (meu !== pedido.current) return;
      descartarPosicao();
      setBusca({ tipo: "erro", mensagem: "Não foi possível consultar o mapa agora. Tente de novo em instantes." });
    }
  }

  function remover() {
    pedido.current++;
    form.setValue("latitude", "", { shouldDirty: true });
    form.setValue("longitude", "", { shouldDirty: true });
    setBusca({ tipo: "ocioso" });
  }

  const motivoSemEndereco = !cidade.trim() || (!logradouro.trim() && !bairro.trim()) ? "Preencha a rua (ou o bairro) e a cidade: o mapa aparece sozinho." : undefined;

  // O mapa acompanha o endereço: uma pausa depois da última digitação, localiza sozinho. Endereço que já tem posição
  // salva não é consultado ao abrir (sem posição, a consulta e a edição a buscam sozinhas); "Remover localização" também não volta sozinha até o endereço mudar.
  const ultimoEndereco = useRef(temPosicao ? enderecoAtual : null);
  const emTela = useRef({ localizar, temPosicao, remover, motivoSemEndereco });
  emTela.current = { localizar, temPosicao, remover, motivoSemEndereco };
  useEffect(() => {
    if (enderecoAtual === ultimoEndereco.current) return;
    if (emTela.current.motivoSemEndereco) {
      ultimoEndereco.current = enderecoAtual;
      if (emTela.current.temPosicao && !somenteLeitura) emTela.current.remover();
      return;
    }
    const espera = setTimeout(() => {
      ultimoEndereco.current = enderecoAtual;
      void emTela.current.localizar(true);
    }, ATRASO_DO_MAPA_MS);
    return () => clearTimeout(espera);
  }, [enderecoAtual]);

  return (
    <div className="flex flex-col gap-3">
      {temPosicao ? (
        <>
          {oculto ? (
            <button type="button" className="flex h-11 w-full cursor-pointer items-center justify-between rounded-xl border border-borda bg-fundo px-4 text-sm text-suave hover:text-texto" onClick={() => setOculto(false)}>
              <span>Mapa oculto</span>
              <span className="font-medium">Mostrar mapa</span>
            </button>
          ) : (
            <MapaDoEndereco
              latitude={latitude}
              longitude={longitude}
              aoOcultar={() => setOculto(true)}
              aoLocalizarDeNovo={somenteLeitura ? undefined : { aoClicar: () => void localizar(), indisponivelPorque: busca.tipo === "buscando" ? "Localizando..." : motivoSemEndereco }}
            />
          )}
        </>
      ) : (
        // O quadro do mapa já está na tela, vazio; clicar nele localiza o endereço.
        <button
          type="button"
          disabled={somenteLeitura}
          aria-disabled={motivoSemEndereco ? true : undefined}
          title={motivoSemEndereco}
          onClick={() => !motivoSemEndereco && void localizar()}
          className={cn(
            "group flex h-48 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-borda-forte bg-fundo px-4 text-center transition-colors",
            !somenteLeitura && !motivoSemEndereco && "cursor-pointer hover:border-primaria/40 hover:bg-[color-mix(in_oklab,var(--primaria)_6%,transparent)]",
            (somenteLeitura || motivoSemEndereco) && "cursor-default",
          )}
        >
          <span aria-hidden="true" className={cn("inline-flex size-12 items-center justify-center rounded-full bg-fundo-suave text-suave transition-colors", !somenteLeitura && !motivoSemEndereco && "group-hover:bg-[color-mix(in_oklab,var(--primaria)_12%,transparent)] group-hover:text-primaria")}>
            <IconePino />
          </span>
          <span className="font-medium">{busca.tipo === "buscando" ? "Localizando..." : somenteLeitura ? "Sem localização cadastrada" : "Localizar endereço no mapa"}</span>
          {!somenteLeitura && busca.tipo !== "buscando" && <span className="text-sm text-suave">{motivoSemEndereco ?? "Clique para localizar."}</span>}
        </button>
      )}
      <p role="status" className={mensagem.tipo === "erro" ? "text-sm text-perigo" : "text-sm text-suave"}>
        {statusDoCep.tipo === "buscando" && busca.tipo !== "buscando" ? "Buscando o CEP..." : mensagem.tipo === "buscando" ? "Localizando..." : mensagem.tipo === "erro" ? mensagem.mensagem : ""}
      </p>
    </div>
  );
}
