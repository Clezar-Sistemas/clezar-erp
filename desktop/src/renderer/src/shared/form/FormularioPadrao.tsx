import { mensagensDeErro } from "./erros";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useForm, type DefaultValues, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/shared/ui/button";
import { IconeEsquerda, IconeFechar, IconeSalvar } from "@/shared/ui/icones";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { useNotificar } from "@/shared/ui/Toasts";
import { useBloqueioDeNavegacao } from "@/app/navegacao";
import { PainelLateral, colunasComPainel } from "@/shared/ui/PainelLateral";
import { cn } from "@/shared/lib/utils";
import { SecoesContexto, SomenteLeituraProvider } from "./contexto";
import { useSecoesDoFormulario } from "./useSecoesDoFormulario";
import { useRegistrarVoltar } from "@/shared/ui/VoltarDoDesvio";

z.config(z.locales.ptBR());

export type ResultadoDoSalvar = { ok: true } | { ok: false; erro?: string; campos?: Record<string, string> };

interface Props<T extends FieldValues> {
  titulo: string;
  schema: z.ZodType<T, T>;
  valoresIniciais: DefaultValues<T>;
  aoSalvar: (valores: T) => Promise<ResultadoDoSalvar>;
  /** Consulta: campos desabilitados, sem salvar, com aviso "Somente leitura". */
  somenteLeitura?: boolean;
  /** Texto do botão principal ("Cadastrar cliente", "Salvar alterações"). Por padrão, "Salvar". */
  rotuloSalvar?: string;
  /**
   * O que "Cancelar" faz: sai da tela (se há alterações, a navegação pergunta antes de descartar).
   * Sem isto, o botão vira "Descartar" e só desfaz as alterações.
   */
  aoCancelar?: () => void;
  /** Edição: "Salvar" fica habilitado mesmo sem alterações (salvar e sair da tela). Por padrão, só com alterações. */
  salvarSemAlteracoes?: boolean;
  /** O que o ícone de voltar faz (consulta: sai da tela e volta para a de origem). Sem ele, vale `aoCancelar`; sem os dois, não há ícone. */
  voltar?: () => void;
  /** Botões extras no rodapé, antes de Cancelar e Salvar (na consulta: "Editar"). */
  acoes?: ReactNode;
  /** Bloco acima das seções (avisos). */
  cabecalho?: ReactNode;
  /** O painel da direita (situação, foto, detalhes do registro): recolhe para o lado. Sem ele, o formulário ocupa a tela toda. */
  lateral?: ReactNode;
  children: (form: UseFormReturn<T>) => ReactNode;
}

/**
 * Formulário padrão: validação com Zod (mensagens em português), erros do servidor nos campos, salvar com
 * ações indisponíveis explicadas e confirmação ao sair com alterações não salvas.
 */
