import { useRef, useState } from "react";
import { useNavegacao } from "@/app/navegacao";
import { baixar } from "@/shared/lib/baixar";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { Button } from "@/shared/ui/button";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { useNotificar } from "@/shared/ui/Toasts";
import { CADASTRO_DE_MODELOS } from "../cadastro";
import { lerArquivo } from "./formato";
import { exportarParaIa, importarModelo } from "./transferencia";

const PROBLEMAS_NA_TELA = 3;

/** "Importar" e "Pedir à IA", na barra da lista de modelos. */
export function BotoesDeArquivo() {
  const { abrir } = useNavegacao();
  const confirmar = useConfirmar();
  const notificar = useNotificar();
  const campo = useRef<HTMLInputElement>(null);
  const [importando, setImportando] = useState(false);

  async function recusar(erros: string[]) {
    const resto = erros.length - PROBLEMAS_NA_TELA;
    const baixarLista = await confirmar({
      titulo: "O arquivo tem problemas",
      mensagem: `${erros.slice(0, PROBLEMAS_NA_TELA).join("; ")}${resto > 0 ? `; e mais ${resto}` : ""}. Se foi uma IA que fez, entregue a ela a lista de problemas e peça o JSON corrigido.`,
      confirmar: "Baixar a lista",
      cancelar: "Fechar",
    });
    if (baixarLista) baixar("problemas-do-modelo.txt", `Corrija estes problemas e devolva o JSON completo:\n\n${erros.map((e) => `- ${e}`).join("\n")}\n`, "text/plain");
  }

  async function importar(escolhido: File) {
    const lido = lerArquivo(await escolhido.text(), escolhido.name.replace(/(\.modelo)?\.[^.]+$/, ""));
    if (!lido.ok) return recusar(lido.erros);

    setImportando(true);
    try {
      const resultado = await importarModelo(lido.arquivo);
      if (!resultado.ok) return notificar({ tipo: "erro", texto: resultado.erro });
      avisarMudanca(CADASTRO_DE_MODELOS.raiz);
      notificar(
        resultado.semImagem > 0
          ? { tipo: "aviso", texto: `${resultado.nome} importado, mas ${resultado.semImagem === 1 ? "1 imagem não veio" : `${resultado.semImagem} imagens não vieram`}. Escolha no editor.` }
          : { tipo: "sucesso", texto: `${resultado.nome} importado.` },
      );
      void abrir(`${CADASTRO_DE_MODELOS.raiz}/${resultado.id}/editar`);
    } finally {
      setImportando(false);
    }
  }

  return (
    <>
      <input
        ref={campo}
        type="file"
        accept=".json,.md,.txt,application/json"
        aria-label="Arquivo de modelo"
        className="hidden"
        onChange={(e) => {
          const escolhido = e.target.files?.[0];
          // Limpa para o mesmo arquivo, corrigido, poder ser escolhido de novo.
          e.target.value = "";
          if (escolhido) void importar(escolhido);
        }}
      />
      <Button type="button" variante="contorno" tamanho="pequeno" motivoDesabilitado={importando ? "Importando..." : undefined} onClick={() => campo.current?.click()}>
        {importando ? "Importando..." : "Importar"}
      </Button>
      <Button type="button" variante="contorno" tamanho="pequeno" title="Baixa um texto com as instruções e um exemplo, para a IA criar um modelo" onClick={() => void exportarParaIa()}>
        Pedir à IA
      </Button>
    </>
  );
}
