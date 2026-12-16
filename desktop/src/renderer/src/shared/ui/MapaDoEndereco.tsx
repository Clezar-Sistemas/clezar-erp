import { useEffect, useRef, useState } from "react";
import { enderecoDoTile, TAMANHO_DO_TILE } from "@/shared/lib/mapa";

const ZOOM_INICIAL = 16;
const ZOOM_MINIMO = 3;
const ZOOM_MAXIMO = 19;

/** Posição no "mundo" (em pixels) do ponto, no zoom dado. */
function noMundo(latitude: number, longitude: number, zoom: number) {
  const tamanho = TAMANHO_DO_TILE * 2 ** zoom;
  const lat = (Math.max(-85.0511, Math.min(85.0511, latitude)) * Math.PI) / 180;
  return { x: ((longitude + 180) / 360) * tamanho, y: ((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * tamanho };
}

/** Quanto de roda vale um nível de zoom: um dente do mouse passa disso; a pinça precisa de alguns eventos. */
const PASSO_DO_ZOOM = 30;

const limitar = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Mapa do OpenStreetMap (sem biblioteca) com um alfinete na posição: arrastar move; a pinça no touchpad, Ctrl (Cmd no Mac) + rolagem e os
 * botões +/- dão zoom (a rolagem comum passa direto e rola a tela). O rodapé faz parte do mapa: crédito, "Ocultar mapa" (se `aoOcultar`) e link para o OpenStreetMap.
 */
export function MapaDoEndereco({
  latitude,
  longitude,
  aoOcultar,
  aoLocalizarDeNovo,
}: {
  latitude: number;
  longitude: number;
  aoOcultar?: () => void;
  /** Botão "Localizar de novo" no rodapé. `indisponivelPorque` o mantém visível, sem efeito, com o motivo no tooltip. */
  aoLocalizarDeNovo?: { aoClicar: () => void; indisponivelPorque?: string; ocupado?: boolean };
}) {
  const [zoom, setZoom] = useState(ZOOM_INICIAL);
  // Centro da vista, em pixels do mundo no zoom atual. Voltar à posição do alfinete quando ela muda.
  const [centro, setCentro] = useState(() => noMundo(latitude, longitude, ZOOM_INICIAL));
  const [tamanho, setTamanho] = useState({ largura: 800, altura: 288 });
  const quadro = useRef<HTMLDivElement>(null);
  const arrasto = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setZoom(ZOOM_INICIAL);
    setCentro(noMundo(latitude, longitude, ZOOM_INICIAL));
  }, [latitude, longitude]);

  useEffect(() => {
    const el = quadro.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(([e]) => e && setTamanho({ largura: e.contentRect.width, altura: e.contentRect.height }));
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  function mudarZoom(novo: number) {
    const z = limitar(novo, ZOOM_MINIMO, ZOOM_MAXIMO);
    if (z === zoom) return;
    const fator = 2 ** (z - zoom);
    setCentro((c) => ({ x: c.x * fator, y: c.y * fator }));
    setZoom(z);
  }

  // A pinça do touchpad chega como roda com Ctrl, também no Mac, onde a tecla do atalho é o Cmd. Só com uma delas a roda é do mapa: a rolagem comum segue para a tela. Segurar o evento impede o zoom
  // da janela inteira, e o `onWheel` do React é passivo e não deixa. A pinça manda passos miúdos: somam-se até valer um nível.
  const acumulado = useRef(0);
  const aoRodar = useRef<(e: WheelEvent) => void>(() => {});
  aoRodar.current = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    acumulado.current += e.deltaY;
    if (Math.abs(acumulado.current) < PASSO_DO_ZOOM) return;
    mudarZoom(zoom + (acumulado.current < 0 ? 1 : -1));
    acumulado.current = 0;
  };
  useEffect(() => {
    const el = quadro.current;
    if (!el) return;
    const ouvir = (e: WheelEvent) => aoRodar.current(e);
    el.addEventListener("wheel", ouvir, { passive: false });
    return () => el.removeEventListener("wheel", ouvir);
  }, []);

  const mundo = TAMANHO_DO_TILE * 2 ** zoom;
  const esquerda = centro.x - tamanho.largura / 2;
  const topo = centro.y - tamanho.altura / 2;
  const colunas = { de: Math.floor(esquerda / TAMANHO_DO_TILE), ate: Math.floor((esquerda + tamanho.largura) / TAMANHO_DO_TILE) };
  const linhas = { de: Math.floor(topo / TAMANHO_DO_TILE), ate: Math.floor((topo + tamanho.altura) / TAMANHO_DO_TILE) };
  const tiles: { x: number; y: number; url: string }[] = [];
  for (let y = linhas.de; y <= linhas.ate; y++) {
    for (let x = colunas.de; x <= colunas.ate; x++) {
      const url = enderecoDoTile(zoom, x, y);
      if (url) tiles.push({ x, y, url });
    }
  }
  const alfinete = noMundo(latitude, longitude, zoom);

  return (
    <figure className="m-0 overflow-hidden rounded-xl border border-borda bg-cartao">
      <div
        ref={quadro}
        role="img"
        aria-label="Mapa com a localização do endereço"
        className="relative h-72 cursor-grab touch-none overflow-hidden bg-fundo-suave active:cursor-grabbing"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          arrasto.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!arrasto.current) return;
          const dx = e.clientX - arrasto.current.x;
          const dy = e.clientY - arrasto.current.y;
          arrasto.current = { x: e.clientX, y: e.clientY };
          setCentro((c) => ({ x: c.x - dx, y: limitar(c.y - dy, 0, mundo) }));
        }}
        onPointerUp={() => (arrasto.current = null)}
        onPointerCancel={() => (arrasto.current = null)}
      >
        {tiles.map((t) => (
          <img
            key={`${zoom}/${t.x}/${t.y}`}
            src={t.url}
            alt=""
            width={TAMANHO_DO_TILE}
            height={TAMANHO_DO_TILE}
            draggable={false}
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute max-w-none select-none"
            style={{ left: t.x * TAMANHO_DO_TILE - esquerda, top: t.y * TAMANHO_DO_TILE - topo }}
          />
        ))}
        <svg
          aria-hidden="true"
          viewBox="0 0 24 32"
          className="pointer-events-none absolute h-9 w-7 -translate-x-1/2 -translate-y-full drop-shadow-md"
          style={{ left: alfinete.x - esquerda, top: alfinete.y - topo }}
        >
          <path d="M12 0C5.4 0 0 5.2 0 11.7 0 20 12 32 12 32s12-12 12-20.3C24 5.2 18.6 0 12 0z" fill="var(--marca)" />
          <circle cx="12" cy="11.5" r="4.5" fill="white" />
        </svg>
        <div className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-padrao border border-borda bg-cartao shadow-md">
          <button type="button" aria-label="Aproximar" disabled={zoom >= ZOOM_MAXIMO} onClick={() => mudarZoom(zoom + 1)} className="size-8 cursor-pointer text-lg font-semibold hover:bg-realce disabled:cursor-default disabled:opacity-40">
            +
          </button>
          <button type="button" aria-label="Afastar" disabled={zoom <= ZOOM_MINIMO} onClick={() => mudarZoom(zoom - 1)} className="size-8 cursor-pointer border-t border-borda text-lg font-semibold hover:bg-realce disabled:cursor-default disabled:opacity-40">
            −
          </button>
        </div>
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-borda px-3 py-2 text-xs text-suave">
        <span>
          <span>
            {latitude.toFixed(5)}, {longitude.toFixed(5)}
          </span>{" "}
          · Mapa © colaboradores do OpenStreetMap
        </span>
        <span className="flex flex-wrap items-center gap-4">
          {aoLocalizarDeNovo && (
            <button
              type="button"
              title={aoLocalizarDeNovo.indisponivelPorque}
              aria-disabled={aoLocalizarDeNovo.ocupado || aoLocalizarDeNovo.indisponivelPorque ? true : undefined}
              className="cursor-pointer hover:text-texto aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:text-suave"
              onClick={() => !aoLocalizarDeNovo.ocupado && !aoLocalizarDeNovo.indisponivelPorque && aoLocalizarDeNovo.aoClicar()}
            >
              {aoLocalizarDeNovo.ocupado ? "Localizando..." : "Localizar de novo"}
            </button>
          )}
          {aoOcultar && (
            <button type="button" className="cursor-pointer hover:text-texto" onClick={aoOcultar}>
              Ocultar mapa
            </button>
          )}
          <a
            href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`}
            target="_blank"
            rel="noreferrer"
            className="cursor-pointer text-marca hover:underline"
          >
            Abrir no OpenStreetMap ↗
          </a>
        </span>
      </figcaption>
    </figure>
  );
}
