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
import { SomenteLeituraProvider } from "./contexto";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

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
  /** Botões extras na barra do topo, antes de Cancelar e Salvar (na consulta: "Editar"). */
  acoes?: ReactNode;
  /** O que a barra do topo mostra ao lado do voltar ("Novo produto"). */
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

  const { submitCount, errors } = form.formState;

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
      <form
        className="flex min-h-full flex-col bg-fundo-suave"
        onSubmit={(e) => void salvar(e)}
        noValidate
        aria-label={titulo}
        aria-busy={salvando}
      >
        {/* A barra do topo, presa: voltar e título à esquerda; o estado ("Não salvo") e as ações à direita. */}
        <div data-barra-do-formulario="" className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-borda bg-cartao px-6 py-2.5">
          {aoVoltar ? (
            <Button type="button" variante="fantasma" tamanho="pequeno" className="-ml-3 shrink-0 [&_svg]:size-5" aria-label="Voltar" title="Voltar" onClick={() => void aoVoltar()}>
              <IconeEsquerda />
            </Button>
          ) : (
            <VoltarDoDesvio />
          )}
          {tituloNaBarra && <span aria-hidden="true" className="min-w-0 truncate text-sm font-medium">{tituloNaBarra}</span>}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {somenteLeitura ? (
              <span className="rounded-full bg-fundo-suave px-2.5 py-0.5 text-xs text-suave">Somente leitura</span>
            ) : (
              isDirty && (
                <span className="flex items-center gap-1.5 pr-1 text-xs text-alerta" aria-live="polite">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-alerta" />
                  Não salvo
                </span>
              )
            )}
            {acoes}
            {!somenteLeitura && (
              <>
                <Button
                  type="button"
                  variante="fantasma"
                  tamanho="pequeno"
                  className="gap-2 [&_svg]:size-4"
                  dica="fim"
                  motivoDesabilitado={aoCancelar || (isDirty && !salvando) ? undefined : "Não há alterações para descartar."}
                  onClick={() => void (aoCancelar ? aoCancelar() : descartar())}
                >
                  <IconeFechar />
                  {aoCancelar ? "Cancelar" : "Descartar"}
                </Button>
                <Button type="submit" tamanho="pequeno" className="gap-2 [&_svg]:size-4" dica="fim" motivoDesabilitado={motivoSalvar}>
                  <IconeSalvar />
                  {salvando ? "Salvando..." : rotuloSalvar}
                </Button>
              </>
            )}
          </div>
        </div>

        <div className={cn("flex-1", lateral ? colunasComPainel(lateralRecolhida) : "flex flex-col")}>
          <div className="@container min-w-0 px-6 py-8">
            <div className={cn("mx-auto flex w-full flex-col gap-6", largo ? "max-w-5xl" : "max-w-[46.5rem]")}>
              <h2 className="sr-only">{titulo}</h2>
              {cabecalho && <div className="flex flex-col gap-3">{cabecalho}</div>}
              {children(form)}
            </div>
          </div>
          {lateral && (
            <PainelLateral titulo="Detalhes" recolhida={lateralRecolhida} aoAlternar={() => setLateralRecolhida((r) => !r)}>
              {lateral}
            </PainelLateral>
          )}
        </div>
      </form>
    </SomenteLeituraProvider>
  );
}
