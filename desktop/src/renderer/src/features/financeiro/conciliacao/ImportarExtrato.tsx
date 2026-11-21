import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { Input } from "@/shared/ui/campos";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { carregarContasBancarias } from "@/features/financeiro/contas/api";
import { Campo } from "@/features/financeiro/titulos/Campo";
import { importarExtrato } from "./api";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  /** Depois de importar: a lista se atualiza. */
  aoImportado: () => void;
}

/** Os campos só existem com o diálogo aberto: cada importação começa do zero. */
export function ImportarExtrato(props: Props) {
  return props.aberto ? <Formulario {...props} /> : null;
}

/** Escolhe a conta e o arquivo OFX do banco. Importar o mesmo arquivo de novo não duplica nada: só o que é novo entra. */
function Formulario({ aoFechar, aoImportado }: Props) {
  const notificar = useNotificar();
  const contas = useOpcoesDoCadastro(carregarContasBancarias, "", null, "financeiro/contas", "as contas");
  const [contaId, setContaId] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);

  const motivo = contaId === "" ? "Escolha a conta do extrato." : arquivo === null ? "Escolha o arquivo OFX." : undefined;

  async function importar() {
    if (motivo || enviando || !arquivo) return;
    setEnviando(true);
    try {
      const resultado = await importarExtrato(contaId, arquivo);
      if (!resultado.ok) {
        notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível importar o extrato." });
        return;
      }
      const novas = Number(resultado.registro.novas);
      const repetidas = Number(resultado.registro.repetidas);
      notificar({
        tipo: novas > 0 ? "sucesso" : "info",
        texto: novas > 0 ? `${novas} lançamento${novas === 1 ? "" : "s"} importado${novas === 1 ? "" : "s"}${repetidas > 0 ? `; ${repetidas} já constava${repetidas === 1 ? "" : "m"}.` : "."}` : "Todos os lançamentos deste arquivo já tinham sido importados.",
      });
      aoImportado();
      aoFechar();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Importar extrato do banco" largura="max-w-md">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void importar();
        }}
      >
        <Campo rotulo="Conta">{(id) => <Combobox id={id} valor={contaId} aoMudar={setContaId} opcoes={contas.opcoes} somenteDaLista />}</Campo>
        <Campo rotulo="Arquivo OFX">
          {(id) => (
            <Input
              id={id}
              type="file"
              accept=".ofx,.OFX,application/x-ofx"
              className="h-auto py-2"
              onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
            />
          )}
        </Campo>
        <p className="text-xs text-suave">O extrato OFX se baixa no internet banking, em "Extrato" › "Exportar". Importar o mesmo arquivo duas vezes não duplica nada.</p>
        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={enviando ? "Importando..." : motivo}>
            {enviando ? "Importando..." : "Importar"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
