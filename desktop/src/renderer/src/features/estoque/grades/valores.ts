import { z } from "zod";
import type { GradeCompleta, PedidoDeGrade } from "./api";

/** Tamanho é sempre em maiúsculas ("p" vira "P", "gg" vira "GG"); número e símbolo não mudam. O servidor faz o mesmo. */
export const emMaiusculas = (texto: string) => texto.toUpperCase();

/** Quantos tamanhos a grade aceita (GradeRequestValidator.MaximoDeTamanhos). */
export const MAXIMO_DE_TAMANHOS = 30;

/** Dois tamanhos são o mesmo se só diferem na caixa ou nos espaços das pontas ("p" e "P "). */
const chaveDoTamanho = (nome: string) => nome.trim().toLowerCase();

export const esquemaDeGrade = z.object({
  nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(100, "Nome muito longo."),
  // O id do tamanho vai em `tamanhoId`, não em `id`, que o react-hook-form reserva para as linhas da lista.
  tamanhos: z
    .array(z.object({ tamanhoId: z.string(), nome: z.string().trim().min(1, "Informe o tamanho.").max(20, "Máximo de 20 caracteres.") }))
    .min(1, "A grade precisa de ao menos um tamanho.")
    .max(MAXIMO_DE_TAMANHOS, `No máximo ${MAXIMO_DE_TAMANHOS} tamanhos.`)
    // Tamanho repetido (ignorando a caixa): marca cada ocorrência e diz quais são, numa mensagem só.
    .superRefine((tamanhos, contexto) => {
      const contagem = new Map<string, number>();
      for (const t of tamanhos) contagem.set(chaveDoTamanho(t.nome), (contagem.get(chaveDoTamanho(t.nome)) ?? 0) + 1);
      const repetidos = [...new Set(tamanhos.filter((t) => (contagem.get(chaveDoTamanho(t.nome)) ?? 0) > 1 && t.nome.trim() !== "").map((t) => emMaiusculas(t.nome.trim())))];
      if (repetidos.length === 0) return;
      const mensagem = `Tamanho repetido: ${repetidos.join(", ")}. Cada tamanho só pode aparecer uma vez na grade.`;
      tamanhos.forEach((t, i) => {
        if ((contagem.get(chaveDoTamanho(t.nome)) ?? 0) > 1 && t.nome.trim() !== "") contexto.addIssue({ code: "custom", path: [i, "nome"], message: mensagem });
      });
    }),
});

export type ValoresDeGrade = z.infer<typeof esquemaDeGrade>;

export const VALORES_EM_BRANCO: ValoresDeGrade = { nome: "", tamanhos: [{ tamanhoId: "", nome: "" }] };

export function deGradeParaValores(g: GradeCompleta): ValoresDeGrade {
  return { nome: g.nome, tamanhos: g.tamanhos.map((t) => ({ tamanhoId: t.id, nome: t.nome })) };
}

/**
 * `versao` é a da grade que foi carregada para editar; no cadastro novo, nula. Grade nova (inclusive a cópia de outra) não tem
 * tamanhos que já existam: os ids só seguem na edição.
 */
export function paraPedido(v: ValoresDeGrade, versao: number | string | null): PedidoDeGrade {
  return {
    nome: v.nome.trim(),
    tamanhos: v.tamanhos.map((t) => ({ id: versao !== null && t.tamanhoId !== "" ? t.tamanhoId : null, nome: emMaiusculas(t.nome.trim()) })),
    versao,
  };
}
