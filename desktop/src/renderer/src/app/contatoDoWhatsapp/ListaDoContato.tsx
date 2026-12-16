import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { PaginaGrid } from "@/shared/grid/logica";
import { useAoMudar } from "@/shared/lib/mudancas";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";

/** Quantos registros o painel mostra; o resto fica na lista do módulo. */
export const LIMITE_NO_PAINEL = 20;

interface Props<T> {
  /** Muda quando a pessoa muda: refaz a consulta. */
  carregar: () => Promise<PaginaGrid<T>>;
  /** A chave que avisa que esses registros mudaram (ex.: uma venda registrada em outra aba). */
  raiz: string;
  vazio: string;
  /** O conteúdo de cada linha. */
  linha: (item: T) => ReactNode;
  /** A consulta do registro (um diálogo sobre a tela). */
  detalhe?: (id: string | null, aoFechar: () => void, aoMudar: () => void) => ReactNode;
  /** Para o registro sem diálogo de consulta: o que o clique na linha faz. */
  aoEscolher?: (item: T) => void;
}

/** Os registros do contato num módulo: cada linha abre a consulta dele. */
export function ListaDoContato<T extends { id: string }>({ carregar, raiz, vazio, linha, detalhe, aoEscolher }: Props<T>) {
  const [pagina, setPagina] = useState<PaginaGrid<T> | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  useAoMudar(raiz, recarregar);

  useEffect(() => {
    let atual = true;
    carregar().then(
      (p) => {
        if (!atual) return;
        setPagina(p);
        setFalhou(false);
      },
      () => atual && setFalhou(true),
    );
    return () => {
      atual = false;
    };
  }, [carregar, versao]);

  if (falhou) return <EstadoVazio titulo="Não foi possível carregar" acao={<Button variante="contorno" tamanho="pequeno" onClick={recarregar}>Tentar de novo</Button>} />;
  if (!pagina) return <Carregando rotulo="Carregando" />;

  return (
    <>
      {pagina.itens.length === 0 && <p className="text-sm text-suave">{vazio}</p>}
      <ul className="flex flex-col gap-2">
        {pagina.itens.map((item) => (
          <li key={item.id}>
            <button type="button" className="flex w-full flex-col gap-1 rounded-lg border border-borda bg-cartao p-3 text-left text-sm hover:bg-realce" onClick={() => (aoEscolher ? aoEscolher(item) : setAberto(item.id))}>
              {linha(item)}
            </button>
          </li>
        ))}
      </ul>
      {pagina.total > pagina.itens.length && (
        <p className="text-xs text-suave">
          Mostrando {pagina.itens.length} de {pagina.total}.
        </p>
      )}
      {detalhe?.(aberto, () => setAberto(null), recarregar)}
    </>
  );
}
