import { useId, type ReactNode } from "react";
import { useController, type Control, type FieldValues, type Path } from "react-hook-form";
import { Input, Label } from "@/components/ui/campos";
import { CampoMoeda } from "@/entradas/CampoMoeda";
import { CampoQuantidadePorTamanho } from "@/entradas/CampoQuantidadePorTamanho";
import { useSomenteLeitura } from "./contexto";

interface Base<T extends FieldValues> {
  controle: Control<T>;
  nome: Path<T>;
  rotulo: string;
  ajuda?: string;
}

function Moldura({ id, rotulo, ajuda, erro, children }: { id: string; rotulo: string; ajuda?: string; erro?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {ajuda && !erro && (
        <p id={`${id}-ajuda`} className="text-xs text-suave">
          {ajuda}
        </p>
      )}
      {erro && (
        <p id={`${id}-erro`} role="alert" className="text-xs text-perigo">
          {erro}
        </p>
      )}
    </div>
  );
}

export function CampoTexto<T extends FieldValues>({ controle, nome, rotulo, ajuda, tipo = "text" }: Base<T> & { tipo?: "text" | "password" | "email" }) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
      <Input
        id={id}
        type={tipo}
        {...field}
        value={field.value ?? ""}
        disabled={somenteLeitura}
        aria-invalid={fieldState.invalid || undefined}
        aria-describedby={fieldState.error ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined}
      />
    </Moldura>
  );
}

export function CampoValor<T extends FieldValues>({ controle, nome, rotulo, ajuda }: Base<T>) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
      <CampoMoeda
        id={id}
        valor={Number(field.value ?? 0)}
        aoMudar={field.onChange}
        onBlur={field.onBlur}
        disabled={somenteLeitura}
        aria-invalid={fieldState.invalid || undefined}
        aria-describedby={fieldState.error ? `${id}-erro` : undefined}
      />
    </Moldura>
  );
}

export function CampoQuantidades<T extends FieldValues>({
  controle,
  nome,
  rotulo,
  tamanhos,
  desabilitados,
  aoConcluir,
}: Omit<Base<T>, "ajuda"> & { tamanhos: string[]; desabilitados?: string[]; aoConcluir?: () => void }) {
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  const valores = (field.value ?? {}) as Record<string, number>;
  return (
    <div className="flex flex-col gap-1.5">
      <CampoQuantidadePorTamanho
        rotulo={rotulo}
        tamanhos={tamanhos}
        valores={valores}
        desabilitados={desabilitados}
        somenteLeitura={somenteLeitura}
        aoConcluir={aoConcluir}
        aoMudar={(tamanho, quantidade) => field.onChange({ ...valores, [tamanho]: quantidade })}
      />
      {fieldState.error?.message && (
        <p role="alert" className="text-xs text-perigo">
          {fieldState.error.message}
        </p>
      )}
    </div>
  );
}
