import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Cartao } from "@/components/ui/cartao";
import { Input, Label } from "@/components/ui/campos";
import type { ResultadoAcao } from "@shared/tipos";

export interface CampoForm {
  nome: string;
  rotulo: string;
  tipo?: "text" | "password";
  autoComplete?: string;
}

interface Props {
  titulo: string;
  descricao?: string;
  campos: CampoForm[];
  acao: string;
  aoEnviar: (valores: Record<string, string>) => Promise<ResultadoAcao>;
  rodape?: ReactNode;
  validar?: (valores: Record<string, string>) => string | null;
}

/** Formulário padrão de uma etapa: estado de envio, erro do servidor e bloqueio de duplo clique. */
export function Formulario({ titulo, descricao, campos, acao, aoEnviar, rodape, validar }: Props) {
  const [valores, setValores] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    const invalido = validar?.(valores) ?? null;
    if (invalido) {
      setErro(invalido);
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await aoEnviar(valores);
    setEnviando(false);
    if (!resultado.ok) setErro(resultado.erro);
  }

  return (
    <main className="flex h-full items-center justify-center p-6">
      <Cartao>
        <h1 className="text-xl font-semibold">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-suave">{descricao}</p>}
        <form className="mt-6 flex flex-col gap-4" onSubmit={enviar} noValidate>
          {campos.map((campo, indice) => (
            <div key={campo.nome} className="flex flex-col gap-1.5">
              <Label htmlFor={campo.nome}>{campo.rotulo}</Label>
              <Input
                id={campo.nome}
                type={campo.tipo ?? "text"}
                autoComplete={campo.autoComplete}
                autoFocus={indice === 0}
                disabled={enviando}
                value={valores[campo.nome] ?? ""}
                onChange={(e) => setValores((v) => ({ ...v, [campo.nome]: e.target.value }))}
              />
            </div>
          ))}
          {erro && (
            <p role="alert" className="text-sm text-perigo">
              {erro}
            </p>
          )}
          <Button type="submit" disabled={enviando}>
            {enviando ? "Aguarde..." : acao}
          </Button>
        </form>
        {rodape && <div className="mt-4 text-sm">{rodape}</div>}
      </Cartao>
    </main>
  );
}
