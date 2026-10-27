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

/** Texto com máscara de digitação (documento, telefone, CEP). O valor guardado no formulário é o texto mascarado. */
export function CampoMascarado<T extends FieldValues>({
  controle,
  nome,
  rotulo,
  ajuda,
  mascara,
  inputMode = "numeric",
}: Base<T> & { mascara: (texto: string) => string; inputMode?: "numeric" | "text" }) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
      <Input
        id={id}
        inputMode={inputMode}
        autoComplete="off"
        {...field}
        value={field.value ?? ""}
        onChange={(e) => field.onChange(mascara(e.target.value))}
        disabled={somenteLeitura}
        aria-invalid={fieldState.invalid || undefined}
        aria-describedby={fieldState.error ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined}
      />
    </Moldura>
  );
}

export function CampoSelecao<T extends FieldValues>({
  controle,
  nome,
  rotulo,
  ajuda,
  opcoes,
  vazio,
  desabilitado,
}: Base<T> & { opcoes: { valor: string; rotulo: string }[]; vazio?: string; desabilitado?: boolean }) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
      <select
        id={id}
        {...field}
        value={field.value ?? ""}
        disabled={somenteLeitura || desabilitado}
        aria-invalid={fieldState.invalid || undefined}
        className="h-10 w-full rounded-padrao border border-borda-forte bg-cartao px-2 text-sm text-texto disabled:opacity-60"
      >
        {vazio !== undefined && <option value="">{vazio}</option>}
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.rotulo}
          </option>
        ))}
      </select>
    </Moldura>
  );
}

export function CampoMarcacao<T extends FieldValues>({ controle, nome, rotulo, ajuda }: Base<T>) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field } = useController({ control: controle, name: nome });
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium">
        <input id={id} type="checkbox" checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} onBlur={field.onBlur} disabled={somenteLeitura} className="size-4" />
        {rotulo}
      </label>
      {ajuda && <p className="ml-6 text-xs text-suave">{ajuda}</p>}
    </div>
  );
}
