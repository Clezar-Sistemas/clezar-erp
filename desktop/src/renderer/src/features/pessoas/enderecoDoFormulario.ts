import { useEffect, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { soDigitos } from "@/shared/lib/documentos";
import type { ValoresDePessoa } from "./valores";

/** Consultas de endereço do formulário de pessoa (cidades da UF e CEP). Falam com a ponte do Electron, quando existe. */

export const enderecoNaPonte = () => window.clezar?.endereco;

const cidadesJaCarregadas = new Map<string, string[]>();

/** Cidades da UF para a lista do campo Cidade. Sem UF, sem ponte ou com falha, a lista fica vazia e a cidade segue digitável. */
export function useCidades(uf: string): string[] {
  const [cidades, setCidades] = useState<string[]>(() => cidadesJaCarregadas.get(uf) ?? []);
  useEffect(() => {
    const ponte = enderecoNaPonte();
    const guardadas = cidadesJaCarregadas.get(uf);
    if (guardadas) return setCidades(guardadas);
    setCidades([]);
    if (!ponte || uf.length !== 2) return;
    let vigente = true;
    ponte
      .cidades(uf)
      .then((r) => {
        if (!r.ok) return;
        cidadesJaCarregadas.set(uf, r.cidades);
        if (vigente) setCidades(r.cidades);
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [uf]);
  return cidades;
}

export type StatusDaBusca = { tipo: "ocioso" } | { tipo: "buscando" } | { tipo: "ok" } | { tipo: "erro"; mensagem: string };

/**
 * Ao completar os 8 dígitos do CEP, consulta o ViaCEP e preenche rua, bairro, cidade e UF; o foco vai para o
 * número. Cadastro que já existe não é consultado ao abrir, e mudar o CEP limpa a posição no mapa (ela era de outro endereço).
 */
export function useBuscaDeCep(form: UseFormReturn<ValoresDePessoa>): StatusDaBusca {
  const somenteLeitura = useSomenteLeitura();
  const [status, setStatus] = useState<StatusDaBusca>({ tipo: "ocioso" });
  const digitos = soDigitos(form.watch("cep"));
  const ultimoConsultado = useRef(soDigitos(form.getValues("cep")));

  useEffect(() => {
    if (somenteLeitura || digitos.length !== 8 || digitos === ultimoConsultado.current) return;
    ultimoConsultado.current = digitos;
    let vigente = true;
    form.setValue("latitude", "", { shouldDirty: true });
    form.setValue("longitude", "", { shouldDirty: true });
    const ponte = enderecoNaPonte();
    if (!ponte) {
      setStatus({ tipo: "erro", mensagem: "A consulta de CEP não está disponível. Preencha o endereço manualmente." });
      return;
    }
    setStatus({ tipo: "buscando" });
    ponte
      .consultarCep(digitos)
      .then((r) => {
        if (!vigente) return;
        if (!r.ok) return setStatus({ tipo: "erro", mensagem: r.erro });
        const opcoes = { shouldDirty: true, shouldValidate: true } as const;
        if (r.logradouro) form.setValue("logradouro", r.logradouro, opcoes);
        if (r.bairro) form.setValue("bairro", r.bairro, opcoes);
        if (r.cidade) form.setValue("cidade", r.cidade, opcoes);
        if (r.uf) form.setValue("uf", r.uf, opcoes);
        setStatus({ tipo: "ok" });
        form.setFocus("numero");
      })
      .catch(() => vigente && setStatus({ tipo: "erro", mensagem: "Não foi possível consultar o CEP agora. Preencha o endereço manualmente." }));
    return () => {
      vigente = false;
    };
  }, [digitos, somenteLeitura, form]);

  return status;
}
