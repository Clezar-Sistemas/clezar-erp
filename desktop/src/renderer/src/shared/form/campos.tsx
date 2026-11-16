import { useId, type ReactNode } from "react";
import { useController, type Control, type FieldValues, type Path } from "react-hook-form";
import { AreaDeTexto, Input, Label } from "@/shared/ui/campos";
import { Combobox, type OpcaoDaLista } from "@/shared/ui/combobox";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { CampoQuantidadePorTamanho } from "@/shared/inputs/CampoQuantidadePorTamanho";
import { cn } from "@/shared/lib/utils";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
import { useSomenteLeitura } from "./contexto";

interface Base<T extends FieldValues> {
  controle: Control<T>;
  nome: Path<T>;
  rotulo: string;
  ajuda?: string;
  /** Dica dentro do campo vazio (formato esperado), no lugar de um texto embaixo. */
  placeholder?: string;
  /** O rótulo continua para leitores de tela, mas não aparece (campos de uma lista, em que o título da seção já diz o que é). */
  rotuloOculto?: boolean;
  /** Marca o rótulo com um asterisco vermelho: o campo é obrigatório. (O servidor e o esquema é que exigem; isto só avisa.) */
  obrigatorio?: boolean;
  /** Não mostra a mensagem de erro embaixo do campo (o campo continua marcado como inválido): para quem junta as mensagens em outro lugar. */
  semMensagemDeErro?: boolean;
  /** Ajusta o texto enquanto se digita (ex.: pôr em maiúsculas). Vale para quem digita e para quem cola; o cursor fica onde estava. */
  transformar?: (texto: string) => string;
}

/** O asterisco dos campos obrigatórios sai de CSS, para não entrar no texto do rótulo (leitores de tela e buscas pelo rótulo seguem lendo "Nome"). */
const ASTERISCO = "after:ml-0.5 after:text-perigo after:content-['*']";

function Moldura({ id, rotulo, ajuda, erro, rotuloOculto, obrigatorio, children }: { id: string; rotulo: string; ajuda?: string; erro?: string; rotuloOculto?: boolean; obrigatorio?: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      {/* O texto de apoio (`ajuda`) vira um "i" ao lado do rótulo, com a explicação em tooltip: não ocupa a tela o tempo todo. */}
      <div className="flex items-center gap-1.5">
        <Label htmlFor={id} className={rotuloOculto ? "sr-only" : cn("text-[0.8rem] text-suave", obrigatorio && ASTERISCO)}>
          {rotulo}
        </Label>
        {ajuda && !rotuloOculto && <DicaDeAjuda texto={ajuda} id={`${id}-ajuda`} />}
      </div>
      {children}
      {erro && (
        <p id={`${id}-erro`} role="alert" className="text-xs text-perigo">
          {erro}
        </p>
      )}
    </div>
  );
}

export function CampoTexto<T extends FieldValues>({ controle, nome, rotulo, obrigatorio, ajuda, placeholder, rotuloOculto, semMensagemDeErro, transformar, tipo = "text" }: Base<T> & { tipo?: "text" | "password" | "email" }) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} obrigatorio={obrigatorio} rotulo={rotulo} ajuda={ajuda} erro={semMensagemDeErro ? undefined : fieldState.error?.message} rotuloOculto={rotuloOculto}>
      <Input
        id={id}
        type={tipo}
        placeholder={placeholder}
        {...field}
        value={field.value ?? ""}
        onChange={
          transformar
            ? (e) => {
                const campo = e.target;
                const cursor = campo.selectionStart;
                field.onChange(transformar(campo.value));
                // O React repõe o valor e o cursor iria para o fim: devolve-o para onde estava (editar no meio do texto).
                if (cursor !== null) requestAnimationFrame(() => campo.setSelectionRange(cursor, cursor));
              }
            : field.onChange
        }
        disabled={somenteLeitura}
        aria-invalid={fieldState.invalid || undefined}
        aria-describedby={fieldState.error && !semMensagemDeErro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined}
      />
    </Moldura>
  );
}

/** Texto de várias linhas, com quebra de linha (observações). */
export function CampoAreaDeTexto<T extends FieldValues>({ controle, nome, rotulo, obrigatorio, ajuda, placeholder }: Base<T>) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} obrigatorio={obrigatorio} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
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

export function CampoValor<T extends FieldValues>({ controle, nome, rotulo, obrigatorio, ajuda }: Base<T>) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} obrigatorio={obrigatorio} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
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

