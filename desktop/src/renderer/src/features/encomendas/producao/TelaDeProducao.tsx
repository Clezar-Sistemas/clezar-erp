import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useBloqueioDeNavegacao } from "@/app/navegacao";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { useNotificar } from "@/shared/ui/Toasts";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { formatarData } from "@/shared/lib/formatos";
import { avisarMudanca, useAoMudar } from "@/shared/lib/mudancas";
import { useSugestao } from "@/shared/lib/sugestoes";
import { carregarEncomendas, iniciarProducao, obterEncomenda, registrarProducao, type Encomenda, type StatusDaEncomenda } from "@/features/encomendas/registros/api";
import { faltaFabricar, RAIZ_DAS_ENCOMENDAS } from "@/features/encomendas/registros/valores";
import { aFabricar, lancamentoDaEncomenda, tudoPronto } from "./lancamento";

const POR_FABRICAR: StatusDaEncomenda[] = ["Aberta", "EmProducao"];

/** As encomendas com peça por fazer, com as peças, da entrega mais próxima para a mais distante. */
async function carregarPorFabricar(): Promise<Encomenda[]> {
  const paginas = await Promise.all(POR_FABRICAR.map((status) => carregarEncomendas({ busca: "", filtros: { status }, ordenar: [{ coluna: "previsao", direcao: "asc" }], pagina: 1, tamanho: 100 })));
  const detalhes = await Promise.all(paginas.flatMap((p) => p.itens).map((e) => obterEncomenda(e.id)));
  return detalhes
    .flatMap(({ registro }) => (registro && aFabricar(registro).some((i) => faltaFabricar(i) > 0) ? [registro] : []))
    .sort((a, b) => a.previsaoDeEntrega.localeCompare(b.previsaoDeEntrega) || Number(a.numero) - Number(b.numero));
}

/**
 * Tudo o que falta fabricar, numa grade só: digita-se o que ficou pronto em quantas encomendas for e salva-se de uma vez.
 * O fabricado fica reservado para o cliente e não entra no estoque.
 */
