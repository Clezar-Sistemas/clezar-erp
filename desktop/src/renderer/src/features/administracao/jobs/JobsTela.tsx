import { useCallback, useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { Selo } from "@/shared/ui/selo";
import { useNotificar } from "@/shared/ui/Toasts";
import { executarJob, listarExecucoes, listarJobs, type Execucao, type Job } from "./api";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

const quando = (data: string) => new Date(data).toLocaleString("pt-BR");

/** Tarefas que só o administrador dispara (consulta de bancos etc.), com o resultado da última rodada e o histórico. */
export function JobsTela() {
  const notificar = useNotificar();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [historico, setHistorico] = useState<Execucao[]>([]);
  const [falhou, setFalhou] = useState(false);
  const [rodando, setRodando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const [j, h] = await Promise.all([listarJobs(), listarExecucoes()]);
    if (!j) {
      setFalhou(true);
      return;
    }
    setJobs(j);
    setHistorico(h ?? []);
  }, []);

  useEffect(() => {
    void carregar().catch(() => setFalhou(true));
  }, [carregar]);

  async function executar(job: Job) {
    setRodando(job.chave);
    try {
      const r = await executarJob(job.chave);
      if (!r.ok) notificar({ tipo: "erro", texto: r.erro });
      else notificar({ tipo: r.execucao.sucesso ? "sucesso" : "erro", texto: `${job.nome}: ${r.execucao.mensagem}` });
      await carregar();
    } finally {
      setRodando(null);
    }
  }

  if (falhou) return <EstadoVazio titulo="Não foi possível carregar os jobs" descricao="Feche e abra a tela para tentar de novo." />;
  if (!jobs) return <Carregando rotulo="Carregando jobs" linhas={3} />;

  const nomes = new Map(jobs.map((j) => [j.chave, j.nome]));
  return (
    <div className="flex flex-col gap-8 p-6">
      <div className="flex items-center gap-2">
        <VoltarDoDesvio />
        <h1 className="text-xl font-semibold">Jobs</h1>
      </div>

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(22rem,1fr))] gap-3">
        {jobs.map((j) => (
          <li key={j.chave} className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-4 shadow-cartao">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-medium">{j.nome}</h2>
              {j.ultimaExecucao ? <Selo tom={j.ultimaExecucao.sucesso ? "sucesso" : "perigo"}>{j.ultimaExecucao.sucesso ? "Última deu certo" : "Última falhou"}</Selo> : <Selo>Nunca rodou</Selo>}
            </div>
            <p className="flex-1 text-sm text-suave">{j.descricao}</p>
            {j.ultimaExecucao && (
              <p className="text-xs text-suave">
                {quando(j.ultimaExecucao.iniciadoEm)} · {j.ultimaExecucao.mensagem}
              </p>
            )}
            <Button className="self-start" tamanho="pequeno" disabled={rodando !== null} aria-label={`Executar ${j.nome}`} onClick={() => void executar(j)}>
              {rodando === j.chave ? "Executando..." : "Executar agora"}
            </Button>
          </li>
        ))}
      </ul>

      <section aria-label="Histórico" className="flex flex-col gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wide text-tinta">Histórico</h2>
        {historico.length === 0 ? (
          <p className="text-sm text-suave">Nenhuma execução ainda.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-suave">
              <tr>
                <th className="py-1 pr-4 font-medium">Quando</th>
                <th className="py-1 pr-4 font-medium">Job</th>
                <th className="py-1 pr-4 font-medium">Resultado</th>
                <th className="py-1 font-medium">Por</th>
              </tr>
            </thead>
            <tbody>
              {historico.map((e) => (
                <tr key={e.id} className="border-t border-borda">
                  <td className="py-1.5 pr-4 whitespace-nowrap">{quando(e.iniciadoEm)}</td>
                  <td className="py-1.5 pr-4">{nomes.get(e.chave) ?? e.chave}</td>
                  <td className="py-1.5 pr-4">
                    <Selo tom={e.sucesso ? "sucesso" : "perigo"}>{e.sucesso ? "Sucesso" : "Falha"}</Selo> <span className="text-suave">{e.mensagem}</span>
                  </td>
                  <td className="py-1.5">{e.disparadoPor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
