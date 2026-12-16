import { useState, type FormEvent, type ReactNode } from "react";
import { useNotificar } from "@/shared/ui/Toasts";
import { Button } from "@/shared/ui/button";
import { Cenario } from "@/shared/ui/Cenario";
import { CartaoDeEntrada } from "@/shared/ui/CartaoDeEntrada";
import { CampoSenha, Input, Label } from "@/shared/ui/campos";
import { Marca } from "@/shared/ui/Mascote";
import { ToggleTema } from "@/app/ToggleTema";
import type { ResultadoAcao } from "@comum/tipos";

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
  const notificar = useNotificar();
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    const invalido = validar?.(valores) ?? null;
    if (invalido) {
      notificar({ tipo: "erro", texto: invalido });
      return;
    }
    setEnviando(true);
    const resultado = await aoEnviar(valores);
    setEnviando(false);
    if (!resultado.ok) notificar({ tipo: "erro", texto: resultado.erro });
  }

  return (
    <main className="relative isolate flex h-full items-center justify-center p-6">
      <Cenario />
      <div className="arrastavel absolute inset-x-0 top-0 h-14" aria-hidden="true" />
      <ToggleTema className="canto-da-janela absolute top-4" />
      <CartaoDeEntrada>
        <div className="flex flex-col items-center text-center">
          <Marca className="text-3xl" />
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
                  readOnly={enviando}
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
                  readOnly={enviando}
                  value={valores[campo.nome] ?? ""}
                  onChange={(e) => setValores((v) => ({ ...v, [campo.nome]: e.target.value }))}
                />
              )}
            </div>
          ))}
          <Button type="submit" className="h-11" ocupado={enviando}>
            {/* Os dois textos ocupam o mesmo lugar: o botão não muda de tamanho ao trocar. */}
            <span className="inline-grid">
              <span aria-hidden={enviando} className={enviando ? "invisible col-start-1 row-start-1" : "col-start-1 row-start-1"}>
                {acao}
              </span>
              <span aria-hidden={!enviando} className={enviando ? "col-start-1 row-start-1" : "invisible col-start-1 row-start-1"}>
                Aguarde...
              </span>
            </span>
          </Button>
        </form>
        {rodape && <div className="mt-4 text-center text-sm">{rodape}</div>}
      </CartaoDeEntrada>
    </main>
  );
}
