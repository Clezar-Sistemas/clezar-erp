import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState, type ReactNode } from "react";
import { useForm, type DefaultValues, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { useConfirmar } from "@/components/Confirmacao";
import { useNotificar } from "@/components/Toasts";
import { ehMac, rotuloDeTeclas, useAtalho } from "@/lib/atalhos";
import { useBloqueioDeNavegacao } from "@/lib/navegacao";
import { SomenteLeituraProvider } from "./contexto";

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
   * O que "Cancelar (Esc)" faz: sai da tela (se há alterações, a navegação pergunta antes de descartar).
   * Sem isto, o botão vira "Descartar" e só desfaz as alterações.
   */
  aoCancelar?: () => void;
  /** Botões extras na barra do topo (ex.: "Editar" e "Desativar" na consulta). */
  acoes?: ReactNode;
  /** Bloco acima das seções (título do registro, avisos). */
  cabecalho?: ReactNode;
  children: (form: UseFormReturn<T>) => ReactNode;
}

/**
 * Formulário padrão: validação com Zod (mensagens em português), erros do servidor nos campos, salvar com
 * Ctrl/Cmd+S, ações indisponíveis explicadas e confirmação ao sair com alterações não salvas.
 */
export function FormularioPadrao<T extends FieldValues>({ titulo, schema, valoresIniciais, aoSalvar, somenteLeitura = false, rotuloSalvar = "Salvar", aoCancelar, acoes, cabecalho, children }: Props<T>) {
  const form = useForm<T>({ resolver: zodResolver(schema as never) as never, defaultValues: valoresIniciais, mode: "onBlur" });
  const [salvando, setSalvando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const confirmar = useConfirmar();
  const notificar = useNotificar();
  const { isDirty } = form.formState;
  const emAndamento = useRef(false);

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
        form.setError(campo as Path<T>, { type: "servidor", message: mensagem });
      }
      setErroGeral(resultado.erro ?? (resultado.campos ? "Corrija os campos indicados." : "Não foi possível salvar."));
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

  useAtalho(somenteLeitura ? null : { teclas: "mod+s", descricao: "Salvar", acao: () => void salvar(), emCampos: true });

  const motivoSalvar = salvando ? "Salvando..." : !isDirty ? "Nenhuma alteração para salvar." : undefined;
  const mac = ehMac();

  return (
    <SomenteLeituraProvider value={somenteLeitura}>
      <form
        className="flex min-h-full flex-col bg-cartao"
        onSubmit={(e) => void salvar(e)}
        // Esc cancela quando o foco está no formulário (os diálogos têm o próprio Esc e ficam fora dele).
        onKeyDown={(e) => {
          if (e.key === "Escape" && !somenteLeitura && !e.defaultPrevented) void (aoCancelar ? aoCancelar() : descartar());
        }}
        noValidate
        aria-label={titulo}
        aria-busy={salvando}
      >
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-end gap-2 border-b border-borda bg-cartao px-6 py-2">
          {somenteLeitura ? (
            <span className="rounded-padrao border border-borda-forte px-2 py-0.5 text-xs text-suave">Somente leitura</span>
          ) : (
            <span className="mr-1 flex items-center gap-1.5 text-sm text-suave" aria-live="polite">
              <span aria-hidden="true" className={isDirty ? "size-2 rounded-full bg-alerta" : "size-2 rounded-full bg-sucesso"} />
              {isDirty ? "Não salvo" : "Sem alterações"}
            </span>
          )}
          {acoes}
          {!somenteLeitura && (
            <>
              <Button
                type="button"
                variante="contorno"
                dica="fim"
                motivoDesabilitado={aoCancelar || (isDirty && !salvando) ? undefined : "Não há alterações para descartar."}
                onClick={() => void (aoCancelar ? aoCancelar() : descartar())}
              >
                {aoCancelar ? "Cancelar" : "Descartar"}
                {aoCancelar && <kbd aria-hidden="true" className="ml-1.5 text-xs text-suave">(Esc)</kbd>}
              </Button>
              <Button type="submit" dica="fim" motivoDesabilitado={motivoSalvar}>
                {salvando ? "Salvando..." : rotuloSalvar}
                <kbd aria-hidden="true" className="ml-1.5 text-xs opacity-80">
                  ({rotuloDeTeclas("mod+s", mac)})
                </kbd>
              </Button>
            </>
          )}
        </div>

        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-2 px-6 py-6">
          <h2 className="sr-only">{titulo}</h2>
          {cabecalho}
          {children(form)}
          {erroGeral && (
            <p role="alert" className="mt-2 rounded-padrao border border-perigo bg-perigo-suave px-3 py-2 text-sm text-perigo">
              {erroGeral}
            </p>
          )}
        </div>
      </form>
    </SomenteLeituraProvider>
  );
}
