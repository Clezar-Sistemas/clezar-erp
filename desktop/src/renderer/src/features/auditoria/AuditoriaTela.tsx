import { useCallback, useEffect, useState } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { Input, Label } from "@/shared/ui/campos";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { useSugestao } from "@/shared/lib/sugestoes";
import { lerAlteracoes } from "./alteracoes";
import { listarAuditoria, listarEntidadesAuditadas, TAMANHO_DA_PAGINA, type FiltroDaAuditoria, type RegistroDeAuditoria } from "./api";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

const ACOES = [
  { valor: "", rotulo: "Todas as ações" },
  { valor: "Criado", rotulo: "Criado" },
  { valor: "Alterado", rotulo: "Alterado" },
  { valor: "Excluido", rotulo: "Excluído" },
];
const TOM: Record<string, TomDoSelo> = { Criado: "sucesso", Alterado: "alerta", Excluido: "perigo" };
const FILTRO_VAZIO: FiltroDaAuditoria = { entidade: "", entidadeId: "", acao: "", de: "", ate: "", pagina: 1 };
const classeDoSelect =
  "h-[2.875rem] w-full rounded-[0.875rem] border border-borda-campo bg-campo px-3 text-sm text-texto focus-visible:border-foco focus-visible:outline-none";
const quando = (data: string) => new Date(data).toLocaleString("pt-BR");

/**
 * Histórico de alterações da empresa: quem mexeu, quando e o que mudou em cada registro (só leitura: o log é imutável).
 * Os detalhes de venda, ficha, encomenda e conta abrem esta tela já filtrada pelo registro (sugestão "auditoria.entidadeId").
 */
export function AuditoriaTela() {
  const [filtro, setFiltro] = useState<FiltroDaAuditoria>(FILTRO_VAZIO);
  const [entidades, setEntidades] = useState<string[]>([]);
  const [resultado, setResultado] = useState<{ itens: RegistroDeAuditoria[]; total: number } | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);

  useSugestao("auditoria.entidadeId", (id) => setFiltro((f) => ({ ...f, entidadeId: id, pagina: 1 })));
  useSugestao("auditoria.entidade", (nome) => setFiltro((f) => ({ ...f, entidade: nome, pagina: 1 })));

  useEffect(() => {
    void listarEntidadesAuditadas().then(setEntidades).catch(() => setEntidades([]));
  }, []);

  const carregar = useCallback(() => {
    setFalhou(false);
    listarAuditoria(filtro)
      .then((r) => (r ? setResultado(r) : setFalhou(true)))
      .catch(() => setFalhou(true));
  }, [filtro]);
  useEffect(carregar, [carregar]);

  const mudar = (parcial: Partial<FiltroDaAuditoria>) => setFiltro((f) => ({ ...f, ...parcial, pagina: parcial.pagina ?? 1 }));
  const paginas = resultado ? Math.max(1, Math.ceil(resultado.total / TAMANHO_DA_PAGINA)) : 1;

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-center gap-2">
        <VoltarDoDesvio />
        <h1 className="text-xl font-semibold">Auditoria</h1>
      </div>

      <form className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] items-end gap-3" onSubmit={(e) => e.preventDefault()}>
        <div className="flex flex-col gap-1">
          <Label htmlFor="aud-entidade">Registro</Label>
          <select id="aud-entidade" className={classeDoSelect} value={filtro.entidade} onChange={(e) => mudar({ entidade: e.target.value })}>
            <option value="">Todos</option>
            {entidades.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="aud-acao">Ação</Label>
          <select id="aud-acao" className={classeDoSelect} value={filtro.acao} onChange={(e) => mudar({ acao: e.target.value })}>
            {ACOES.map((a) => (
              <option key={a.valor} value={a.valor}>
                {a.rotulo}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="aud-de">De</Label>
          <CampoDeData id="aud-de" value={filtro.de} onChange={(e) => mudar({ de: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="aud-ate">Até</Label>
          <CampoDeData id="aud-ate" value={filtro.ate} onChange={(e) => mudar({ ate: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="aud-id">Código do registro</Label>
          <Input id="aud-id" value={filtro.entidadeId} onChange={(e) => mudar({ entidadeId: e.target.value })} />
        </div>
        <Button variante="contorno" type="button" onClick={() => setFiltro(FILTRO_VAZIO)}>
          Limpar filtros
        </Button>
      </form>

      {falhou ? (
        <EstadoVazio titulo="Não foi possível carregar a auditoria" descricao="Tente de novo em instantes." acao={<Button onClick={carregar}>Tentar de novo</Button>} />
      ) : !resultado ? (
        <Carregando rotulo="Carregando auditoria" />
      ) : resultado.itens.length === 0 ? (
        <EstadoVazio titulo="Nenhum registro encontrado" descricao="Ajuste os filtros para ver outras alterações." />
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-borda border-y border-borda">
            {resultado.itens.map((r) => (
              <Linha key={r.id} registro={r} aberto={aberto === r.id} alternar={() => setAberto((a) => (a === r.id ? null : r.id))} />
            ))}
          </ul>
          <div className="flex items-center justify-between text-sm text-suave">
            <span>{resultado.total} registro(s)</span>
            <div className="flex items-center gap-2">
              <Button variante="contorno" tamanho="pequeno" disabled={filtro.pagina <= 1} onClick={() => mudar({ pagina: filtro.pagina - 1 })}>
                Anterior
              </Button>
              <span>
                Página {filtro.pagina} de {paginas}
              </span>
              <Button variante="contorno" tamanho="pequeno" disabled={filtro.pagina >= paginas} onClick={() => mudar({ pagina: filtro.pagina + 1 })}>
                Próxima
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Linha({ registro: r, aberto, alternar }: { registro: RegistroDeAuditoria; aberto: boolean; alternar: () => void }) {
  const mudancas = aberto ? lerAlteracoes(r.alteracoes, r.acao) : null;
  return (
    <li className="py-2">
      <button type="button" aria-expanded={aberto} className="flex w-full flex-wrap items-center gap-3 rounded-lg px-1 py-1 text-left hover:bg-realce" onClick={alternar}>
        <span className="w-40 shrink-0 text-sm text-suave">{quando(r.quando)}</span>
        <Selo tom={TOM[r.acao] ?? "neutro"}>{r.acao === "Excluido" ? "Excluído" : r.acao}</Selo>
        <span className="text-sm font-medium">{r.entidade}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-suave" title={r.entidadeId}>
          {r.entidadeId}
        </span>
        <span className="text-sm">{r.usuario}</span>
      </button>
      {aberto && (
        <div className="mt-2 rounded-lg bg-fundo-suave p-3 text-sm">
          {mudancas === null ? (
            <pre className="whitespace-pre-wrap break-all text-xs">{r.alteracoes}</pre>
          ) : mudancas.length === 0 ? (
            <p className="text-suave">Sem campos alterados.</p>
          ) : (
            <table className="w-full text-left">
              <thead className="text-xs text-suave">
                <tr>
                  <th className="pr-4 font-medium">Campo</th>
                  <th className="pr-4 font-medium">Antes</th>
                  <th className="font-medium">Depois</th>
                </tr>
              </thead>
              <tbody>
                {mudancas.map((m) => (
                  <tr key={m.campo} className="border-t border-borda align-top">
                    <td className="py-1 pr-4 font-medium">{m.campo}</td>
                    <td className="py-1 pr-4 break-all">{m.antes ?? "—"}</td>
                    <td className="py-1 break-all">{m.depois ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </li>
  );
}
