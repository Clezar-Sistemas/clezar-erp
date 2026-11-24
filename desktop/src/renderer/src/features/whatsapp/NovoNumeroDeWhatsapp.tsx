import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Campo } from "@/shared/ui/Campo";
import { Input } from "@/shared/ui/campos";

const LIMITE_PADRAO = "200";

/** Cadastra um número (só o nome e o limite por dia); conectar, com o QR code, é um passo seguinte no card dele. */
export function NovoNumeroDeWhatsapp({ aoAdicionar }: { aoAdicionar: (apelido: string, limiteDiario: number) => Promise<boolean> }) {
  const [apelido, setApelido] = useState("");
  const [limite, setLimite] = useState(LIMITE_PADRAO);
  const [salvando, setSalvando] = useState(false);

  const limiteNumero = /^\d{1,4}$/.test(limite) ? Number(limite) : Number.NaN;
  const motivo = apelido.trim() === "" ? "Dê um nome ao número." : Number.isNaN(limiteNumero) || limiteNumero < 1 || limiteNumero > 1000 ? "O limite vai de 1 a 1000 mensagens por dia." : undefined;

  async function adicionar() {
    if (motivo || salvando) return;
    setSalvando(true);
    try {
      if (await aoAdicionar(apelido.trim(), limiteNumero)) {
        setApelido("");
        setLimite(LIMITE_PADRAO);
      }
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
      <Campo rotulo="Mensagens por dia" className="flex w-40 flex-col gap-1.5">
        {(id) => <Input id={id} inputMode="numeric" value={limite} onChange={(e) => setLimite(e.target.value)} />}
      </Campo>
      <Button type="submit" disabled={salvando} motivoDesabilitado={motivo}>
        Adicionar número
      </Button>
    </form>
  );
}
