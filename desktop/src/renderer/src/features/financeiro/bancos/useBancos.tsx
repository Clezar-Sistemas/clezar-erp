import { useEffect, useMemo, useState } from "react";
import { LogoDoBanco } from "@/shared/ui/LogoDeMarca";
import { useNotificar } from "@/shared/ui/Toasts";
import type { OpcaoDaLista } from "@/shared/ui/combobox";
import { carregarTodosOsBancos, type BancoResumo } from "./api";

/** "341 · ITAÚ UNIBANCO S.A.": o código antes do nome, que é como se procura um banco. */
export const rotuloDoBanco = (b: Pick<BancoResumo, "codigo" | "nome">) => `${b.codigo} · ${b.nome}`;

/** As opções do seletor de banco: a lista inteira do Brasil, por código. */
export function useBancos() {
  const notificar = useNotificar();
  const [bancos, setBancos] = useState<BancoResumo[] | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let atual = true;
    carregarTodosOsBancos()
      .then((lista) => atual && setBancos(lista))
      .catch(() => atual && setFalhou(true));
    return () => {
      atual = false;
    };
  }, []);

  useEffect(() => {
    if (falhou) notificar({ tipo: "erro", texto: "Não foi possível carregar a lista de bancos. Feche e abra a tela para tentar de novo." });
  }, [falhou, notificar]);

  const opcoes = useMemo<OpcaoDaLista[]>(() => (bancos ?? []).map((b) => ({
        valor: b.id,
        rotulo: rotuloDoBanco(b),
        marca: <LogoDoBanco codigo={b.codigo} nome={b.nome} />,
        conteudo: (
          <span className="flex items-center gap-2">
            <LogoDoBanco codigo={b.codigo} nome={b.nome} />
            {rotuloDoBanco(b)}
          </span>
        ),
      })), [bancos]);
  return { opcoes, carregando: bancos === null && !falhou };
}
