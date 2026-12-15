import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { useNotificar } from "@/shared/ui/Toasts";
import { Campo } from "@/shared/ui/Campo";
import { hojeEmTexto } from "@/features/financeiro/titulos/valores";
import type { ResultadoDaConsulta } from "./api";

/** Hoje mais alguns dias, em texto aaaa-mm-dd. */
export function diaDaquiA(dias: number): string {
  const data = new Date();
  data.setDate(data.getDate() + dias);
  return hojeEmTexto(data);
}

/**
 * O estado de uma consulta por período (de/até): carrega ao abrir e a cada "Atualizar". O motivo da recusa do servidor (período
 * invertido, longo demais) sai como toast, e a tela segue com os últimos dados bons.
 */
export function useConsultaDePeriodo<T>(buscar: (de: string, ate: string) => Promise<ResultadoDaConsulta<T>>, inicial?: { de: string; ate: string }) {
  const notificar = useNotificar();
  const [de, setDe] = useState(inicial?.de ?? diaDaquiA(0));
  const [ate, setAte] = useState(inicial?.ate ?? diaDaquiA(30));
  const [dados, setDados] = useState<T | null>(null);
  const [carregando, setCarregando] = useState(true);

  const atualizar = useCallback(async () => {
    setCarregando(true);
    try {
      const resultado = await buscar(de, ate);
      if (resultado.ok) setDados(resultado.dados);
      else notificar({ tipo: "erro", texto: resultado.erro });
    } finally {
      setCarregando(false);
    }
  }, [buscar, de, ate, notificar]);

  // Só a primeira carga é automática: depois, quem muda as datas decide quando atualizar.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void atualizar(), []);

  return { de, ate, setDe, setAte, dados, carregando, atualizar };
}

/** As duas datas e o botão de atualizar, no topo das consultas por período. */
export function PeriodoDaConsulta({ de, ate, setDe, setAte, carregando, atualizar }: Pick<ReturnType<typeof useConsultaDePeriodo>, "de" | "ate" | "setDe" | "setAte" | "carregando" | "atualizar">) {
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
    </form>
  );
}
