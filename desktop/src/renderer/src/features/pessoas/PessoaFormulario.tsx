import { useEffect, useRef, useState, type ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoErro } from "@/shared/ui/Estados";
import { IconeLapis, IconePino, IconeCadastros, IconeNota } from "@/shared/ui/icones";
import { MapaDoEndereco } from "@/shared/ui/MapaDoEndereco";
import { CampoDeImagem } from "@/shared/form/CampoDeImagem";
import { CampoAreaDeTexto, CampoMascarado, CampoSelecao, CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { FormularioPadrao } from "@/shared/form/FormularioPadrao";
import { BlocoLateral } from "@/shared/ui/PainelLateral";
import { classificarResposta, type ErroDeTela } from "@/shared/lib/erros";
import { mascararCep, mascararDocumento, mascararTelefone, soDigitos, UFS } from "@/shared/lib/documentos";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { useNotificar } from "@/shared/ui/Toasts";
import { useNavegacao } from "@/app/navegacao";
import { PosicaoFinanceira } from "./PosicaoFinanceira";
import { ResumoDeCompras } from "./ResumoDeCompras";
import { ResumoDeVendas } from "./ResumoDeVendas";
import { cn } from "@/shared/lib/utils";
import { dePessoaParaValores, esquemaDePessoa, paraPedido, VALORES_EM_BRANCO, type ValoresDePessoa } from "@/features/pessoas/valores";
import type { CadastroDePessoa, PessoaCompleta } from "./cadastro";
import { enderecoNaPonte, useBuscaDeCep, useCidades, type StatusDaBusca } from "./enderecoDoFormulario";

/** O que a pessoa já movimentou; quem monta é o `app/`, porque junta outras features. */
export type HistoricoDaPessoa = (pessoaId: string) => ReactNode;

/** Cadastro, consulta (somente leitura) e edição de uma pessoa (cliente ou revendedor, ver `CadastroDePessoa`). */
export function PessoaFormulario({ cadastro, id, editar, duplicar, historico }: { cadastro: CadastroDePessoa; id?: string; editar?: boolean; duplicar?: boolean; historico?: HistoricoDaPessoa }) {
  const { navegar, fechar, rota } = useNavegacao();
  const LISTA = cadastro.raiz(rota);
  const [registro, setRegistro] = useState<PessoaCompleta | null>(null);
  const [erro, setErro] = useState<ErroDeTela | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!id) return;
    let atual = true;
    setRegistro(null);
    setErro(null);
    cadastro
      .obter(id)
      .then(({ registro: c, status }) => {
        if (!atual) return;
        if (c) setRegistro(c);
        else setErro(classificarResposta(status));
      })
      .catch(() => atual && setErro(classificarResposta(503, { title: "Não foi possível conectar ao servidor." })));
    return () => {
      atual = false;
    };
  }, [cadastro, id, tentativa]);

  if (id && erro) return <EstadoErro erro={erro} aoTentarNovamente={() => setTentativa((t) => t + 1)} />;
  if (id && !registro) return <Carregando rotulo={cadastro.carregando} linhas={6} />;

  const somenteLeitura = Boolean(id) && !editar && !duplicar;
  // Cópia: sai um cadastro novo com os dados do original (menos o documento, que é único na empresa).
  const atualizando = Boolean(id) && !duplicar;

  const titulo = !id ? cadastro.novo : duplicar ? `${cadastro.novo} (cópia de ${registro!.nome})` : somenteLeitura ? registro!.nome : `Editar ${registro!.nome}`;

  return (
    <FormularioPadrao
      // Recria o formulário quando o cadastro muda no servidor (nova versão), para não editar dado velho.
      key={registro ? `${registro.id}:${registro.versao}:${somenteLeitura}:${Boolean(duplicar)}` : "novo"}
      titulo={`Dados do ${cadastro.singular}`}
      // Na edição o nome já está no campo logo ao lado: a barra diz só o que se está fazendo.
      tituloNaBarra={atualizando && !somenteLeitura ? `Editar ${cadastro.singular}` : titulo}
      rotuloSalvar={atualizando ? "Salvar alterações" : cadastro.cadastrar}
      schema={esquemaDePessoa}
      valoresIniciais={registro ? (duplicar ? { ...dePessoaParaValores(registro), documento: "", foto: "" } : dePessoaParaValores(registro)) : VALORES_EM_BRANCO}
      somenteLeitura={somenteLeitura}
      // Editar e duplicar: salvar sem mudar nada também vale (duplicar é só querer a cópia).
      voltar={somenteLeitura ? () => void fechar() : undefined}
      salvarSemAlteracoes={atualizando || Boolean(duplicar)}
      // Cancelar fecha a aba e volta para a de origem (a navegação pergunta antes se houver alterações).
      aoCancelar={() => void fechar()}
      acoes={
        somenteLeitura && registro ? (
          <Button tamanho="pequeno" className="gap-2 [&_svg]:size-4" onClick={() => void navegar(`${LISTA}/${registro.id}/editar`)}>
            <IconeLapis />
            Editar
          </Button>
        ) : undefined
      }
      cabecalho={
        <>
          {/* O nome do registro não aparece na tela (a aba já diz "Cadastro de ...", mas leitores de tela o anunciam. */}
          <h1 className="sr-only">{titulo}</h1>
          {registro && !registro.ativo && <p className="rounded-padrao bg-alerta-suave px-3 py-2 text-sm text-alerta">{cadastro.avisoDesativado}</p>}
        </>
      }
      // O que a pessoa já movimentou fica ao lado do cadastro; num cadastro novo (ou na cópia) não há o que mostrar.
      lateral={atualizando && id ? <MovimentoDaPessoa cadastro={cadastro} pessoaId={id} historico={historico} /> : undefined}
      aoSalvar={async (valores) => {
        const pedido = paraPedido(valores, atualizando ? (registro?.versao ?? null) : null, cadastro.comComissaoPadrao, cadastro.comFoto);
        const resultado = atualizando && id ? await cadastro.atualizar(id, pedido) : await cadastro.criar(pedido);
        if (resultado.ok && resultado.registro) {
          // Acabou de salvar, sem perguntar se quer descartar alterações: fecha a aba e volta para a de origem
          // (se ela não puder fechar, como a primeira aba, vai para a consulta do cadastro).
          void fechar({ forcar: true }).then((fechou) => !fechou && navegar(`${LISTA}/${resultado.registro!.id}`, { forcar: true }));
        }
        return resultado;
      }}
    >
      {(form) => <CamposDoCliente form={form} comComissaoPadrao={cadastro.comComissaoPadrao} comFoto={cadastro.comFoto} />}
    </FormularioPadrao>
  );
}

