import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoErro } from "@/shared/ui/Estados";
import { cn } from "@/shared/lib/utils";
import { reais } from "@/features/financeiro/titulos/valores";
import { AjustarConta } from "./AjustarConta";
import { carregarSaldos, type SaldoDaConta } from "./api";
import { TransferirEntreContas } from "./TransferirEntreContas";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

/** O saldo de cada conta (o inicial mais os lançamentos), com a soma de todas e os atalhos para transferir e ajustar. */
export function SaldosDasContas() {
  const [saldos, setSaldos] = useState<SaldoDaConta[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [transferindo, setTransferindo] = useState(false);
  const [ajustando, setAjustando] = useState<string | null>(null);

  const recarregar = useCallback(() => {
    setFalhou(false);
    void carregarSaldos().then((s) => (s ? setSaldos(s) : setFalhou(true)));
  }, []);
  useEffect(recarregar, [recarregar]);

  const ativas = useMemo(() => (saldos ?? []).filter((s) => s.ativo).map((s) => ({ valor: s.contaBancariaId, rotulo: s.nome })), [saldos]);
  const total = (saldos ?? []).filter((s) => s.ativo).reduce((soma, s) => soma + Math.round(Number(s.saldo) * 100), 0);

  if (falhou) return <EstadoErro erro={{ tipo: "servidor", titulo: "Não foi possível carregar os saldos", detalhe: "Verifique a conexão e tente de novo.", repetivel: true }} aoTentarNovamente={recarregar} />;
  if (!saldos) return <Carregando rotulo="Carregando saldos" linhas={3} />;

  return (
    <div className="flex flex-col gap-4 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2">
          <VoltarDoDesvio />
          <div>
            <h1 className="text-lg font-semibold">Saldo das contas</h1>
            <p className="text-sm text-suave">
              Total nas contas ativas: <strong className={cn("tabular-nums", total < 0 ? "text-perigo" : "text-texto")}>{reais(total / 100)}</strong>
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variante="contorno" onClick={() => setTransferindo(true)} motivoDesabilitado={ativas.length < 2 ? "Cadastre ao menos duas contas." : undefined}>
            Transferir entre contas
          </Button>
          <Button variante="contorno" onClick={() => setAjustando("")} motivoDesabilitado={ativas.length < 1 ? "Cadastre uma conta." : undefined}>
            Ajustar saldo
          </Button>
        </div>
      </header>

      {saldos.length === 0 ? (
        <p className="text-sm text-suave">Nenhuma conta cadastrada ainda. Cadastre em Financeiro › Contas bancárias.</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
          {saldos.map((s) => (
            <li key={s.contaBancariaId} className={cn("flex flex-col gap-2 rounded-padrao border border-borda bg-cartao p-4", !s.ativo && "opacity-60")}>
              <span className="text-sm font-medium">
                {s.nome}
                {!s.ativo && <span className="ml-2 text-xs font-normal text-suave">(inativa)</span>}
              </span>
              <span className={cn("text-2xl font-semibold tabular-nums", Number(s.saldo) < 0 && "text-perigo")}>{reais(s.saldo)}</span>
              <span className="text-xs text-suave">
                Inicial {reais(s.saldoInicial)} · movimento {reais(s.movimento)}
              </span>
              {s.ativo && (
                <Button tamanho="pequeno" variante="fantasma" className="self-start" aria-label={`Ajustar o saldo de ${s.nome}`} onClick={() => setAjustando(s.contaBancariaId)}>
                  Ajustar
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <TransferirEntreContas aberto={transferindo} contas={ativas} aoFechar={() => setTransferindo(false)} aoTransferido={recarregar} />
      <AjustarConta aberto={ajustando !== null} contas={ativas} contaInicial={ajustando ?? ""} aoFechar={() => setAjustando(null)} aoAjustado={recarregar} />
    </div>
  );
}