export function TelaDeProducao() {
  const notificar = useNotificar();
  const [encomendas, setEncomendas] = useState<Encomenda[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [digitados, setDigitados] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [alvo, setAlvo] = useState<string | null>(null);
  const secoes = useRef(new Map<string, HTMLElement>());
  useSugestao("producao.encomenda", setAlvo);

  const carregar = useCallback(() => {
    carregarPorFabricar()
      .then((lista) => {
        setEncomendas(lista);
        setFalhou(false);
      })
      .catch(() => setFalhou(true));
  }, []);
  useEffect(carregar, [carregar]);
  useAoMudar(RAIZ_DAS_ENCOMENDAS, carregar);

  // Veio de uma encomenda: ela aparece no alto, com o cursor na primeira peça.
  useEffect(() => {
    const secao = alvo ? secoes.current.get(alvo) : undefined;
    if (!secao) return;
    secao.scrollIntoView?.({ block: "start" });
    secao.querySelector("input")?.focus({ preventScroll: true });
    setAlvo(null);
  }, [alvo, encomendas]);

  const digitando = Object.values(digitados).some((v) => v !== "");
  useBloqueioDeNavegacao(digitando);

  const lancamentos = (encomendas ?? []).map((encomenda) => ({ encomenda, ...lancamentoDaEncomenda(encomenda, digitados) }));
  const problema = lancamentos.find((l) => l.problema)?.problema;
  const aSalvar = lancamentos.filter((l) => l.itens.length > 0);
  const pecas = aSalvar.reduce((soma, l) => soma + l.itens.reduce((s, i) => s + i.quantidade, 0), 0);
  const porFabricar = (encomendas ?? []).reduce((soma, e) => soma + aFabricar(e).reduce((s, i) => s + faltaFabricar(i), 0), 0);
  const motivo = problema ?? (aSalvar.length === 0 ? "Informe em cada peça quanto ficou pronto." : undefined);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (motivo || salvando) return;
    setSalvando(true);
    let salvas = 0;
    try {
      // Uma de cada vez: cada encomenda é um registro, e a que falhar continua digitada.
      for (const { encomenda, itens } of aSalvar) {
        const resultado = await registrarProducao(encomenda.id, itens);
        if (resultado.ok) {
          salvas++;
          setDigitados((d) => ({ ...d, ...Object.fromEntries(itens.map((i) => [i.itemDeEncomendaId, ""])) }));
        } else {
          notificar({ tipo: "erro", texto: `${encomenda.referencia}: ${Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "não foi possível registrar."}` });
        }
      }
    } finally {
      setSalvando(false);
    }
    if (salvas > 0) {
      notificar({ tipo: "sucesso", texto: salvas === 1 ? "Produção de 1 encomenda registrada." : `Produção de ${salvas} encomendas registrada.` });
      avisarMudanca(RAIZ_DAS_ENCOMENDAS);
      carregar();
    }
  }

  async function marcarComoIniciada(encomenda: Encomenda) {
    const resultado = await iniciarProducao(encomenda.id);
    if (!resultado.ok) return notificar({ tipo: "erro", texto: resultado.erro ?? "Não foi possível marcar a encomenda." });
    notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} em produção.` });
    avisarMudanca(RAIZ_DAS_ENCOMENDAS);
    carregar();
  }

  return (
    <form className="flex min-h-full flex-col bg-fundo-suave" noValidate aria-label="Produção" onSubmit={(e) => void salvar(e)}>
      <header className="superficie-de-trabalho sticky top-0 z-10 flex flex-wrap items-center gap-3 px-6 py-3">
        <VoltarDoDesvio />
        <h1 className="text-lg font-semibold">Produção</h1>
        {encomendas && encomendas.length > 0 && (
          <span className="ml-auto text-sm text-suave">
            {encomendas.length === 1 ? "1 encomenda" : `${encomendas.length} encomendas`} · {porFabricar === 1 ? "1 peça por fabricar" : `${porFabricar} peças por fabricar`}
          </span>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 px-6 pb-8 pt-2">
        {falhou ? (
          <EstadoVazio titulo="Não foi possível carregar a produção" descricao="Tente de novo em instantes." acao={<Button type="button" onClick={carregar}>Tentar de novo</Button>} />
        ) : !encomendas ? (
          <Carregando rotulo="Carregando a produção" />
        ) : encomendas.length === 0 ? (
          <EstadoVazio titulo="Nada por fabricar" descricao="Não há encomenda esperando peça." />
        ) : (
          encomendas.map((encomenda) => (
            <section
              key={encomenda.id}
              ref={(no) => {
                if (no) secoes.current.set(encomenda.id, no);
                else secoes.current.delete(encomenda.id);
              }}
              aria-label={`${encomenda.referencia} · ${encomenda.cliente}`}
              className="scroll-mt-20 overflow-hidden rounded-2xl border border-borda bg-cartao"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borda bg-fundo-suave/55 px-4 py-2">
                <p className="min-w-0 text-sm font-medium">
                  {encomenda.cliente}
                  <span className="ml-2 text-xs font-normal text-suave">
                    {encomenda.referencia} · entrega {formatarData(encomenda.previsaoDeEntrega)}
                  </span>
                </p>
                <span className="flex gap-1.5">
                  {encomenda.status === "Aberta" && (
                    <Button type="button" variante="fantasma" tamanho="pequeno" onClick={() => void marcarComoIniciada(encomenda)}>
                      Marcar como iniciada
                    </Button>
                  )}
                  <Button type="button" variante="contorno" tamanho="pequeno" aria-label={`Tudo pronto na ${encomenda.referencia}`} onClick={() => setDigitados((d) => ({ ...d, ...tudoPronto(encomenda) }))}>
                    Tudo pronto
                  </Button>
                </span>
              </div>
              <ul className="divide-y divide-borda">
                {aFabricar(encomenda).map((i) => (
                  <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_7rem_7rem] items-center gap-3 px-4 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate">
                        {i.produto} · <span className="font-medium">{i.tamanho}</span>
                      </span>
                      {i.observacao && <span className="block truncate text-xs text-suave">{i.observacao}</span>}
                    </span>
                    <span className="text-right tabular-nums text-suave">
                      {Number(i.fabricada)} de {Number(i.solicitada)} prontas
                    </span>
                    <Input
                      aria-label={`Ficou pronto de ${i.produto} ${i.tamanho} na ${encomenda.referencia}`}
                      inputMode="numeric"
                      autoComplete="off"
                      className="text-right tabular-nums"
                      value={digitados[i.id] ?? ""}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setDigitados((d) => ({ ...d, [i.id]: e.target.value.replace(/[^\d+-]/g, "").slice(0, 6) }))}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <div data-rodape-do-formulario="" className="superficie-de-trabalho sticky bottom-0 z-10 flex flex-wrap items-center justify-center gap-3 border-t border-borda px-6 py-3">
        {pecas !== 0 && <span className="text-sm text-suave">{pecas === 1 ? "1 peça para salvar" : `${pecas} peças para salvar`}</span>}
        <Button type="submit" ocupado={salvando} motivoDesabilitado={motivo} lado="acima">
          {salvando ? "Salvando..." : "Salvar produção"}
        </Button>
      </div>
    </form>
  );
}
