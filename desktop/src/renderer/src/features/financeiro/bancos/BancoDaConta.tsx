import { useEffect, useState } from "react";
import { LogoDoBanco } from "@/shared/ui/LogoDeMarca";
import { carregarTodosOsBancos } from "./api";

/** O código do banco a partir do nome, na lista (já guardada) de bancos. A lista de contas só traz o nome. */
function useCodigoDoBanco(nome: string): string | null {
  const [codigo, setCodigo] = useState<string | null>(null);
  useEffect(() => {
    let atual = true;
    carregarTodosOsBancos()
      .then((lista) => atual && setCodigo(lista.find((b) => b.nome === nome)?.codigo ?? null))
      .catch(() => undefined);
    return () => {
      atual = false;
    };
  }, [nome]);
  return codigo;
}

/** O nome do banco da conta, com o logo ao lado. Sem o código ainda (ou sem banco), só o texto. */
export function BancoDaConta({ nome }: { nome: string | null }) {
  const codigo = useCodigoDoBanco(nome ?? "");
  if (!nome) return <>—</>;
  return (
    <span className="inline-flex items-center gap-2">
      {codigo && <LogoDoBanco codigo={codigo} nome={nome} />}
      {nome}
    </span>
  );
}
