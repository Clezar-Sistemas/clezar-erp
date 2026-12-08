import { useRef } from "react";
import { Button } from "@/shared/ui/button";
import { useNotificar } from "@/shared/ui/Toasts";
import { familiaDaFonte, lerFonte, MAXIMO_DE_FONTES } from "../../fontes";
import { FORMATOS_DE_FOLHA, papelDe, type Documento, type Elemento } from "../../modelo";
import { mudarFormato } from "../documento";
import { CAMPO, Linha, Secao } from "./campos";

/** O que vale para o modelo inteiro: o tamanho das páginas e as fontes da empresa. */

type Atualizar = (mudar: (documento: Documento) => Documento) => void;

export function FormatoDaFolha({ documento, atualizar }: { documento: Documento; atualizar: Atualizar }) {
  const atual = papelDe(documento);
  const chave = ({ largura, altura }: { largura: number; altura: number }) => `${largura}x${altura}`;
  const conhecido = FORMATOS_DE_FOLHA.some((f) => chave(f) === chave(atual));

  return (
    <Secao titulo="Formato do catálogo">
      <Linha rotulo="Folha">
        {(id) => (
          <select
            id={id}
            className={CAMPO}
            value={chave(atual)}
            onChange={(e) => {
              const novo = FORMATOS_DE_FOLHA.find((f) => chave(f) === e.target.value);
              if (novo) atualizar((d) => mudarFormato(d, novo));
            }}
          >
            {!conhecido && <option value={chave(atual)}>{`${atual.largura} × ${atual.altura} mm`}</option>}
            {FORMATOS_DE_FOLHA.map((f) => (
              <option key={chave(f)} value={chave(f)}>
                {`${f.rotulo} (${f.largura} × ${f.altura} mm)`}
              </option>
            ))}
          </select>
        )}
      </Linha>
      <p className="text-xs text-suave">Vale para todas as páginas. O que está nelas é reposicionado junto; confira depois, e use Desfazer se não gostar.</p>
    </Secao>
  );
}

/** Enviar uma fonte já a aplica ao que está marcado. */
export function EnviarFonte({ documento, atualizar, aoUsar }: { documento: Documento; atualizar: Atualizar; aoUsar: (mudanca: Partial<Elemento>) => void }) {
  const notificar = useNotificar();
  const arquivo = useRef<HTMLInputElement>(null);

  async function enviar(escolhido: File | undefined) {
    if (!escolhido) return;
    const lida = await lerFonte(escolhido);
    if (!lida.ok) {
      notificar({ tipo: "erro", texto: lida.erro });
      return;
    }
    atualizar((d) => ({ ...d, fontes: [...(d.fontes ?? []), lida.fonte] }));
    aoUsar({ fonte: familiaDaFonte(lida.fonte.id) });
  }

  return (
    <>
      <Button variante="fantasma" tamanho="pequeno" onClick={() => arquivo.current?.click()} motivoDesabilitado={(documento.fontes?.length ?? 0) >= MAXIMO_DE_FONTES ? `O modelo leva até ${MAXIMO_DE_FONTES} fontes.` : undefined}>
        Enviar fonte da empresa
      </Button>
      <input
        ref={arquivo}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        aria-label="Arquivo de fonte"
        className="hidden"
        onChange={(e) => {
          void enviar(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </>
  );
}
