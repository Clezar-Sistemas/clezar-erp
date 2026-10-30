/**
 * Mapa do OpenStreetMap sem biblioteca: converte uma posição em quadrados de imagem (tiles de 256 px, no esquema
 * "slippy map") e diz onde o ponto cai dentro deles. A tela monta uma faixa de tiles ao redor do ponto.
 */
export const TAMANHO_DO_TILE = 256;

export interface PontoNoMapa {
  zoom: number;
  /** Tile que contém o ponto. */
  x: number;
  y: number;
  /** Posição do ponto dentro desse tile, de 0 a 1. */
  fracaoX: number;
  fracaoY: number;
}

export function pontoNoMapa(latitude: number, longitude: number, zoom: number): PontoNoMapa {
  const n = 2 ** zoom;
  const lat = (Math.max(-85.0511, Math.min(85.0511, latitude)) * Math.PI) / 180;
  const xTotal = ((longitude + 180) / 360) * n;
  const yTotal = ((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * n;
  const x = Math.floor(xTotal);
  const y = Math.floor(yTotal);
  return { zoom, x, y, fracaoX: xTotal - x, fracaoY: yTotal - y };
}

/** Endereço da imagem de um tile. O x volta ao início ao passar da última coluna (o mundo é redondo); o y não. */
export function enderecoDoTile(zoom: number, x: number, y: number): string | null {
  const n = 2 ** zoom;
  if (y < 0 || y >= n) return null;
  return `https://tile.openstreetmap.org/${zoom}/${((x % n) + n) % n}/${y}.png`;
}
