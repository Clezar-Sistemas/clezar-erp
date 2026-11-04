import { useFieldArray, type UseFormReturn } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
import { useNotificar } from "@/shared/ui/Toasts";
import { IconeDireita, IconeEsquerda, IconeLixeira, IconeMais } from "@/shared/ui/icones";
import { CampoTexto } from "@/shared/form/campos";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { emMaiusculas, MAXIMO_DE_TAMANHOS, type ValoresDeGrade } from "./valores";

/** Botão de ícone das fichas: pequeno e discreto (o campo é o que importa). */
const BOTAO_DA_FICHA = "size-7 px-0 text-suave hover:text-texto [&_svg]:size-4";

/** Todas as mensagens de um erro de lista (a da lista e as de cada campo), sem repetir, sem depender do formato exato. */
function mensagensDeErro(erro: unknown, achadas = new Set<string>()): Set<string> {
  if (typeof erro !== "object" || erro === null) return achadas;
  const { message } = erro as { message?: unknown };
  if (typeof message === "string" && message) achadas.add(message);
  for (const [chave, valor] of Object.entries(erro)) if (chave !== "ref" && chave !== "types") mensagensDeErro(valor, achadas);
  return achadas;
}

/**
 * Os tamanhos da grade, na ordem em que valem, lado a lado como numa cartela (P, M, G, GG): cada um é uma ficha com o campo
 * estreito e, embaixo, mover para a esquerda ou para a direita e remover. Enter no campo cria o próximo tamanho logo depois,
 * para digitar P, M, G, GG sem tirar a mão do teclado. As mensagens de erro vêm juntas, abaixo das fichas.
 */
export function EditorDeTamanhos({ form }: { form: UseFormReturn<ValoresDeGrade> }) {
  const somenteLeitura = useSomenteLeitura();
  const { fields, insert, remove, move } = useFieldArray({ control: form.control, name: "tamanhos" });

  const mensagens = [...mensagensDeErro(form.formState.errors.tamanhos)];
  const notificar = useNotificar();

  /**
   * O tamanho digitado já existe em outro campo? Então o campo é esvaziado e a pessoa é avisada por um aviso na tela: repetido nem entra. A conferência
   * é ao terminar o campo (Enter ou sair dele), não a cada tecla, porque "G" é prefixo de "GG" e não pode ser barrado no meio.
   * Devolve verdadeiro se barrou.
   */
  function barrarRepetido(posicao: number): boolean {
    const nome = emMaiusculas(form.getValues(`tamanhos.${posicao}.nome`).trim());
    if (nome === "") return false;
    const repetido = form.getValues("tamanhos").some((t, i) => i !== posicao && emMaiusculas(t.nome.trim()) === nome);
    if (!repetido) return false;
    form.setValue(`tamanhos.${posicao}.nome`, "", { shouldDirty: true });
    form.clearErrors("tamanhos");
    notificar({ tipo: "aviso", texto: `O tamanho ${nome} já existe nesta grade.` });
    return true;
  }

  function inserirDepoisDe(posicao: number) {
    insert(posicao + 1, { tamanhoId: "", nome: "" }, { shouldFocus: false });
    // O campo novo só existe depois da próxima renderização.
    setTimeout(() => form.setFocus(`tamanhos.${posicao + 1}.nome`), 0);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5 text-[0.8rem] text-suave">
        Na ordem em que valem
        <DicaDeAjuda texto="Digite os tamanhos na ordem em que devem aparecer (ex.: P, M, G, GG ou 2, 4, 6). Enter cria o próximo." />
      </div>

      <ol className="flex flex-wrap items-stretch gap-3" aria-label="Tamanhos da grade">
        {fields.map((campo, i) => (
          // Enter cria o próximo tamanho em vez de enviar o formulário.
          <li
            key={campo.id}
            className="flex flex-col items-center gap-1 rounded-xl border border-borda bg-fundo p-2"
            onBlur={(e) => {
              if (!somenteLeitura && e.target instanceof HTMLInputElement) barrarRepetido(i);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !somenteLeitura && e.target instanceof HTMLInputElement) {
                e.preventDefault();
                // Repetido: não cria o próximo; o campo fica vazio e com o foco, para digitar outro.
                if (!barrarRepetido(i)) inserirDepoisDe(i);
              }
            }}
          >
            <div className="w-20 [&_input]:text-center [&_input]:font-medium">
              <CampoTexto controle={form.control} nome={`tamanhos.${i}.nome`} rotulo={`Tamanho ${i + 1}`} rotuloOculto semMensagemDeErro placeholder="Ex.: P" transformar={emMaiusculas} />
            </div>
            {!somenteLeitura && (
              <div className="flex items-center">
                <Button variante="fantasma" className={BOTAO_DA_FICHA} aria-label={`Mover o tamanho ${i + 1} para a esquerda`} motivoDesabilitado={i === 0 ? "Já é o primeiro" : undefined} onClick={() => move(i, i - 1)}>
                  <IconeEsquerda />
                </Button>
                <Button
                  variante="fantasma"
                  className={BOTAO_DA_FICHA}
                  aria-label={`Mover o tamanho ${i + 1} para a direita`}
                  motivoDesabilitado={i === fields.length - 1 ? "Já é o último" : undefined}
                  onClick={() => move(i, i + 1)}
                >
                  <IconeDireita />
                </Button>
                <Button
                  variante="fantasma"
                  className={BOTAO_DA_FICHA}
                  aria-label={`Remover o tamanho ${i + 1}`}
                  motivoDesabilitado={fields.length === 1 ? "A grade precisa de ao menos um tamanho" : undefined}
                  onClick={() => remove(i)}
                >
                  <IconeLixeira />
                </Button>
              </div>
            )}
          </li>
        ))}

        {!somenteLeitura && (
          <li className="flex">
            <Button
              variante="contorno"
              aria-label="Adicionar tamanho"
              className="h-auto min-h-24 w-20 flex-col gap-1 rounded-xl border-dashed px-2 text-suave hover:text-texto [&_svg]:size-5"
              motivoDesabilitado={fields.length >= MAXIMO_DE_TAMANHOS ? `No máximo ${MAXIMO_DE_TAMANHOS} tamanhos` : undefined}
              onClick={() => inserirDepoisDe(fields.length - 1)}
            >
              <IconeMais />
              <span className="text-xs">Adicionar</span>
            </Button>
          </li>
        )}
      </ol>

      {mensagens.map((mensagem) => (
        <p key={mensagem} role="alert" className="text-xs text-perigo">
          {mensagem}
        </p>
      ))}
    </div>
  );
}
