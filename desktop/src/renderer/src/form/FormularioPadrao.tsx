import { zodResolver } from "@hookform/resolvers/zod";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { IconeEsquerda, IconeFechar, IconeSalvar } from "@/components/icones";
import { useConfirmar } from "@/components/Confirmacao";
import { useNotificar } from "@/components/Toasts";
import { useBloqueioDeNavegacao } from "@/lib/navegacao";
import { cn } from "@/lib/utils";
import {
  SecoesContexto,
  SomenteLeituraProvider,
  type SecaoRegistrada,
} from "./contexto";

z.config(z.locales.ptBR());

export type ResultadoDoSalvar =
  { ok: true } | { ok: false; erro?: string; campos?: Record<string, string> };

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
  /** Botão "Voltar" na ponta esquerda da barra (consulta): sai da tela e volta para a de origem. */
  voltar?: () => void;
  /** Botões extras na barra do topo (ex.: "Editar" e "Desativar" na consulta). */
  acoes?: ReactNode;
  /** Bloco acima das seções (avisos). */
  cabecalho?: ReactNode;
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
  children,
}: Props<T>) {
  const form = useForm<T>({
    resolver: zodResolver(schema as never) as never,
    defaultValues: valoresIniciais,
    mode: "onBlur",
  });
  const [salvando, setSalvando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const confirmar = useConfirmar();
  const notificar = useNotificar();
  const { isDirty } = form.formState;
  const emAndamento = useRef(false);
  const [secoes, setSecoes] = useState<SecaoRegistrada[]>([]);
  const [secaoAtual, setSecaoAtual] = useState<string | null>(null);
  // Depois de clicar num atalho, a seção clicada fica marcada até a pessoa rolar por conta própria
  // (a rolagem suave passa por outras seções, e as últimas seções nem chegam ao topo da tela).
  const fixadaPeloClique = useRef(false);

  const registrarSecao = useCallback((secao: SecaoRegistrada) => {
    setSecoes((lista) =>
      lista.some((s) => s.id === secao.id)
        ? lista.map((s) => (s.id === secao.id ? secao : s))
        : [...lista, secao],
    );
    return () => setSecoes((lista) => lista.filter((s) => s.id !== secao.id));
  }, []);

  // Destaca no atalho a seção que está na parte de cima da tela.
  useEffect(() => {
    if (secoes.length < 2 || typeof IntersectionObserver === "undefined")
      return;
    const soltar = () => {
      fixadaPeloClique.current = false;
    };
    const eventos = ["wheel", "touchmove", "keydown"] as const;
    for (const e of eventos) window.addEventListener(e, soltar, { passive: true, capture: true });
    const visiveis = new Set<string>();
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas)
          e.isIntersecting
            ? visiveis.add(e.target.id)
            : visiveis.delete(e.target.id);
        const primeira = secoes.find((s) => visiveis.has(s.id));
        if (primeira && !fixadaPeloClique.current) setSecaoAtual(primeira.id);
      },
      { rootMargin: "-90px 0px -55% 0px" },
    );
    for (const s of secoes) {
      const el = document.getElementById(s.id);
      if (el) observador.observe(el);
    }
    return () => {
      observador.disconnect();
      for (const e of eventos) window.removeEventListener(e, soltar, { capture: true });
    };
  }, [secoes]);

  function irParaSecao(id: string) {
    fixadaPeloClique.current = true;
    setSecaoAtual(id);
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  useBloqueioDeNavegacao(isDirty && !somenteLeitura);

  const salvar = form.handleSubmit(async (valores) => {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setSalvando(true);
    setErroGeral(null);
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
      setErroGeral(
        resultado.erro ??
          (resultado.campos
            ? "Corrija os campos indicados."
            : "Não foi possível salvar."),
      );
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
      setErroGeral(null);
    }
  }

  const motivoSalvar = salvando
    ? "Salvando..."
    : !isDirty && !salvarSemAlteracoes
      ? "Nenhuma alteração para salvar."
      : undefined;

  return (
    <SomenteLeituraProvider value={somenteLeitura}>
      <SecoesContexto.Provider value={registrarSecao}>
        <form
          className="flex min-h-full flex-col bg-fundo-suave"
          onSubmit={(e) => void salvar(e)}
          noValidate
          aria-label={titulo}
          aria-busy={salvando}
        >
          <div className="sticky top-0 z-10 border-b border-borda bg-cartao">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-6 py-2.5">
              {secoes.length > 1 ? (
                <nav aria-label="Seções do formulário" className="-ml-2 mr-auto flex min-w-0 gap-1 overflow-x-auto">
                  {secoes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-current={secaoAtual === s.id ? "true" : undefined}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm text-suave transition-colors hover:text-texto aria-[current=true]:bg-[color-mix(in_oklab,var(--primaria)_12%,transparent)] aria-[current=true]:font-medium aria-[current=true]:text-primaria [&_svg]:size-4"
                      onClick={() => irParaSecao(s.id)}
                    >
                      {s.icone}
                      {s.titulo}
                    </button>
                  ))}
                </nav>
              ) : (
                <span className="mr-auto" />
              )}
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
              {/* Voltar fica à esquerda das demais ações (Voltar | Editar): é o que remete a "voltar". */}
              {voltar && (
                <Button type="button" variante="contorno" className="gap-2 [&_svg]:size-4" onClick={voltar}>
                  <IconeEsquerda />
                  Voltar
                </Button>
              )}
              {acoes}
              {!somenteLeitura && (
                <>
                  <Button
                    type="button"
                    variante="fantasma"
                    className="gap-2 [&_svg]:size-4"
                    dica="fim"
                    motivoDesabilitado={aoCancelar || (isDirty && !salvando) ? undefined : "Não há alterações para descartar."}
                    onClick={() => void (aoCancelar ? aoCancelar() : descartar())}
                  >
                    <IconeFechar />
                    {aoCancelar ? "Cancelar" : "Descartar"}
                  </Button>
                  <Button type="submit" dica="fim" className="gap-2 [&_svg]:size-4" motivoDesabilitado={motivoSalvar}>
                    <IconeSalvar />
                    {salvando ? "Salvando..." : rotuloSalvar}
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-6 py-6">
            <h2 className="sr-only">{titulo}</h2>
            {cabecalho}
            {children(form)}
            {erroGeral && (
              <p
                role="alert"
                className="mt-2 rounded-padrao border border-perigo bg-perigo-suave px-3 py-2 text-sm text-perigo"
              >
                {erroGeral}
              </p>
            )}
          </div>
        </form>
      </SecoesContexto.Provider>
    </SomenteLeituraProvider>
  );
}
