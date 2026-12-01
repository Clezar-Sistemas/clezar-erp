import { createContext, useContext, useSyncExternalStore } from "react";
import { FRENTES, type IdDaFrente } from "@/app/modulos";

/** As três colunas de toda tela de módulo, que o usuário pode ordenar. Relatórios não é uma delas. */
export const COLUNAS = FRENTES.filter((f) => f.id !== "relatorios");
export type IdDaColuna = Exclude<IdDaFrente, "relatorios">;

const PADRAO: readonly IdDaColuna[] = COLUNAS.map((c) => c.id as IdDaColuna);

/** De quem é a preferência: o login da sessão. */
export const UsuarioDasPreferencias = createContext("");

const ouvintes = new Set<() => void>();
// A cópia em memória vale quando não há armazenamento; guardar a mesma lista também evita redesenhos à toa.
const lidas = new Map<string, readonly IdDaColuna[]>();

const chave = (login: string) => `clezar.ordem-das-colunas.${login}`;

function ler(login: string): readonly IdDaColuna[] {
  const jaLida = lidas.get(login);
  if (jaLida) return jaLida;
  let ordem = PADRAO;
  try {
    const guardada = (localStorage.getItem(chave(login)) ?? "").split(",");
    // Só vale uma ordem com todas as colunas, uma vez cada; o resto volta ao padrão.
    if (guardada.length === PADRAO.length && PADRAO.every((id) => guardada.includes(id))) ordem = guardada as IdDaColuna[];
  } catch {
    // sem armazenamento: padrão
  }
  lidas.set(login, ordem);
  return ordem;
}

function gravar(login: string, ordem: readonly IdDaColuna[]) {
  lidas.set(login, ordem);
  try {
    localStorage.setItem(chave(login), ordem.join(","));
  } catch {
    // sem armazenamento: vale só nesta sessão
  }
  ouvintes.forEach((avisar) => avisar());
}

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => void ouvintes.delete(ouvinte);
}

/** A ordem das colunas escolhida pelo usuário da sessão, guardada neste computador. */
export function useOrdemDasColunas() {
  const login = useContext(UsuarioDasPreferencias);
  const ordem = useSyncExternalStore(assinar, () => ler(login));

  return {
    colunas: ordem.map((id) => COLUNAS.find((c) => c.id === id)!),
    /** Troca a coluna de lugar com a vizinha (-1 para a esquerda, 1 para a direita). */
    mover(id: IdDaColuna, passo: -1 | 1) {
      const de = ordem.indexOf(id);
      const para = de + passo;
      if (para < 0 || para >= ordem.length) return;
      const nova = [...ordem];
      [nova[de], nova[para]] = [nova[para]!, nova[de]!];
      gravar(login, nova);
    },
    restaurar: () => gravar(login, PADRAO),
  };
}
