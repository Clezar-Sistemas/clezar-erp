import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState, type ReactNode } from "react";
import { useForm, type DefaultValues, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Cartao } from "@/components/ui/cartao";
import { useConfirmar } from "@/components/Confirmacao";
import { useNotificar } from "@/components/Toasts";
import { useAtalho } from "@/lib/atalhos";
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
  children: (form: UseFormReturn<T>) => ReactNode;
}

/**
 * Formulário padrão: validação com Zod (mensagens em português), erros do servidor nos campos, salvar com
 * Ctrl/Cmd+S, ações indisponíveis explicadas e confirmação ao sair com alterações não salvas.
 */
export function FormularioPadrao<T extends FieldValues>({ titulo, schema, valoresIniciais, aoSalvar, somenteLeitura = false, children }: Props<T>) {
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

  return (
    <SomenteLeituraProvider value={somenteLeitura}>
      <Cartao className="max-w-2xl">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          {somenteLeitura && <span className="rounded-padrao border border-borda-forte px-2 py-0.5 text-xs text-suave">Somente leitura</span>}
        </div>
        <form className="mt-4 flex flex-col gap-4" onSubmit={(e) => void salvar(e)} noValidate aria-busy={salvando}>
          {children(form)}
          {erroGeral && (
            <p role="alert" className="rounded-padrao border border-perigo bg-perigo-suave px-3 py-2 text-sm text-perigo">
              {erroGeral}
            </p>
          )}
          {!somenteLeitura && (
            <div className="flex justify-end gap-2">
              <Button type="button" variante="contorno" dica="fim" motivoDesabilitado={isDirty && !salvando ? undefined : "Não há alterações para descartar."} onClick={() => void descartar()}>
                Descartar
              </Button>
              <Button type="submit" dica="fim" motivoDesabilitado={motivoSalvar}>
                {salvando ? "Salvando..." : "Salvar"}
              </Button>
            </div>
          )}
        </form>
      </Cartao>
    </SomenteLeituraProvider>
  );
}
