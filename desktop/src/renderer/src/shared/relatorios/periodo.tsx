import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { useNotificar } from "@/shared/ui/Toasts";

export type CargaDeRelatorio<T> = { ok: true; dados: T } | { ok: false; erro: string };

function emTexto(dia: Date): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${dia.getFullYear()}-${dois(dia.getMonth() + 1)}-${dois(dia.getDate())}`;
}

/** O período de um relatório (começa no mês de hoje) e os dados dele. Mudar as datas não recarrega sozinho. */
export function usePeriodoDoRelatorio<T>(carregar: (de: string, ate: string) => Promise<CargaDeRelatorio<T>>) {
  const notificar = useNotificar();
  const [de, setDe] = useState(() => emTexto(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [ate, setAte] = useState(() => emTexto(new Date()));
  const [dados, setDados] = useState<T | null>(null);
  const [carregando, setCarregando] = useState(true);

  const atualizar = useCallback(async () => {
    setCarregando(true);
    try {
      const resultado = await carregar(de, ate);
      if (resultado.ok) setDados(resultado.dados);
      else notificar({ tipo: "erro", texto: resultado.erro });
    } finally {
      setCarregando(false);
    }
  }, [carregar, de, ate, notificar]);

  // Só a primeira carga é automática: depois, quem muda as datas decide quando atualizar.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void atualizar(), []);

  return { de, setDe, ate, setAte, dados, carregando, atualizar };
}

type Periodo = ReturnType<typeof usePeriodoDoRelatorio>;

export function FiltroDePeriodo({ periodo, children }: { periodo: Pick<Periodo, "de" | "setDe" | "ate" | "setAte" | "carregando" | "atualizar">; children?: ReactNode }) {
  const { de, setDe, ate, setAte, carregando, atualizar } = periodo;
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void atualizar();
      }}
    >
      <Campo rotulo="De">{(id) => <CampoDeData id={id} className="w-44" value={de} onChange={(e) => setDe(e.target.value)} />}</Campo>
      <Campo rotulo="Até">{(id) => <CampoDeData id={id} className="w-44" value={ate} onChange={(e) => setAte(e.target.value)} />}</Campo>
      <Button type="submit" variante="contorno" ocupado={carregando} motivoDesabilitado={de === "" || ate === "" ? "Informe as duas datas." : undefined}>
        {carregando ? "Carregando..." : "Atualizar"}
      </Button>
      {children}
    </form>
  );
}
