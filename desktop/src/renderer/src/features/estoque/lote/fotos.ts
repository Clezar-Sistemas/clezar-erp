import { useCallback, useEffect, useRef, useState } from "react";
import { reduzirFoto } from "@/shared/lib/imagem";
import { MAXIMO_DE_FOTOS } from "@/features/estoque/produtos/ImagensDoProduto";

/** Uma foto que espera o produto existir: já reduzida, com a prévia. */
export interface FotoDaLinha {
  id: string;
  nome: string;
  url: string;
  arquivo: Blob;
}

export type FotosDoLote = ReadonlyMap<number, FotoDaLinha[]>;

const chave = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();

/**
 * A que linha cada arquivo pertence, pelo nome: a referência (ou o nome do produto) e, para as seguintes, "_2" ou " (2)". "PJ-001.jpg" é a
 * principal, "PJ-001_2.jpg" a segunda. Nome que serve a duas linhas, ou a nenhuma, sobra.
 */
export function distribuir<T>(arquivos: T[], nomeDe: (arquivo: T) => string, linhas: { linha: number; referencia: string; nome: string }[]): { porLinha: Map<number, T[]>; sobras: T[] } {
  const donos = new Map<string, Set<number>>();
  for (const l of linhas)
    for (const texto of [l.referencia, l.nome]) {
      const k = chave(texto);
      if (k) donos.set(k, (donos.get(k) ?? new Set()).add(l.linha));
    }

  const achados = new Map<number, { ordem: number; arquivo: T }[]>();
  const sobras: T[] = [];
  for (const arquivo of arquivos) {
    const base = chave(nomeDe(arquivo).replace(/\.[^.]+$/, ""));
    const sufixo = /(?:_(\d{1,2})| \((\d{1,2})\))$/.exec(base);
    // O nome inteiro vem antes: uma referência pode terminar em "_2".
    const exato = donos.get(base);
    const linhasDoNome = exato ?? (sufixo ? donos.get(base.slice(0, -sufixo[0].length)) : undefined);
    if (linhasDoNome?.size !== 1) {
      sobras.push(arquivo);
      continue;
    }
    const linha = [...linhasDoNome][0]!;
    const ordem = exato ? 1 : Number(sufixo![1] ?? sufixo![2]);
    achados.set(linha, [...(achados.get(linha) ?? []), { ordem, arquivo }]);
  }

  const porLinha = new Map([...achados].map(([linha, lista]) => [linha, lista.sort((a, b) => a.ordem - b.ordem || nomeDe(a.arquivo).localeCompare(nomeDe(b.arquivo))).map((x) => x.arquivo)]));
  return { porLinha, sobras };
}

/** As fotos escolhidas para cada linha, até o produto ser criado. */
export function useFotosDoLote(aoRecusar: (mensagem: string) => void) {
  const [fotos, setFotos] = useState<FotosDoLote>(new Map());
  const atual = useRef(fotos);
  atual.current = fotos;

  // As prévias são endereços temporários do navegador: soltam-se ao sair.
  useEffect(() => () => atual.current.forEach((lista) => lista.forEach((f) => URL.revokeObjectURL(f.url))), []);

  const mudar = useCallback((mudanca: (mapa: Map<number, FotoDaLinha[]>) => void) => {
    setFotos((antes) => {
      const depois = new Map(antes);
      mudanca(depois);
      atual.current = depois;
      return depois;
    });
  }, []);

  const adicionar = useCallback(
    async (linha: number, arquivos: File[]) => {
      const cabem = MAXIMO_DE_FOTOS - (atual.current.get(linha)?.length ?? 0);
      if (arquivos.length > cabem) aoRecusar(`Cada produto tem até ${MAXIMO_DE_FOTOS} fotos.`);
      const novas: FotoDaLinha[] = [];
      for (const arquivo of arquivos.slice(0, Math.max(0, cabem))) {
        try {
          const reduzida = await reduzirFoto(arquivo);
          novas.push({ id: crypto.randomUUID(), nome: arquivo.name, url: URL.createObjectURL(reduzida), arquivo: reduzida });
        } catch {
          aoRecusar(`Não foi possível abrir "${arquivo.name}". Use uma foto JPEG, PNG ou WebP.`);
        }
      }
      if (novas.length > 0) mudar((mapa) => mapa.set(linha, [...(mapa.get(linha) ?? []), ...novas].slice(0, MAXIMO_DE_FOTOS)));
    },
    [aoRecusar, mudar],
  );

  const remover = useCallback(
    (linha: number, id: string) =>
      mudar((mapa) => {
        const lista = mapa.get(linha) ?? [];
        lista.filter((f) => f.id === id).forEach((f) => URL.revokeObjectURL(f.url));
        const resto = lista.filter((f) => f.id !== id);
        if (resto.length > 0) mapa.set(linha, resto);
        else mapa.delete(linha);
      }),
    [mudar],
  );

  const tornarPrincipal = useCallback(
    (linha: number, id: string) =>
      mudar((mapa) => {
        const lista = mapa.get(linha) ?? [];
        mapa.set(linha, [...lista.filter((f) => f.id === id), ...lista.filter((f) => f.id !== id)]);
      }),
    [mudar],
  );

  const descartar = useCallback(
    (linhas: Iterable<number>) =>
      mudar((mapa) => {
        for (const linha of linhas) {
          mapa.get(linha)?.forEach((f) => URL.revokeObjectURL(f.url));
          mapa.delete(linha);
        }
      }),
    [mudar],
  );

  const limpar = useCallback(() => descartar([...atual.current.keys()]), [descartar]);

  return { fotos, adicionar, remover, tornarPrincipal, descartar, limpar };
}
