import { useRef, useState } from "react";
import { paraBase64, reduzirFoto, reduzirLogo } from "@/shared/lib/imagem";
import { useNotificar } from "@/shared/ui/Toasts";
import { enviarImagemDoModelo } from "../api";
import type { Editor } from "./useEditor";

/** Imagem maior que isto é reduzida antes de enviar. */
const LADO_DA_IMAGEM = 1600;

/** As imagens do modelo: escolher o arquivo, enviar e colocar na folha (ou trocar a de um elemento). */
export function useImagens(iniciais: Record<string, string>, editor: Pick<Editor, "adicionar" | "mudar">) {
  const notificar = useNotificar();
  const [imagens, setImagens] = useState(iniciais);
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  /** O elemento cuja imagem está sendo trocada; nulo, o arquivo escolhido vira um elemento novo. */
  const trocando = useRef<string | null>(null);

  async function enviar(escolhido: File | undefined) {
    if (!escolhido) return;
    setEnviando(true);
    try {
      // JPEG continua JPEG (foto pesa menos); o resto vai em PNG, que mantém a transparência.
      const reduzida = escolhido.type === "image/jpeg" ? await reduzirFoto(escolhido) : await reduzirLogo(escolhido, LADO_DA_IMAGEM);
      const imagem = await enviarImagemDoModelo(await paraBase64(reduzida));
      if (!imagem) {
        notificar({ tipo: "erro", texto: "O servidor recusou a imagem: use JPEG, PNG ou WebP de até 3 MB." });
        return;
      }
      setImagens((i) => ({ ...i, [imagem.chave]: imagem.url }));
      if (trocando.current) editor.mudar([trocando.current], { imagemChave: imagem.chave });
      else editor.adicionar("arquivo", { extra: { imagemChave: imagem.chave } });
    } catch {
      notificar({ tipo: "erro", texto: "Não foi possível abrir essa imagem." });
    } finally {
      setEnviando(false);
    }
  }

  return {
    imagens,
    enviando,
    arquivo,
    pedir(idDoElemento: string | null) {
      trocando.current = idDoElemento;
      arquivo.current?.click();
    },
    soltar(escolhido: File | undefined) {
      trocando.current = null;
      void enviar(escolhido);
    },
    enviar,
  };
}
