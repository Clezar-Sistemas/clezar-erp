import { useRef, useState } from "react";
import { paraBase64, reduzirFoto } from "@/shared/lib/imagem";
import { Button } from "@/shared/ui/button";
import { IconeEnviar, IconeFechar, IconeImagemMais } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";

/** Escrever e mandar. Enter envia; Shift+Enter quebra a linha. `aoEnviar` devolve se deu certo: se não, o rascunho fica. */
export function Compositor({ aoEnviar }: { aoEnviar: (texto: string, fotoBase64: string | null) => Promise<boolean> }) {
  const notificar = useNotificar();
  const [texto, setTexto] = useState("");
  const [foto, setFoto] = useState<{ base64: string; nome: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const vazio = texto.trim() === "" && !foto;

  async function escolher(escolhido: File | undefined) {
    if (!escolhido) return;
    try {
      setFoto({ base64: await paraBase64(await reduzirFoto(escolhido)), nome: escolhido.name });
    } catch {
      notificar({ tipo: "erro", texto: "Não foi possível abrir essa foto." });
    }
  }

  async function enviar() {
    if (vazio || enviando) return;
    setEnviando(true);
    try {
      if (await aoEnviar(texto.trim(), foto?.base64 ?? null)) {
        setTexto("");
        setFoto(null);
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-2 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void enviar();
      }}
    >
      {foto && (
        <div className="flex items-center gap-2 self-start rounded-lg border border-borda p-1.5">
          <img src={`data:image/jpeg;base64,${foto.base64}`} alt={`Foto a enviar: ${foto.nome}`} className="size-14 rounded object-cover" />
          <Button variante="fantasma" tamanho="pequeno" aria-label="Tirar a foto" title="Tirar a foto" onClick={() => setFoto(null)}>
            <IconeFechar />
          </Button>
        </div>
      )}
      <div className="flex items-end gap-1 rounded-[1.75rem] border border-borda bg-campo p-1.5 focus-within:border-borda-forte">
        <input
          ref={arquivo}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label="Arquivo da foto"
          onChange={(e) => {
            void escolher(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button variante="fantasma" className="size-10 shrink-0 rounded-full px-0" aria-label="Anexar foto" title="Anexar foto" onClick={() => arquivo.current?.click()}>
          <IconeImagemMais />
        </Button>
        <textarea
          aria-label="Mensagem"
          placeholder="Escreva uma mensagem"
          rows={Math.min(5, texto.split("\n").length)}
          maxLength={4000}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            void enviar();
          }}
          className="min-w-0 flex-1 resize-none self-center bg-transparent px-2 py-2 text-sm focus-visible:outline-none"
        />
        <Button type="submit" className="size-10 shrink-0 rounded-full px-0" disabled={vazio || enviando} aria-label="Enviar" title="Enviar">
          <IconeEnviar />
        </Button>
      </div>
    </form>
  );
}
