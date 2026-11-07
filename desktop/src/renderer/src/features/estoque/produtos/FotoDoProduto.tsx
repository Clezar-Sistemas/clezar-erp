import { useEffect, useState, type KeyboardEvent } from "react";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { cn } from "@/shared/lib/utils";
import { obterProduto, type ImagemDoProduto } from "./api";

/** A foto principal numa grade (ou um quadro tracejado, para as colunas ficarem alinhadas). Sem foto não há o que abrir. */
function Miniatura({ url }: { url: string | null }) {
  return url ? (
    <img src={url} alt="" loading="lazy" className="size-9 shrink-0 rounded-padrao border border-borda object-cover" />
  ) : (
    <span aria-hidden="true" className="inline-block size-9 shrink-0 rounded-padrao border border-dashed border-borda" />
  );
}

/**
 * A foto principal do produto numa grade; clicar nela abre todas as fotos dele (a principal e as extras).
 * Serve a toda lista que mostra produtos: a miniatura vem da própria lista e as demais fotos são buscadas ao abrir.
 */
export function FotoDoProduto({ produtoId, url, referencia }: { produtoId: string; url: string | null; referencia: string }) {
  const [aberta, setAberta] = useState(false);
  if (!url) return <Miniatura url={null} />;
  return (
    <>
      <button
        type="button"
        aria-label={`Ver as fotos de ${referencia}`}
        title="Ver as fotos"
        className="shrink-0 cursor-zoom-in rounded-padrao transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-foco"
        onClick={(e) => {
          e.stopPropagation();
          setAberta(true);
        }}
      >
        <Miniatura url={url} />
      </button>
      {aberta && <GaleriaDeFotos produtoId={produtoId} referencia={referencia} fotoInicial={url} aoFechar={() => setAberta(false)} />}
    </>
  );
}

/**
 * Todas as fotos de um produto: a escolhida grande e as outras em miniaturas embaixo. Setas do teclado (ou clicar numa miniatura) trocam
 * de foto; Esc ou clicar fora fecha. Enquanto as fotos não chegam, mostra a que já se conhece.
 */
function GaleriaDeFotos({ produtoId, referencia, fotoInicial, aoFechar }: { produtoId: string; referencia: string; fotoInicial: string; aoFechar: () => void }) {
  const notificar = useNotificar();
  const [fotos, setFotos] = useState<Pick<ImagemDoProduto, "id" | "url">[]>([{ id: "principal", url: fotoInicial }]);
  const [atual, setAtual] = useState(0);

  useEffect(() => {
    let vivo = true;
    obterProduto(produtoId)
      .then(({ registro }) => {
        if (!vivo || !registro || registro.imagens.length === 0) return;
        // A principal vem primeiro, depois as extras na ordem em que foram enviadas.
        setFotos([...registro.imagens].sort((a, b) => Number(b.principal) - Number(a.principal)));
      })
      .catch(() => vivo && notificar({ tipo: "erro", texto: "Não foi possível carregar as outras fotos." }));
    return () => {
      vivo = false;
    };
  }, [produtoId, notificar]);

  const foto = fotos[Math.min(atual, fotos.length - 1)]!;
  const ir = (passo: number) => setAtual((i) => (i + passo + fotos.length) % fotos.length);

  function aoTeclar(e: KeyboardEvent) {
    if (e.key === "ArrowRight") ir(1);
    else if (e.key === "ArrowLeft") ir(-1);
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={`Fotos de ${referencia}`} largura="max-w-2xl">
      {/* O foco fica na área da foto, para as setas do teclado trocarem de foto assim que abre. */}
      <div role="group" aria-label="Fotos" tabIndex={0} data-foco-inicial onKeyDown={aoTeclar} className="flex flex-col items-center gap-3 outline-none">
        <div className="relative flex w-full items-center justify-center rounded-padrao bg-fundo-suave">
          <img src={foto.url} alt={`Foto ${Math.min(atual, fotos.length - 1) + 1} de ${fotos.length} de ${referencia}`} className="max-h-[60vh] w-auto max-w-full rounded-padrao object-contain" />
          {fotos.length > 1 && (
            <>
              <BotaoDeSeta lado="esquerda" aoClicar={() => ir(-1)} />
              <BotaoDeSeta lado="direita" aoClicar={() => ir(1)} />
            </>
          )}
        </div>
        {fotos.length > 1 && (
          <ul aria-label="Miniaturas das fotos" className="flex flex-wrap justify-center gap-1.5">
            {fotos.map((f, i) => (
              <li key={f.id}>
                <button
                  type="button"
                  aria-label={`Ver a foto ${i + 1}`}
                  aria-current={i === atual}
                  onClick={() => setAtual(i)}
                  className={cn("cursor-pointer overflow-hidden rounded-padrao border-2 transition-opacity", i === atual ? "border-foco" : "border-transparent opacity-60 hover:opacity-100")}
                >
                  <img src={f.url} alt="" className="size-14 object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-suave">{fotos.length === 1 ? "1 foto" : `${Math.min(atual, fotos.length - 1) + 1} de ${fotos.length} fotos`}</p>
      </div>
    </Dialogo>
  );
}

function BotaoDeSeta({ lado, aoClicar }: { lado: "esquerda" | "direita"; aoClicar: () => void }) {
  return (
    <button
      type="button"
      aria-label={lado === "esquerda" ? "Foto anterior" : "Próxima foto"}
      onClick={aoClicar}
      className={cn("absolute top-1/2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-cartao/90 text-lg shadow-sm hover:bg-cartao", lado === "esquerda" ? "left-2" : "right-2")}
    >
      <span aria-hidden="true">{lado === "esquerda" ? "‹" : "›"}</span>
    </button>
  );
}
