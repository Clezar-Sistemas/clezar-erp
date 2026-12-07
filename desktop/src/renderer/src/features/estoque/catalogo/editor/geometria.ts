/** As contas do editor, sem tela: arrastar, redimensionar (mesmo girado), alinhar por guias e desfazer. Tudo em mm. */

export interface Caixa {
  x: number;
  y: number;
  largura: number;
  altura: number;
  rotacao?: number;
}

/** A alça puxada: para que lado ela leva cada eixo (-1 início, 0 não mexe, 1 fim). */
export interface Alca {
  h: -1 | 0 | 1;
  v: -1 | 0 | 1;
}

export const MINIMO = 2;

export const arredondar = (v: number) => Math.round(v * 10) / 10;

/**
 * Redimensiona puxando uma alça por (dx, dy), mantendo parado o lado oposto, também com a caixa girada: o movimento é levado
 * para os eixos da caixa e o centro novo volta para os eixos da folha.
 */
export function redimensionar(caixa: Caixa, alca: Alca, dx: number, dy: number): Caixa {
  const angulo = ((caixa.rotacao ?? 0) * Math.PI) / 180;
  const cos = Math.cos(angulo);
  const sen = Math.sin(angulo);
  const localX = dx * cos + dy * sen;
  const localY = -dx * sen + dy * cos;

  const largura = Math.max(MINIMO, caixa.largura + alca.h * localX);
  const altura = Math.max(MINIMO, caixa.altura + alca.v * localY);
  const desvioX = (alca.h * (largura - caixa.largura)) / 2;
  const desvioY = (alca.v * (altura - caixa.altura)) / 2;
  const centroX = caixa.x + caixa.largura / 2 + desvioX * cos - desvioY * sen;
  const centroY = caixa.y + caixa.altura / 2 + desvioX * sen + desvioY * cos;

  return { ...caixa, x: arredondar(centroX - largura / 2), y: arredondar(centroY - altura / 2), largura: arredondar(largura), altura: arredondar(altura) };
}

/** O ângulo (em graus, 0 para cima) do ponteiro em relação ao centro da caixa; perto de um múltiplo de 45, gruda nele. */
export function anguloDoPonteiro(centro: { x: number; y: number }, ponto: { x: number; y: number }): number {
  const graus = (Math.atan2(ponto.y - centro.y, ponto.x - centro.x) * 180) / Math.PI + 90;
  const normal = ((Math.round(graus) % 360) + 360) % 360;
  const multiplo = Math.round(normal / 45) * 45;
  return Math.abs(normal - multiplo) <= 4 ? multiplo % 360 : normal;
}

export interface Guias {
  verticais: number[];
  horizontais: number[];
}

/** Onde se pode alinhar: as bordas e o meio da área de desenho e dos outros elementos. */
export function linhasDeApoio(area: { largura: number; altura: number }, outros: Caixa[]): Guias {
  const caixas = [{ x: 0, y: 0, ...area }, ...outros];
  return {
    verticais: caixas.flatMap((c) => [c.x, c.x + c.largura / 2, c.x + c.largura]),
    horizontais: caixas.flatMap((c) => [c.y, c.y + c.altura / 2, c.y + c.altura]),
  };
}

function atracao(pontos: number[], linhas: number[], limite: number): { ajuste: number; linha?: number } {
  let melhor: { ajuste: number; linha?: number } = { ajuste: 0 };
  let distancia = limite;
  for (const ponto of pontos) {
    for (const linha of linhas) {
      const d = Math.abs(linha - ponto);
      if (d < distancia) {
        distancia = d;
        melhor = { ajuste: linha - ponto, linha };
      }
    }
  }
  return melhor;
}

/** Ajusta o deslocamento para a caixa grudar nas linhas próximas, e diz quais linhas mostrar. */
export function grudar(caixa: Caixa, dx: number, dy: number, guias: Guias, limite: number): { dx: number; dy: number; mostrar: Guias } {
  const x = caixa.x + dx;
  const y = caixa.y + dy;
  const h = atracao([x, x + caixa.largura / 2, x + caixa.largura], guias.verticais, limite);
  const v = atracao([y, y + caixa.altura / 2, y + caixa.altura], guias.horizontais, limite);
  return {
    dx: dx + h.ajuste,
    dy: dy + v.ajuste,
    mostrar: { verticais: h.linha === undefined ? [] : [h.linha], horizontais: v.linha === undefined ? [] : [v.linha] },
  };
}

export interface Historico<T> {
  antes: T[];
  atual: T;
  depois: T[];
  /** A última mudança agrupável: digitar no mesmo campo vira um passo só para desfazer. */
  grupo?: string;
}

const LIMITE = 100;

export const novoHistorico = <T>(atual: T): Historico<T> => ({ antes: [], atual, depois: [] });

export function registrar<T>(h: Historico<T>, atual: T, grupo?: string): Historico<T> {
  if (atual === h.atual) return h;
  const juntar = grupo !== undefined && grupo === h.grupo;
  return { antes: juntar ? h.antes : [...h.antes, h.atual].slice(-LIMITE), atual, depois: [], grupo };
}

export function desfazer<T>(h: Historico<T>): Historico<T> {
  const anterior = h.antes.at(-1);
  return anterior === undefined ? h : { antes: h.antes.slice(0, -1), atual: anterior, depois: [h.atual, ...h.depois] };
}

export function refazer<T>(h: Historico<T>): Historico<T> {
  const [proximo, ...resto] = h.depois;
  return proximo === undefined ? h : { antes: [...h.antes, h.atual], atual: proximo, depois: resto };
}
