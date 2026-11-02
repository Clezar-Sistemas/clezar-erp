import { useId, type ReactNode } from "react";
import { useController, type Control, type FieldValues, type Path } from "react-hook-form";
import { AreaDeTexto, Input, Label } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { CampoQuantidadePorTamanho } from "@/shared/inputs/CampoQuantidadePorTamanho";
import { useSomenteLeitura } from "./contexto";

interface Base<T extends FieldValues> {
  controle: Control<T>;
  nome: Path<T>;
  rotulo: string;
  ajuda?: string;
  /** Dica dentro do campo vazio (formato esperado), no lugar de um texto embaixo. */
  placeholder?: string;
}

function Moldura({ id, rotulo, ajuda, erro, children }: { id: string; rotulo: string; ajuda?: string; erro?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-[0.8rem] text-suave">
        {rotulo}
      </Label>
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

export function CampoTexto<T extends FieldValues>({ controle, nome, rotulo, ajuda, placeholder, tipo = "text" }: Base<T> & { tipo?: "text" | "password" | "email" }) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
      <Input
        id={id}
        type={tipo}
        placeholder={placeholder}
        {...field}
        value={field.value ?? ""}
        disabled={somenteLeitura}
        aria-invalid={fieldState.invalid || undefined}
        aria-describedby={fieldState.error ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined}
      />
    </Moldura>
  );
}

/** Texto de várias linhas, com quebra de linha (observações). */
export function CampoAreaDeTexto<T extends FieldValues>({ controle, nome, rotulo, ajuda, placeholder }: Base<T>) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
      <AreaDeTexto
        id={id}
        placeholder={placeholder}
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
  placeholder,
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
        placeholder={placeholder}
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
  digitavel,
  placeholder,
}: Base<T> & { opcoes: { valor: string; rotulo: string }[]; vazio?: string; desabilitado?: boolean; digitavel?: boolean }) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
      <Combobox
        id={id}
        valor={field.value ?? ""}
        aoMudar={field.onChange}
        aoSair={field.onBlur}
        opcoes={vazio !== undefined ? [{ valor: "", rotulo: vazio }, ...opcoes] : opcoes}
        digitavel={digitavel}
        placeholder={placeholder}
        desabilitado={somenteLeitura || desabilitado}
        aria-invalid={fieldState.invalid || undefined}
        aria-describedby={fieldState.error ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined}
      />
    </Moldura>
  );
}
