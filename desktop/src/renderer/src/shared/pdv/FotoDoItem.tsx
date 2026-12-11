import { useState } from "react";
import { GaleriaDeFotos } from "@/shared/ui/GaleriaDeFotos";
import { carregarFotosDoProduto } from "./fotos";
import { MiniaturaDoProduto } from "./MiniaturaDoProduto";

interface Props {
  imagemUrl: string | null;
  /** Com a foto e o produto, clicar na foto abre todas as fotos dele. */
  produtoId?: string;
  referencia: string;
}

/** A foto no cartão de um item (do carrinho ou de uma consulta). */
export function FotoDoItem({ imagemUrl, produtoId, referencia }: Props) {
  const [vendoFotos, setVendoFotos] = useState(false);
  if (!imagemUrl || !produtoId) return <MiniaturaDoProduto url={imagemUrl} className="size-20 self-center rounded-2xl" />;
  return (
    <>
      <button type="button" aria-label={`Ver as fotos de ${referencia}`} title="Ver as fotos" className="shrink-0 cursor-zoom-in self-center rounded-2xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-foco" onClick={() => setVendoFotos(true)}>
        <MiniaturaDoProduto url={imagemUrl} className="size-20 rounded-2xl" />
      </button>
      {vendoFotos && <GaleriaDeFotos produtoId={produtoId} referencia={referencia} fotoInicial={imagemUrl} carregarFotos={carregarFotosDoProduto} aoFechar={() => setVendoFotos(false)} />}
    </>
  );
}
