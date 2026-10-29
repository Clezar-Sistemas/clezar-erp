import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Cartao } from "@/components/ui/cartao";
import { CampoSenha, Input, Label } from "@/components/ui/campos";
import { Marca, Mascote } from "@/components/Mascote";
import { ToggleTema } from "@/components/ToggleTema";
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
    <main className="relative flex h-full items-center justify-center bg-moldura p-6">
      <div className="arrastavel absolute inset-x-0 top-0 h-14" aria-hidden="true" />
      <ToggleTema className="absolute right-4 top-4" />
      <Cartao>
        <div className="flex flex-col items-center text-center">
          <Mascote className="size-32" />
          <Marca className="mt-1 text-3xl" />
          <h1 className="mt-4 text-base font-medium">{titulo}</h1>
          {descricao && <p className="mt-1 text-sm text-suave">{descricao}</p>}
        </div>
        <form className="mt-6 flex flex-col gap-4" onSubmit={enviar} noValidate>
          {campos.map((campo, indice) => (
            <div key={campo.nome} className="flex flex-col gap-1.5">
              <Label htmlFor={campo.nome}>{campo.rotulo}</Label>
              {campo.tipo === "password" ? (
                <CampoSenha
                  className="h-11"
                  id={campo.nome}
                  autoComplete={campo.autoComplete}
                  autoFocus={indice === 0}
                  disabled={enviando}
                  value={valores[campo.nome] ?? ""}
                  onChange={(e) => setValores((v) => ({ ...v, [campo.nome]: e.target.value }))}
                />
              ) : (
                <Input
                  className="h-11"
                  id={campo.nome}
                  type="text"
                  autoComplete={campo.autoComplete}
                  autoFocus={indice === 0}
                  disabled={enviando}
                  value={valores[campo.nome] ?? ""}
                  onChange={(e) => setValores((v) => ({ ...v, [campo.nome]: e.target.value }))}
                />
              )}
            </div>
          ))}
          {erro && (
            <p role="alert" className="text-sm text-perigo">
              {erro}
            </p>
          )}
          <Button type="submit" className="h-11" disabled={enviando}>
            {enviando ? "Aguarde..." : acao}
          </Button>
        </form>
        {rodape && <div className="mt-4 text-center text-sm">{rodape}</div>}
      </Cartao>
    </main>
  );
}
