import { FRENTES, type ItemDeModulo, type Modulo } from "./modulos";

export interface EntradaDeBusca {
  rota: string;
  titulo: string;
  /** Onde fica: "Vendas · Operações" para uma tela, "Vendas · Abrir módulo" para a tela de um módulo. */
  trilha: string;
  /** Módulo a que pertence (dá a cor e o ícone do resultado). */
  moduloId: string;
  icone?: ItemDeModulo["icone"];
  disponivel: boolean;
  /** É a tela do próprio módulo (abre trocando de módulo) e não uma tela dentro dele (abre em outra aba). */
  ehModulo: boolean;
}

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Tudo o que a busca global encontra: cada módulo e cada tela de cada frente (cadastros, operações, registros, relatórios). */
export function entradasDeBusca(modulos: Modulo[]): EntradaDeBusca[] {
  const entradas: EntradaDeBusca[] = [];
  for (const modulo of modulos) {
    entradas.push({ rota: modulo.id, titulo: modulo.rotulo, trilha: `${modulo.rotulo} · Abrir módulo`, moduloId: modulo.id, disponivel: modulo.disponivel, ehModulo: true });
    for (const frente of FRENTES) {
      for (const item of modulo.frentes?.[frente.id] ?? []) {
        entradas.push({ rota: item.id, titulo: item.rotulo, trilha: `${modulo.rotulo} · ${frente.rotulo}`, moduloId: modulo.id, icone: item.icone, disponivel: item.disponivel, ehModulo: false });
      }
    }
  }
  return entradas;
}

/**
 * Filtra por todas as palavras digitadas (sem acento, sem diferenciar maiúsculas) no título ou na trilha.
 * Quem começa com o que foi digitado vem primeiro; as telas disponíveis vêm antes das "em breve".
 */
export function pesquisar(entradas: EntradaDeBusca[], consulta: string, limite = 12): EntradaDeBusca[] {
  const palavras = semAcento(consulta).split(/\s+/).filter(Boolean);
  const pontuada = entradas
    .map((entrada, ordem) => {
      const titulo = semAcento(entrada.titulo);
      const tudo = `${titulo} ${semAcento(entrada.trilha)}`;
      if (!palavras.every((p) => tudo.includes(p))) return null;
      const comecaPeloTitulo = palavras.length > 0 && titulo.startsWith(palavras[0]!) ? 0 : palavras.every((p) => titulo.includes(p)) ? 1 : 2;
      return { entrada, ordem, peso: (entrada.disponivel ? 0 : 10) + comecaPeloTitulo };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  return pontuada.sort((a, b) => a.peso - b.peso || a.ordem - b.ordem).slice(0, limite).map((x) => x.entrada);
}
