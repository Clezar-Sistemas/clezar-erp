import { useEffect, useState } from "react";
import { useBloqueioDeNavegacao } from "@/app/navegacao";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Carregando } from "@/shared/ui/Estados";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { useNotificar } from "@/shared/ui/Toasts";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { carregarSaldos, type SaldoResumo } from "../movimentacao/api";
import { aplicarInventario } from "./api";
import { anotar, itensContados, resumoDaContagem, type Contagem } from "./contagem";

const POR_PAGINA = 25;

/** Contar o estoque: digita-se o que há na prateleira e, no fim, o que difere é ajustado de uma vez. O que ficar em branco não muda. */
export function Inventario() {
  const notificar = useNotificar();
  const confirmar = useConfirmar();
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);
  const [produtos, setProdutos] = useState<SaldoResumo[] | null>(null);
  const [total, setTotal] = useState(0);
  const [contagem, setContagem] = useState<Contagem>({});
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [rodada, setRodada] = useState(0);
  const resumo = resumoDaContagem(contagem);
  useBloqueioDeNavegacao(resumo.contados > 0);

  useEffect(() => {
    let atual = true;
    const espera = setTimeout(() => {
      carregarSaldos({ busca: busca.trim(), filtros: {}, ordenar: [{ coluna: "referencia", direcao: "asc" }], pagina, tamanho: POR_PAGINA })
        .then((p) => {
          if (!atual) return;
          setProdutos(p.itens);
          setTotal(p.total);
        })
        .catch(() => atual && notificar({ tipo: "erro", texto: "Não foi possível carregar o estoque." }));
    }, 250);
    return () => {
      atual = false;
      clearTimeout(espera);
    };
  }, [busca, pagina, rodada, notificar]);

  async function aplicar() {
    const sim = await confirmar({
      titulo: "Aplicar os ajustes?",
      mensagem: `${resumo.diferentes} tamanho(s) mudam de saldo: ${resumo.aMais} peça(s) a mais e ${resumo.aMenos} a menos. O que não foi contado fica como está.`,
      confirmar: "Aplicar ajustes",
    });
    if (!sim) return;
    setSalvando(true);
    try {
      const resultado = await aplicarInventario({ itens: itensContados(contagem), observacao: observacao.trim() || null });
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `Estoque ajustado: ${Number(resultado.dados.ajustados)} tamanho(s) ajustado(s).` });
        setContagem({});
        setObservacao("");
      } else notificar({ tipo: "erro", texto: resultado.erro });
      setRodada((r) => r + 1);
    } finally {
      setSalvando(false);
    }
  }

  const paginas = Math.max(Math.ceil(total / POR_PAGINA), 1);

  return (
    <div className="flex flex-col gap-4 p-6">
      <header className="flex items-center gap-2">
        <VoltarDoDesvio />
        <h1 className="text-lg font-semibold">Ajustar estoque</h1>
        <DicaDeAjuda texto="Digite quantas peças há de cada tamanho. A contagem fica guardada ao buscar ou trocar de página. Se um saldo mudar enquanto você conta (uma venda, por exemplo), o sistema pede para contar de novo." />
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <Campo rotulo="Buscar por referência ou nome" className="flex w-80 flex-col gap-1.5">
          {(id) => (
            <Input
              id={id}
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setPagina(1);
              }}
            />
          )}
        </Campo>
        <Campo rotulo="Observação (opcional)" className="flex w-80 flex-col gap-1.5">{(id) => <Input id={id} maxLength={200} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
      </div>

      {!produtos ? (
        <Carregando rotulo="Carregando o estoque" linhas={4} />
      ) : produtos.length === 0 ? (
        <p className="text-sm text-suave">Nenhum produto nesta busca.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-borda rounded-xl border border-borda">
          {produtos.map((p) => (
            <li key={p.produtoId} className="flex flex-wrap items-center gap-4 px-3 py-2">
              <span className="w-64 text-sm">
                {p.referencia} · {p.produto}
              </span>
              {p.tamanhos.map((t) => {
                const contado = contagem[t.skuId];
                const difere = contado !== undefined && Number(contado.texto) !== contado.visto;
                return (
                  <label key={t.skuId} className="flex w-20 flex-col gap-0.5 text-xs text-suave">
                    {t.tamanho} · há {Number(t.quantidade)}
                    <Input
                      aria-label={`Contado de ${p.referencia} ${t.tamanho}`}
                      inputMode="numeric"
                      autoComplete="off"
                      className={`text-right tabular-nums ${difere ? "border-alerta" : ""}`}
                      value={contado?.texto ?? ""}
                      onChange={(e) => setContagem((c) => anotar(c, t.skuId, e.target.value, Number(t.quantidade)))}
                    />
                  </label>
                );
              })}
            </li>
          ))}
        </ul>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <Button type="button" variante="contorno" motivoDesabilitado={pagina > 1 ? undefined : "Você está na primeira página."} onClick={() => setPagina((p) => p - 1)}>
            Anterior
          </Button>
          <span className="text-suave">
            Página {pagina} de {paginas}
          </span>
          <Button type="button" variante="contorno" motivoDesabilitado={pagina < paginas ? undefined : "Você está na última página."} onClick={() => setPagina((p) => p + 1)}>
            Próxima
          </Button>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span aria-live="polite">
            {resumo.contados} contado(s), {resumo.diferentes} com diferença
          </span>
          <Button type="button" ocupado={salvando} motivoDesabilitado={resumo.contados === 0 ? "Conte ao menos um tamanho." : undefined} onClick={() => void aplicar()}>
            {salvando ? "Aplicando..." : "Aplicar ajustes"}
          </Button>
        </div>
      </footer>
    </div>
  );
}
