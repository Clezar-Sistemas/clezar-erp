/** Mapa do OpenStreetMap sem biblioteca: o endereço das imagens (tiles de 256 px, no esquema "slippy map"). */
export const TAMANHO_DO_TILE = 256;

/** Endereço da imagem de um tile. O x volta ao início ao passar da última coluna (o mundo é redondo); o y não. */
export function enderecoDoTile(zoom: number, x: number, y: number): string | null {
  const n = 2 ** zoom;
  if (y < 0 || y >= n) return null;
  return `https://tile.openstreetmap.org/${zoom}/${((x % n) + n) % n}/${y}.png`;
}
