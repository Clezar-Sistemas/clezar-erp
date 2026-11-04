import { useEffect, useRef } from "react";
import type { UseFormReturn } from "react-hook-form";
import { CampoQuantidades } from "@/shared/form/campos";
import type { ValoresDeProduto } from "./valores";

/**
 * Quantas peças de cada tamanho já há no estoque, no cadastro novo. Vira a movimentação de "estoque inicial". Trocar a grade
 * zera as quantidades (os tamanhos mudam).
 */
export function EstoqueInicial({ form, tamanhos }: { form: UseFormReturn<ValoresDeProduto>; tamanhos: string[] }) {
  const grade = form.watch("gradeId");
  const anterior = useRef(grade);

  useEffect(() => {
    if (anterior.current === grade) return;
    anterior.current = grade;
    form.setValue("estoqueInicial", {}, { shouldDirty: true });
  }, [grade, form]);

  if (tamanhos.length === 0) return null;
  return <CampoQuantidades controle={form.control} nome="estoqueInicial" rotulo="Estoque inicial" tamanhos={tamanhos} compacto />;
}