/** Caixa de marcar (sim/não): o valor guardado no formulário é um booleano. Alinhada à base da linha, junto de campos com rótulo em cima. */
export function CampoFlag<T extends FieldValues>({ controle, nome, rotulo, ajuda }: Pick<Base<T>, "controle" | "nome" | "rotulo" | "ajuda">) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field } = useController({ control: controle, name: nome });
  return (
    <div className="flex h-full flex-col justify-end gap-1.5 pb-2">
      <label htmlFor={id} className="flex w-fit cursor-pointer items-center gap-2 text-sm has-disabled:cursor-default">
        <input
          id={id}
          type="checkbox"
          className="size-4 accent-[var(--primaria)]"
          checked={Boolean(field.value)}
          onChange={(e) => field.onChange(e.target.checked)}
          onBlur={field.onBlur}
          disabled={somenteLeitura}
          aria-describedby={ajuda ? `${id}-ajuda` : undefined}
        />
        {rotulo}
      </label>
      {ajuda && <DicaDeAjuda texto={ajuda} id={`${id}-ajuda`} />}
    </div>
  );
}

/**
 * Duas escolhas lado a lado, como botões (ex.: Aberto | Fechado), para um valor sim/não. O valor guardado é um booleano: a
 * segunda opção é o verdadeiro.
 */
export function CampoDuasOpcoes<T extends FieldValues>({ controle, nome, rotulo, opcaoFalsa, opcaoVerdadeira, obrigatorio }: Pick<Base<T>, "controle" | "nome" | "rotulo" | "obrigatorio"> & { opcaoFalsa: string; opcaoVerdadeira: string }) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field } = useController({ control: controle, name: nome });
  const escolhas = [
    { valor: false, rotulo: opcaoFalsa },
    { valor: true, rotulo: opcaoVerdadeira },
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <span id={id} className={cn("text-[0.8rem] font-medium text-suave", obrigatorio && ASTERISCO)}>
        {rotulo}
      </span>
      <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-2 gap-2">
        {escolhas.map((e) => {
          const marcada = Boolean(field.value) === e.valor;
          return (
            <button
              key={e.rotulo}
              type="button"
              role="radio"
              aria-checked={marcada}
              disabled={somenteLeitura}
              onClick={() => field.onChange(e.valor)}
              onBlur={field.onBlur}
              className={cn(
                // O foco segue o dos campos de texto (borda + filete por dentro); o contorno global, afastado da borda, parecia uma segunda borda.
                "h-10 cursor-pointer rounded-padrao border text-sm transition-colors focus-visible:border-foco focus-visible:shadow-[inset_0_0_0_1px_var(--foco)] focus-visible:outline-none disabled:cursor-default disabled:opacity-70",
                marcada ? "border-primaria bg-[color-mix(in_oklab,var(--primaria)_12%,transparent)] font-medium text-primaria" : "border-borda-forte bg-fundo text-suave hover:text-texto",
              )}
            >
              {e.rotulo}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CampoQuantidades<T extends FieldValues>({
  controle,
  nome,
  rotulo,
  tamanhos,
  desabilitados,
  aoConcluir,
  compacto,
}: Omit<Base<T>, "ajuda"> & { tamanhos: string[]; desabilitados?: string[]; aoConcluir?: () => void; compacto?: boolean }) {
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
        compacto={compacto}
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
  obrigatorio,
  ajuda,
  placeholder,
  mascara,
  inputMode = "numeric",
}: Base<T> & { mascara: (texto: string) => string; inputMode?: "numeric" | "decimal" | "text" }) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} obrigatorio={obrigatorio} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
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
  obrigatorio,
  ajuda,
  opcoes,
  vazio,
  desabilitado,
  digitavel,
  somenteDaLista,
  vazioSemTexto,
  filtrar,
  placeholder,
}: Base<T> & { opcoes: OpcaoDaLista[]; vazio?: string; desabilitado?: boolean; digitavel?: boolean; somenteDaLista?: boolean; vazioSemTexto?: boolean; filtrar?: (opcoes: OpcaoDaLista[], consulta: string) => OpcaoDaLista[] }) {
  const id = useId();
  const somenteLeitura = useSomenteLeitura();
  const { field, fieldState } = useController({ control: controle, name: nome });
  return (
    <Moldura id={id} obrigatorio={obrigatorio} rotulo={rotulo} ajuda={ajuda} erro={fieldState.error?.message}>
      <Combobox
        id={id}
        valor={field.value ?? ""}
        aoMudar={field.onChange}
        aoSair={field.onBlur}
        opcoes={vazio !== undefined ? [{ valor: "", rotulo: vazio }, ...opcoes] : opcoes}
        digitavel={digitavel}
        somenteDaLista={somenteDaLista}
        vazioSemTexto={vazioSemTexto}
        filtrar={filtrar}
        placeholder={placeholder}
        desabilitado={somenteLeitura || desabilitado}
        aria-invalid={fieldState.invalid || undefined}
        aria-describedby={fieldState.error ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined}
      />
    </Moldura>
  );
}