/** Os blocos do painel da direita: quanto se deve, quanto já comprou (ou vendeu) e os registros. */
function MovimentoDaPessoa({ cadastro, pessoaId, historico }: { cadastro: CadastroDePessoa; pessoaId: string; historico?: HistoricoDaPessoa }) {
  return (
    <>
      <BlocoLateral titulo="Posição financeira" icone={<IconeCadastros />}>
        <PosicaoFinanceira pessoaId={pessoaId} />
      </BlocoLateral>
      {cadastro.comVendas && (
        <BlocoLateral titulo="Vendas" icone={<IconeCadastros />}>
          <ResumoDeVendas pessoaId={pessoaId} />
        </BlocoLateral>
      )}
      {cadastro.comCompras && (
        <BlocoLateral titulo="Compras" icone={<IconeCadastros />}>
          <ResumoDeCompras fornecedorId={pessoaId} />
        </BlocoLateral>
      )}
      {historico?.(pessoaId)}
    </>
  );
}

function CamposDoCliente({ form, comComissaoPadrao, comFoto }: { form: UseFormReturn<ValoresDePessoa>; comComissaoPadrao?: boolean; comFoto?: boolean }) {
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
        {comFoto && (
          <div className="sm:col-span-2 lg:col-span-3">
            <CampoDeImagem controle={form.control} nome="foto" coisa="foto" alt="Foto do cliente" descricao="Aparece na lista e no cadastro." foto />
          </div>
        )}
        <div className="sm:col-span-2 lg:col-span-3">
          <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio />
        </div>
        <CampoMascarado controle={form.control} nome="telefone" rotulo="Telefone" mascara={mascararTelefone} />
        <CampoTexto controle={form.control} nome="email" rotulo="E-mail" tipo="email" />
        <CampoMascarado controle={form.control} nome="documento" rotulo="CPF ou CNPJ" mascara={mascararDocumento} />
        {comComissaoPadrao && <CampoTexto controle={form.control} nome="comissaoPadrao" rotulo="Comissão padrão (%)" />}
      </SecaoDoFormulario>

      <SecaoDoFormulario icone={<IconePino />} titulo="Endereço" className="sm:grid-cols-12">
        <div className="sm:col-span-3">
          <CampoMascarado controle={form.control} nome="cep" rotulo="CEP" mascara={mascararCep} />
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
          <CampoSelecao controle={form.control} nome="cidade" rotulo="Cidade" digitavel opcoes={cidades.map((c) => ({ valor: c, rotulo: c }))} />
        </div>
        <div className="sm:col-span-12">
          <LocalizacaoDoEndereco form={form} statusDoCep={statusDoCep} />
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario icone={<IconeNota />} titulo="Observações">
        <div className="sm:col-span-2">
          <CampoAreaDeTexto controle={form.control} nome="observacao" rotulo="Observações" />
        </div>
      </SecaoDoFormulario>
    </>
  );
}

