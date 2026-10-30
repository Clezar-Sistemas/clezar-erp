import { enderecoDoTile, pontoNoMapa, TAMANHO_DO_TILE } from "@/lib/mapa";

const ZOOM = 16;
/** Colunas e linhas de tiles ao redor do ponto (15 imagens): cobre a largura de um formulário sem pedir demais ao servidor do mapa. */
const COLUNAS = [-2, -1, 0, 1, 2];
const LINHAS = [-1, 0, 1];

/** Mapa estático do OpenStreetMap com um alfinete na posição. Só mostra; quem localiza é o formulário. */
export function MapaDoEndereco({ latitude, longitude }: { latitude: number; longitude: number }) {
  const ponto = pontoNoMapa(latitude, longitude, ZOOM);
  return (
    <figure className="m-0">
      <div role="img" aria-label="Mapa com a localização do endereço" className="relative h-64 overflow-hidden rounded-padrao border border-borda bg-fundo-suave">
        {/* A faixa de tiles anda para que o ponto fique exatamente no centro da caixa. */}
        <div
          className="absolute left-1/2 top-1/2"
          style={{
            width: COLUNAS.length * TAMANHO_DO_TILE,
            height: LINHAS.length * TAMANHO_DO_TILE,
            transform: `translate(${-(2 + ponto.fracaoX) * TAMANHO_DO_TILE}px, ${-(1 + ponto.fracaoY) * TAMANHO_DO_TILE}px)`,
          }}
        >
          {LINHAS.flatMap((dy) =>
            COLUNAS.map((dx) => {
              const url = enderecoDoTile(ZOOM, ponto.x + dx, ponto.y + dy);
              return url ? (
                <img
                  key={`${dx},${dy}`}
                  src={url}
                  alt=""
                  width={TAMANHO_DO_TILE}
                  height={TAMANHO_DO_TILE}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="absolute select-none"
                  style={{ left: (dx + 2) * TAMANHO_DO_TILE, top: (dy + 1) * TAMANHO_DO_TILE }}
                />
              ) : null;
            }),
          )}
        </div>
        <span aria-hidden="true" className="absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primaria-texto bg-primaria shadow-md" />
      </div>
      <figcaption className="mt-1 flex justify-between text-xs text-suave">
        <span>
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </span>
        <span>© Colaboradores do OpenStreetMap</span>
      </figcaption>
    </figure>
  );
}
