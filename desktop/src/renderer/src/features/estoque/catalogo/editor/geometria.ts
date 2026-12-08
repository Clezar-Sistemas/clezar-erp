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
export function linhasDeApoio(area: { largura: number; altura: number }, outros: Caixa[], margem = 0): Guias {
  const comMargem = margem > 0 && area.largura > margem * 2 && area.altura > margem * 2;
  const caixas = [{ x: 0, y: 0, ...area }, ...(comMargem ? [{ x: margem, y: margem, largura: area.largura - margem * 2, altura: area.altura - margem * 2 }] : []), ...outros];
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

/** A caixa reta que envolve outras, contando o giro de cada uma. */
export function envelope(caixas: Caixa[]): Caixa {
  const cantos = caixas.flatMap((c) => {
    const angulo = ((c.rotacao ?? 0) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(angulo));
    const sen = Math.abs(Math.sin(angulo));
    const largura = c.largura * cos + c.altura * sen;
    const altura = c.largura * sen + c.altura * cos;
    const x = c.x + c.largura / 2 - largura / 2;
    const y = c.y + c.altura / 2 - altura / 2;
    return [[x, y], [x + largura, y + altura]] as const;
  });
  const x = Math.min(...cantos.map((p) => p[0]));
  const y = Math.min(...cantos.map((p) => p[1]));
  return { x: arredondar(x), y: arredondar(y), largura: arredondar(Math.max(...cantos.map((p) => p[0])) - x), altura: arredondar(Math.max(...cantos.map((p) => p[1])) - y) };
}

/** Redimensionar vários: cada um acompanha, em proporção, o que a caixa de fora mudou. */
export function escalar(caixa: Caixa, de: Caixa, para: Caixa): Caixa {
  const fx = de.largura ? para.largura / de.largura : 1;
  const fy = de.altura ? para.altura / de.altura : 1;
  return {
    ...caixa,
    x: arredondar(para.x + (caixa.x - de.x) * fx),
    y: arredondar(para.y + (caixa.y - de.y) * fy),
    largura: arredondar(Math.max(MINIMO, caixa.largura * fx)),
    altura: arredondar(Math.max(MINIMO, caixa.altura * fy)),
  };
}

/** Girar vários em torno de um centro comum. */
export function girarEmTorno(caixa: Caixa, centro: { x: number; y: number }, graus: number): Caixa {
  const angulo = (graus * Math.PI) / 180;
  const dx = caixa.x + caixa.largura / 2 - centro.x;
  const dy = caixa.y + caixa.altura / 2 - centro.y;
  return {
    ...caixa,
    x: arredondar(centro.x + dx * Math.cos(angulo) - dy * Math.sin(angulo) - caixa.largura / 2),
    y: arredondar(centro.y + dx * Math.sin(angulo) + dy * Math.cos(angulo) - caixa.altura / 2),
    rotacao: (((caixa.rotacao ?? 0) + graus) % 360 + 360) % 360,
  };
}

export const cruzam = (a: Caixa, b: Caixa) => a.x < b.x + b.largura && b.x < a.x + a.largura && a.y < b.y + b.altura && b.y < a.y + a.altura;

/** Num canto, mantém a proporção da caixa original, seguindo o lado que mais mudou. */
export function comProporcao(original: Caixa, alca: Alca, nova: Caixa): Caixa {
  if (!alca.h || !alca.v) return nova;
  const fator = Math.abs(nova.largura / original.largura - 1) > Math.abs(nova.altura / original.altura - 1) ? nova.largura / original.largura : nova.altura / original.altura;
  const largura = Math.max(MINIMO, original.largura * fator);
  const altura = Math.max(MINIMO, original.altura * fator);
  const dx = (alca.h * (largura - original.largura) * 1) / 2;
  const dy = (alca.v * (altura - original.altura) * 1) / 2;
  const angulo = ((original.rotacao ?? 0) * Math.PI) / 180;
  const centroX = original.x + original.largura / 2 + dx * Math.cos(angulo) - dy * Math.sin(angulo);
  const centroY = original.y + original.altura / 2 + dx * Math.sin(angulo) + dy * Math.cos(angulo);
  return { ...nova, x: arredondar(centroX - largura / 2), y: arredondar(centroY - altura / 2), largura: arredondar(largura), altura: arredondar(altura) };
}

/** Ao redimensionar (sem giro), a borda puxada gruda nas linhas próximas. */
export function grudarBordas(caixa: Caixa, alca: Alca, guias: Guias, limite: number): { dx: number; dy: number; mostrar: Guias } {
  const h = alca.h ? atracao([alca.h < 0 ? caixa.x : caixa.x + caixa.largura], guias.verticais, limite) : { ajuste: 0 };
  const v = alca.v ? atracao([alca.v < 0 ? caixa.y : caixa.y + caixa.altura], guias.horizontais, limite) : { ajuste: 0 };
  return { dx: h.ajuste, dy: v.ajuste, mostrar: { verticais: "linha" in h && h.linha !== undefined ? [h.linha] : [], horizontais: "linha" in v && v.linha !== undefined ? [v.linha] : [] } };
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