/** Pausa depois da última digitação antes de localizar o endereço no mapa. */
const ATRASO_DO_MAPA_MS = 900;

/** Botão "Localizar no mapa" (OpenStreetMap), o mapa com o alfinete e a mensagem da busca de CEP. */
function LocalizacaoDoEndereco({ form, statusDoCep }: { form: UseFormReturn<ValoresDePessoa>; statusDoCep: StatusDaBusca }) {
  const somenteLeitura = useSomenteLeitura();
  const notificar = useNotificar();
  const [busca, setBusca] = useState<StatusDaBusca>({ tipo: "ocioso" });
  const [oculto, setOculto] = useState(false);
  const cidade = form.watch("cidade");
  const logradouro = form.watch("logradouro");
  const bairro = form.watch("bairro");
  const latitude = Number(form.watch("latitude"));
  const longitude = Number(form.watch("longitude"));
  const temPosicao = form.watch("latitude") !== "" && form.watch("longitude") !== "" && Number.isFinite(latitude) && Number.isFinite(longitude);
  const mensagem = busca.tipo === "buscando" || busca.tipo === "erro" ? busca : statusDoCep;
  // O erro da busca (CEP não achado, mapa indisponível) sai como toast.
  const erroDaBusca = mensagem.tipo === "erro" ? mensagem.mensagem : null;
  useEffect(() => {
    if (erroDaBusca) notificar({ tipo: "erro", texto: erroDaBusca });
  }, [erroDaBusca, notificar]);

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
              aoLocalizarDeNovo={somenteLeitura ? undefined : { aoClicar: () => void localizar(), ocupado: busca.tipo === "buscando", indisponivelPorque: motivoSemEndereco }}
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
          <span aria-hidden="true" className={cn("inline-flex size-12 items-center justify-center rounded-full bg-fundo-suave text-suave transition-colors", !somenteLeitura && !motivoSemEndereco && "group-hover:bg-[color-mix(in_oklab,var(--primaria)_12%,transparent)] group-hover:text-tinta")}>
            <IconePino />
          </span>
          <span className="font-medium">{busca.tipo === "buscando" ? "Localizando..." : somenteLeitura ? "Sem localização cadastrada" : "Localizar endereço no mapa"}</span>
          {!somenteLeitura && busca.tipo !== "buscando" && <span className="text-sm text-suave">{motivoSemEndereco ?? "Clique para localizar."}</span>}
        </button>
      )}
      <p role="status" className="text-sm text-suave">
        {statusDoCep.tipo === "buscando" && busca.tipo !== "buscando" ? "Buscando o CEP..." : mensagem.tipo === "buscando" ? "Localizando..." : ""}
      </p>
    </div>
  );
}
