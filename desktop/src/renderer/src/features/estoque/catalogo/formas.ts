/** A geometria dos desenhos vetoriais do catálogo, em mm. */

export type Ponto = [number, number];

const n = (v: number) => Math.round(v * 100) / 100;

export const pontosEmMm = (pontos: Ponto[], largura: number, altura: number): Ponto[] => pontos.map(([x, y]) => [x * largura, y * altura]);

/** Vértices de um polígono regular (ou estrela) esticado para ocupar a caixa. */
export function pontosDoPoligono(forma: "poligono" | "estrela", lados: number, largura: number, altura: number): Ponto[] {
  const quantos = Math.max(3, Math.min(12, Math.round(lados)));
  const total = forma === "estrela" ? quantos * 2 : quantos;
  const brutos = Array.from({ length: total }, (_, i): Ponto => {
    const angulo = (i / total) * 2 * Math.PI - Math.PI / 2;
    const raio = forma === "estrela" && i % 2 === 1 ? 0.45 : 1;
    return [Math.cos(angulo) * raio, Math.sin(angulo) * raio];
  });
  const xs = brutos.map((p) => p[0]);
  const ys = brutos.map((p) => p[1]);
  const [minX, minY, vaoX, vaoY] = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  return brutos.map(([x, y]) => [n(((x - minX) / vaoX) * largura), n(((y - minY) / vaoY) * altura)]);
}

/** O `d` do SVG: segmentos retos ou, com `curvo`, uma curva que passa por todos os pontos (Catmull-Rom). */
export function caminhoSvg(pontos: Ponto[], fechado = false, curvo = false): string {
  if (pontos.length === 0) return "";
  const ir = ([x, y]: Ponto) => `${n(x)} ${n(y)}`;
  const inicio = `M${ir(pontos[0]!)}`;
  if (!curvo || pontos.length < 3) return `${inicio}${pontos.slice(1).map((p) => `L${ir(p)}`).join("")}${fechado ? "Z" : ""}`;

  const total = pontos.length;
  const em = (i: number) => pontos[fechado ? (i + total) % total : Math.max(0, Math.min(total - 1, i))]!;
  const trechos = Array.from({ length: fechado ? total : total - 1 }, (_, i) => {
    const [a, b, c, d] = [em(i - 1), em(i), em(i + 1), em(i + 2)];
    const c1: Ponto = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6];
    const c2: Ponto = [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6];
    return `C${ir(c1)} ${ir(c2)} ${ir(c)}`;
  });
  return `${inicio}${trechos.join("")}${fechado ? "Z" : ""}`;
}

/** Tira os pontos que não mudam o traço (Douglas-Peucker): o desenho à mão fica leve de guardar. */
export function simplificar(pontos: Ponto[], tolerancia: number): Ponto[] {
  if (pontos.length < 3) return pontos;
  const [a, b] = [pontos[0]!, pontos.at(-1)!];
  const comprimento = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let maior = 0;
  let indice = 0;
  for (let i = 1; i < pontos.length - 1; i++) {
    const p = pontos[i]!;
    const distancia = comprimento === 0 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / comprimento;
    if (distancia > maior) {
      maior = distancia;
      indice = i;
    }
  }
  if (maior <= tolerancia) return [a, b];
  return [...simplificar(pontos.slice(0, indice + 1), tolerancia).slice(0, -1), ...simplificar(pontos.slice(indice), tolerancia)];
}

/** A caixa que envolve os pontos desenhados e os pontos dentro dela, de 0 a 1. */
export function caixaDosPontos(pontos: Ponto[]) {
  const xs = pontos.map((p) => p[0]);
  const ys = pontos.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const largura = Math.max(1, Math.max(...xs) - x);
  const altura = Math.max(1, Math.max(...ys) - y);
  return { x: n(x), y: n(y), largura: n(largura), altura: n(altura), pontos: pontos.map(([px, py]): Ponto => [Math.round(((px - x) / largura) * 10000) / 10000, Math.round(((py - y) / altura) * 10000) / 10000]) };
}