export function FormularioPadrao<T extends FieldValues>({
  titulo,
  schema,
  valoresIniciais,
  aoSalvar,
  somenteLeitura = false,
  rotuloSalvar = "Salvar",
  aoCancelar,
  acoes,
  voltar,
  salvarSemAlteracoes = false,
  cabecalho,
  lateral,
  children,
}: Props<T>) {
  const form = useForm<T>({
    resolver: zodResolver(schema as never) as never,
    defaultValues: valoresIniciais,
    mode: "onBlur",
  });
  const [salvando, setSalvando] = useState(false);
  const [lateralRecolhida, setLateralRecolhida] = useState(false);
  const confirmar = useConfirmar();
  const notificar = useNotificar();
  const { isDirty } = form.formState;
  const emAndamento = useRef(false);
  const { secoes, secaoAtual, controle, irParaSecao, abrirSecoesComErro } = useSecoesDoFormulario();
  // Na consulta, `voltar` sai sem perguntar nada; nos demais, vale o que "Cancelar" faz (sair da tela, com a pergunta se houver alterações).
  const aoVoltar = voltar ?? aoCancelar;
  useRegistrarVoltar(Boolean(aoVoltar));

  useBloqueioDeNavegacao(isDirty && !somenteLeitura);

  // Depois de tentar salvar com erros (ou com erro vindo do servidor), abre as seções recolhidas que têm campo com erro.
  const { submitCount, errors } = form.formState;
  useEffect(() => {
    if (submitCount > 0) abrirSecoesComErro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitCount, errors]);

  // Toda validação sai como toast (o campo só fica marcado em vermelho). Cada mensagem avisa uma vez enquanto durar; ao tentar salvar de novo
  // com o mesmo erro, avisa outra vez.
  const avisadas = useRef(new Set<string>());
  const ultimaTentativa = useRef(0);
  useEffect(() => {
    if (ultimaTentativa.current !== submitCount) {
      ultimaTentativa.current = submitCount;
      avisadas.current.clear();
    }
    const atuais = mensagensDeErro(errors);
    for (const mensagem of atuais) if (!avisadas.current.has(mensagem)) notificar({ tipo: "erro", texto: mensagem });
    avisadas.current = atuais;
  }, [submitCount, errors, notificar]);

  const salvar = form.handleSubmit(async (valores) => {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setSalvando(true);
    try {
      const resultado = await aoSalvar(valores);
      if (resultado.ok) {
        form.reset(valores);
        notificar({ tipo: "sucesso", texto: "Alterações salvas." });
        return;
      }
      for (const [campo, mensagem] of Object.entries(resultado.campos ?? {})) {
        form.setError(campo as Path<T>, {
          type: "servidor",
          message: mensagem,
        });
      }
      if (resultado.erro || !resultado.campos) notificar({ tipo: "erro", texto: resultado.erro ?? "Não foi possível salvar." });
    } finally {
      emAndamento.current = false;
      setSalvando(false);
    }
  });

  async function descartar() {
    const sim = await confirmar({
      titulo: "Descartar alterações?",
      mensagem: "Os campos voltam aos valores salvos.",
      confirmar: "Descartar",
      perigo: true,
    });
    if (sim) {
      form.reset();
    }
  }

  const motivoSalvar = salvando ? "Salvando..." : !isDirty && !salvarSemAlteracoes ? "Nenhuma alteração para salvar." : undefined;

  return (
    <SomenteLeituraProvider value={somenteLeitura}>
      <SecoesContexto.Provider value={controle}>
        <form
          className="flex min-h-full flex-col bg-fundo-suave"
          onSubmit={(e) => void salvar(e)}
          noValidate
          aria-label={titulo}
          aria-busy={salvando}
        >
          <div className="sticky top-0 z-10 border-b border-borda bg-cartao">
            {/* Três colunas (voltar | abas | estado): as abas ficam sempre no centro, e "Não salvo" não as empurra de lado ao aparecer. */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-3 px-6 py-2.5">
              <div className="flex items-center">
                {/* Voltar é um ícone na ponta esquerda da barra, em todo cadastro (novo, consulta e edição): sai da tela e volta para
                  a de origem. Na edição, a navegação pergunta antes se houver alterações. */}
                {aoVoltar && (
                  <Button
                    type="button"
                    variante="fantasma"
                    className="-ml-3 size-10 shrink-0 px-0 [&_svg]:size-[22px]"
                    aria-label="Voltar"
                    title="Voltar"
                    onClick={() => void aoVoltar()}
                  >
                    <IconeEsquerda />
                  </Button>
                )}
              </div>
              {/* A barra mostra a seção mesmo quando é uma só ("Dados da categoria"): o título fica sempre à vista no topo. */}
              {secoes.length > 0 ? (
                <nav aria-label="Seções do formulário" className="flex min-w-0 gap-1 overflow-x-auto">
                  {secoes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-current={secaoAtual === s.id ? "true" : undefined}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm text-suave transition-colors hover:text-texto aria-current:bg-[color-mix(in_oklab,var(--primaria)_8%,transparent)] aria-current:font-medium aria-current:text-tinta [&_svg]:size-4"
                      onClick={() => irParaSecao(s.id)}
                    >
                      {s.icone}
                      {s.titulo}
                    </button>
                  ))}
                </nav>
              ) : (
                <span />
              )}
              <div className="flex items-center justify-end">
                {somenteLeitura ? (
                  <span className="rounded-full bg-fundo-suave px-2.5 py-0.5 text-xs text-suave">Somente leitura</span>
                ) : (
                  isDirty && (
                    <span className="flex items-center gap-1.5 text-xs text-alerta" aria-live="polite">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-alerta" />
                      Não salvo
                    </span>
                  )
                )}
              </div>
            </div>
          </div>

          <div className={cn("flex-1", lateral ? colunasComPainel(lateralRecolhida) : "flex flex-col")}>
            {/* A área é um "container": em tela bem larga as seções passam a ficar lado a lado (duas por linha), cada uma com seus 2 campos. */}
            <div className="@container min-w-0 px-6 py-8">
              <div className="mx-auto flex w-full max-w-4xl flex-col gap-12 @[1650px]:grid @[1650px]:max-w-[110rem] @[1650px]:grid-cols-2 @[1650px]:items-start @[1650px]:gap-x-16">
                <h2 className="sr-only">{titulo}</h2>
                {cabecalho && <div className="col-span-full flex flex-col gap-3">{cabecalho}</div>}
                {children(form)}
              </div>
            </div>
            {lateral && (
              <PainelLateral titulo="Detalhes" recolhida={lateralRecolhida} aoAlternar={() => setLateralRecolhida((r) => !r)}>
                {lateral}
              </PainelLateral>
            )}
          </div>

          {/* As ações ficam no rodapé, presas à base da tela quando o formulário é longo: Cancelar e Salvar (na consulta, o que vier
              em `acoes`, como "Editar"). A barra de cima fica só com o voltar, as seções e o estado ("Não salvo"). */}
          {(acoes || !somenteLeitura) && (
            <div data-rodape-do-formulario="" className="sticky bottom-0 z-10 border-t border-borda bg-cartao">
              <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-center gap-3 px-6 py-3">
                {acoes}
                {!somenteLeitura && (
                  <>
                    <Button
                      type="button"
                      variante="fantasma"
                      className="gap-2 [&_svg]:size-4"
                      lado="acima"
                      motivoDesabilitado={aoCancelar || (isDirty && !salvando) ? undefined : "Não há alterações para descartar."}
                      onClick={() => void (aoCancelar ? aoCancelar() : descartar())}
                    >
                      <IconeFechar />
                      {aoCancelar ? "Cancelar" : "Descartar"}
                    </Button>
                    <Button type="submit" className="gap-2 [&_svg]:size-4" lado="acima" motivoDesabilitado={motivoSalvar}>
                      <IconeSalvar />
                      {salvando ? "Salvando..." : rotuloSalvar}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </form>
      </SecoesContexto.Provider>
    </SomenteLeituraProvider>
  );
}
