import { useId, type ReactNode } from "react";
import { useController, type Control, type FieldValues, type Path } from "react-hook-form";
import { AreaDeTexto, Input, Label } from "@/components/ui/campos";
import { Combobox } from "@/components/ui/combobox";
import { CampoMoeda } from "@/entradas/CampoMoeda";
import { CampoQuantidadePorTamanho } from "@/entradas/CampoQuantidadePorTamanho";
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

/**
 * Chave liga/desliga para uma opção do cadastro (ex.: "Revendedora"): um bloco clicável com o título, uma linha de
 * explicação e o interruptor à direita; ligado, ganha a cor de destaque.
 */
export function CampoInterruptor<T extends FieldValues>({ controle, nome, rotulo, ajuda }: Base<T>) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field } = useController({ control: controle, name: nome });
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center justify-between gap-4 rounded-padrao border border-borda bg-fundo px-4 py-3 transition-colors hover:border-borda-forte has-[:checked]:border-primaria/40 has-[:checked]:bg-[color-mix(in_oklab,var(--primaria)_6%,transparent)] has-[:disabled]:cursor-default has-[:disabled]:opacity-60"
    >
      <span className="min-w-0">
        <span id={`${id}-rotulo`} className="block text-sm font-medium">
          {rotulo}
        </span>
        {ajuda && (
          <span id={`${id}-ajuda`} className="block text-xs text-suave">
            {ajuda}
          </span>
        )}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={Boolean(field.value)}
        onChange={(e) => field.onChange(e.target.checked)}
        onBlur={field.onBlur}
        disabled={somenteLeitura}
        aria-labelledby={`${id}-rotulo`}
        aria-describedby={ajuda ? `${id}-ajuda` : undefined}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-6 w-11 shrink-0 rounded-full bg-borda-forte transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-cartao after:shadow-sm after:transition-transform peer-checked:bg-primaria peer-checked:after:translate-x-5 peer-focus-visible:shadow-[0_0_0_2px_var(--cartao),0_0_0_4px_var(--foco)]"
      />
    </label>
  );
}
