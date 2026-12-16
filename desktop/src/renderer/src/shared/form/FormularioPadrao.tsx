import { mensagensDeErro } from "./erros";
import { zodResolver } from "@hookform/resolvers/zod";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useForm, type DefaultValues, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/shared/ui/button";
import { IconeEsquerda, IconeFechar, IconeSalvar } from "@/shared/ui/icones";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { useNotificar } from "@/shared/ui/Toasts";
import { useBloqueioDeNavegacao } from "@/app/navegacao";
import { PainelLateral } from "@/shared/ui/PainelLateral";
import { cn } from "@/shared/lib/utils";
import { SomenteLeituraProvider } from "./contexto";
import { useFocoNoPrimeiroCampo } from "./useFocoNoPrimeiroCampo";
import { DesvioContexto, VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { useAtalho } from "@/app/atalhos";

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
  /** O que o ícone de voltar faz (consulta: sai da tela e volta para a de origem). Sem ele, vale `aoCancelar`; sem os dois, vale o desvio. */
  voltar?: () => void;
  /** Botões extras no rodapé, antes de Cancelar e Salvar (na consulta: "Editar"). */
  acoes?: ReactNode;
  /** O título mostrado ao lado do voltar ("Novo produto"). */
  tituloNaBarra?: string;
  /** Formulário com uma coluna extra ao lado (fotos): ocupa mais largura. */
  largo?: boolean;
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
  tituloNaBarra,
  largo = false,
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
  // Na consulta, `voltar` sai sem perguntar nada; nos demais, vale o que "Cancelar" faz (sair da tela, com a pergunta se houver alterações).
  const aoVoltar = voltar ?? aoCancelar;

  useBloqueioDeNavegacao(isDirty && !somenteLeitura);
  const areaDosCampos = useFocoNoPrimeiroCampo(!somenteLeitura);

  const { submitCount, errors } = form.formState;

  // Toda validação sai como toast (o campo só fica marcado em vermelho). Cada mensagem avisa uma vez enquanto durar; ao tentar salvar de novo
  // com o mesmo erro, avisa outra vez. Antes de tentar salvar, só avisa quem continua nos campos: sair do campo para mudar de tela (menu,
  // aba, Voltar, Cancelar) não é erro de preenchimento.
  const avisadas = useRef(new Set<string>());
  const ultimaTentativa = useRef(0);
  useEffect(() => {
    if (ultimaTentativa.current !== submitCount) {
      ultimaTentativa.current = submitCount;
      avisadas.current.clear();
    }
    // Um instante depois: no clique, o campo antigo perde o foco antes de o novo ganhar, e só então dá para saber para onde se foi.
    const espera = setTimeout(() => {
      const atuais = mensagensDeErro(errors);
      const avisar = submitCount > 0 || Boolean(areaDosCampos.ref.current?.contains(document.activeElement));
      if (avisar) for (const mensagem of atuais) if (!avisadas.current.has(mensagem)) notificar({ tipo: "erro", texto: mensagem });
      // O que não foi avisado agora continua podendo avisar depois.
      avisadas.current = avisar ? atuais : new Set([...atuais].filter((m) => avisadas.current.has(m)));
    });
    return () => clearTimeout(espera);
  }, [submitCount, errors, notificar, areaDosCampos.ref]);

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

  const motivoSalvar = !isDirty && !salvarSemAlteracoes ? "Nenhuma alteração para salvar." : undefined;

  // Atalhos: salvar (só quando o botão estaria habilitado) e voltar. Só valem com o cursor neste formulário, que vence o da tela de baixo quando há um painel por cima.
  const formulario = useRef<HTMLFormElement>(null);
  const desvio = useContext(DesvioContexto);
  useAtalho("salvar", () => void salvar(), { ativo: !somenteLeitura && !motivoSalvar && !salvando, escopo: formulario });
  useAtalho("voltar", () => void (aoVoltar ? aoVoltar() : desvio?.voltar()), { ativo: Boolean(aoVoltar ?? desvio), escopo: formulario });

  return (
    <SomenteLeituraProvider value={somenteLeitura}>
      <form
        ref={formulario}
        className="flex min-h-full flex-col bg-fundo-suave"
        onSubmit={(e) => void salvar(e)}
        noValidate
        aria-label={titulo}
        aria-busy={salvando}
      >
        {/* Três colunas: os campos ficam no meio da tela inteira e não andam quando o painel abre ou recolhe (a coluna dele é sempre
            reservada). Só em tela estreita eles deixam o centro, para dar lugar ao painel. */}
        <div
          className={cn(
            "grid flex-1 grid-cols-1 grid-rows-[auto_1fr_auto]",
            largo ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,67rem)_minmax(var(--painel),1fr)]" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,49.5rem)_minmax(var(--painel),1fr)]",
            lateral ? "[--painel:21rem]" : "[--painel:0px]",
          )}
        >
          {/* No alto da própria tela, sem faixa: voltar, o título e o estado. Fica preso para o voltar estar sempre à mão. */}
          <div data-cabecalho-do-formulario="" className="superficie-de-trabalho sticky top-0 z-10 row-start-1 flex flex-wrap items-center gap-3 px-6 py-3 lg:col-span-3">
            {aoVoltar ? (
              <Button type="button" variante="fantasma" className="-ml-2 size-10 shrink-0 rounded-full px-0 [&_svg]:size-[22px]" aria-label="Voltar" title="Voltar" onClick={() => void aoVoltar()}>
                <IconeEsquerda />
              </Button>
            ) : (
              <VoltarDoDesvio />
            )}
            {tituloNaBarra && (
              <span aria-hidden="true" className="min-w-0 truncate text-lg font-semibold">
                {tituloNaBarra}
              </span>
            )}
            {somenteLeitura ? (
              <span className="rounded-full bg-campo px-2.5 py-0.5 text-xs text-suave">Somente leitura</span>
            ) : (
              isDirty && (
                <span className="flex items-center gap-1.5 text-xs text-alerta" aria-live="polite">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-alerta" />
                  Não salvo
                </span>
              )
            )}
          </div>
          <div
            {...areaDosCampos}
            className="@container row-start-2 min-w-0 px-6 pb-8 pt-4 lg:col-start-2"
          >
            <div className={cn("mx-auto flex w-full flex-col gap-6", largo ? "max-w-5xl" : "max-w-[46.5rem]")}>
              <h2 className="sr-only">{titulo}</h2>
              {/* Sem caixa própria: o cabeçalho quase sempre traz só o título para leitores de tela, e uma caixa vazia abriria um vão no alto. */}
              {cabecalho}
              {children(form)}
            </div>
          </div>
          {/* Abaixo do título, solto por uma sombra (sem linha, que acabaria de repente no alto); os blocos são faixas separadas por uma linha fina. */}
          {lateral && (
            <div className={cn("row-start-3 grid min-w-0 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:col-start-3 lg:row-start-2 lg:justify-self-end [&>aside>div]:lg:top-20 [&>aside]:lg:rounded-tl-3xl [&>aside]:lg:border-l-0 [&>aside]:lg:shadow-[0_0_32px_-12px_rgb(0_0_0/0.22)] [:root[data-tema=escuro]_&>aside]:lg:shadow-[0_0_32px_-10px_rgb(0_0_0/0.8)]", lateralRecolhida ? "lg:w-[3.25rem]" : "lg:w-[21rem]")}>
              <PainelLateral titulo="Detalhes" semCabecalho recolhida={lateralRecolhida} aoAlternar={() => setLateralRecolhida((r) => !r)}>
                {/* O título do primeiro bloco deixa livre o canto do botão de recolher. */}
                <div className="flex flex-col [&>section:first-child]:pt-0 [&>section:first-child>h2]:pr-10 [&>section:last-child]:border-b-0 [&>section]:border-b [&>section]:border-borda [&>section]:py-6">{lateral}</div>
              </PainelLateral>
            </div>
          )}
        </div>
        {/* As ações ficam embaixo, presas ao pé da tela, como nas telas em passos. */}
        {(!somenteLeitura || acoes) && (
          <div data-rodape-do-formulario="" className="superficie-de-trabalho sticky bottom-0 z-10 flex flex-wrap items-center justify-center gap-3 border-t border-borda px-6 py-3">
            {acoes}
            {!somenteLeitura && (
              <>
                <Button
                  type="button"
                  variante="fantasma"
                  className="gap-2 [&_svg]:size-4"
                  lado="acima"
                  motivoDesabilitado={aoCancelar || isDirty ? undefined : "Não há alterações para descartar."}
                  disabled={!aoCancelar && salvando}
                  onClick={() => void (aoCancelar ? aoCancelar() : descartar())}
                >
                  <IconeFechar />
                  {aoCancelar ? "Cancelar" : "Descartar"}
                </Button>
                <Button type="submit" className="gap-2 [&_svg]:size-4" lado="acima" ocupado={salvando} motivoDesabilitado={motivoSalvar}>
                  <IconeSalvar />
                  {/* Os dois textos ocupam o mesmo lugar: o botão tem a largura do maior e não pula ao trocar. */}
                  <span className="inline-grid">
                    <span aria-hidden={salvando} className={cn("col-start-1 row-start-1", salvando && "invisible")}>{rotuloSalvar}</span>
                    <span aria-hidden={!salvando} className={cn("col-start-1 row-start-1", !salvando && "invisible")}>Salvando...</span>
                  </span>
                </Button>
              </>
            )}
          </div>
        )}
      </form>
    </SomenteLeituraProvider>
  );
}
