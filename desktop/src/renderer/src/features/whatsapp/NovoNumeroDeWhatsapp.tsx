import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Campo } from "@/shared/ui/Campo";
import { Input } from "@/shared/ui/campos";

/** Cadastra um número (só o nome); conectar, com o QR code, é um passo seguinte no card dele. */
export function NovoNumeroDeWhatsapp({ aoAdicionar }: { aoAdicionar: (apelido: string) => Promise<boolean> }) {
  const [apelido, setApelido] = useState("");
  const [salvando, setSalvando] = useState(false);

  const motivo = apelido.trim() === "" ? "Dê um nome ao número." : undefined;

  async function adicionar() {
    if (motivo || salvando) return;
    setSalvando(true);
    try {
      if (await aoAdicionar(apelido.trim())) setApelido("");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void adicionar();
      }}
    >
      <Campo rotulo="Nome do número" className="flex min-w-48 flex-1 flex-col gap-1.5">
        {(id) => <Input id={id} value={apelido} maxLength={60} placeholder="Ex.: Vendas" onChange={(e) => setApelido(e.target.value)} />}
      </Campo>
      <Button type="submit" disabled={salvando} motivoDesabilitado={motivo}>
        Adicionar número
      </Button>
    </form>
  );
}
