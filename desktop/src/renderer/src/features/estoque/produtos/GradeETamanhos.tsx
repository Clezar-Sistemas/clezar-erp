import { useEffect, useRef, useState, type ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { IconeCaixa, IconeGrade } from "@/shared/ui/icones";
import { Button } from "@/shared/ui/button";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { MovimentarEstoque } from "@/features/estoque/movimentacao/MovimentarEstoque";
import type { ProdutoCompleto } from "./api";
import type { ValoresDeProduto } from "./valores";

const MAXIMO_DE_ESTOQUE = 99_999;

/**
 * Grade e tamanhos: a grade à esquerda (com "Movimentar estoque" embaixo, quando o produto já existe) e os tamanhos à direita, numa
 * fileira que rola na horizontal quando são muitos. Cada tamanho é uma coluna: o saldo (ou, no cadastro novo, o estoque inicial) em
 * cima e, com o preço por tamanho ligado, os preços de varejo e atacado embaixo. O saldo se muda pelo botão, que grava na hora.
 */
export function GradeETamanhos({ form, registro, atualizando, tamanhosDaGrade, campoDaGrade }: { form: UseFormReturn<ValoresDeProduto>; registro: ProdutoCompleto | null; atualizando: boolean; tamanhosDaGrade: string[]; campoDaGrade: ReactNode }) {
  const somenteLeitura = useSomenteLeitura();
  const existente = registro !== null && atualizando;
  const [skus, setSkus] = useState(registro?.skus ?? []);
  const [movimentando, setMovimentando] = useState(false);
  const comPrecoPorTamanho = form.watch("precoPorTamanho");
  const grade = form.watch("gradeId");
  const gradeAnterior = useRef(grade);
  const estoqueInicial = form.watch("estoqueInicial");

  // No cadastro novo, trocar a grade muda os tamanhos: as quantidades e os preços digitados deixam de valer.
  useEffect(() => {
    if (gradeAnterior.current === grade) return;
    gradeAnterior.current = grade;
    form.setValue("estoqueInicial", {}, { shouldDirty: true });
    form.setValue("precosVarejoDosTamanhos", {}, { shouldDirty: true });
    form.setValue("precosAtacadoDosTamanhos", {}, { shouldDirty: true });
  }, [grade, form]);

  const tamanhos = existente ? skus.map((s) => s.tamanho) : tamanhosDaGrade;
  const varejo = form.watch("precosVarejoDosTamanhos");
  const atacado = form.watch("precosAtacadoDosTamanhos");
  const definir = (campo: "precosVarejoDosTamanhos" | "precosAtacadoDosTamanhos", tamanho: string, centavos: number) => form.setValue(`${campo}.${tamanho}`, centavos, { shouldDirty: true, shouldValidate: true });

  return (
    <SecaoDoFormulario icone={<IconeGrade />} titulo="Grade e tamanhos" className="items-start sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
      <div className="flex flex-col items-start gap-3">
        {campoDaGrade}
        {/* Nomeiam as duas linhas de preço da direita: cada uma na altura do seu campo (o mt-0.5 completa o cartão do tamanho, mais alto que o campo da grade). */}
        {comPrecoPorTamanho && tamanhos.length > 0 && (
          <div aria-hidden="true" className="mt-0.5 flex flex-col gap-2 text-[0.8125rem] font-medium text-texto">
            <span className="flex h-[2.875rem] items-center">Varejo</span>
            <span className="flex h-[2.875rem] items-center">Atacado</span>
          </div>
        )}
        {existente && (
          <Button type="button" variante="fantasma" tamanho="pequeno" onClick={() => setMovimentando(true)}>
            <IconeCaixa aria-hidden="true" className="size-4" />
            Movimentar estoque
          </Button>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex min-h-5 items-center">
          <span className="text-[0.8125rem] font-medium text-texto">{existente ? "Tamanhos e saldo" : "Tamanhos e estoque inicial"}</span>
        </div>
        {tamanhos.length === 0 ? (
          <p className="text-sm text-suave">Escolha a grade para ver os tamanhos.</p>
        ) : (
          <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="SKUs do produto">
            {tamanhos.map((t, i) => (
              <li key={t} className="flex w-28 shrink-0 flex-col gap-2">
                {existente ? (
                  <div className="flex h-[3.25rem] flex-col items-center justify-center rounded-padrao border border-borda bg-cartao px-2 text-center">
                    <span className="w-full truncate text-sm font-medium text-tinta" title={t}>
                      {t}
                    </span>
                    <span className="text-xs tabular-nums text-suave" aria-label={`Saldo do tamanho ${t}`}>
                      {skus[i]?.saldo ?? 0} un
                    </span>
                  </div>
                ) : (
                  <label className="flex h-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-padrao border border-borda bg-cartao px-2 text-center">
                    <span className="w-full truncate text-xs font-medium text-tinta" title={t}>
                      {t}
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      readOnly={somenteLeitura}
                      aria-label={`Estoque inicial, tamanho ${t}`}
                      value={estoqueInicial[t] ? String(estoqueInicial[t]) : ""}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => form.setValue(`estoqueInicial.${t}`, Math.min(Number(e.target.value.replace(/\D/g, "") || 0), MAXIMO_DE_ESTOQUE), { shouldDirty: true })}
                      className="h-6 w-full rounded-md border border-borda-campo bg-campo px-1 text-center text-sm tabular-nums text-texto"
                    />
                  </label>
                )}
                {comPrecoPorTamanho && (
                  <>
                    <CampoMoeda valor={varejo[t] ?? 0} aoMudar={(c) => definir("precosVarejoDosTamanhos", t, c)} disabled={somenteLeitura} aria-label={`Preço de varejo do tamanho ${t}`} title="Varejo (em branco usa o do produto)" />
                    <CampoMoeda valor={atacado[t] ?? 0} aoMudar={(c) => definir("precosAtacadoDosTamanhos", t, c)} disabled={somenteLeitura} aria-label={`Preço de atacado do tamanho ${t}`} title="Atacado (em branco usa o do produto)" />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {existente && registro && <MovimentarEstoque produtoId={movimentando ? registro.id : null} aoFechar={() => setMovimentando(false)} aoMovimentar={(p) => setSkus(p.skus)} />}
    </SecaoDoFormulario>
  );
}
