import { useState } from "react";
import { GaleriaDeFotos, type FotoDoProdutoNaGaleria } from "@/shared/ui/GaleriaDeFotos";
import { obterProduto } from "./api";

async function carregarFotos(produtoId: string): Promise<FotoDoProdutoNaGaleria[]> {
  const { registro } = await obterProduto(produtoId);
  // A principal vem primeiro, depois as extras na ordem em que foram enviadas.
  return registro ? [...registro.imagens].sort((a, b) => Number(b.principal) - Number(a.principal)) : [];
}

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
      {aberta && <GaleriaDeFotos produtoId={produtoId} referencia={referencia} fotoInicial={url} carregarFotos={carregarFotos} aoFechar={() => setAberta(false)} />}
    </>
  );
}
