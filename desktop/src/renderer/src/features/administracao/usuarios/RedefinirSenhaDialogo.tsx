import { useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Campo } from "@/shared/ui/Campo";
import { CampoSenha } from "@/shared/ui/campos";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { redefinirSenhaDoUsuario, type Usuario } from "./api";

/** O administrador dá uma senha temporária a quem esqueceu a sua (ou ficou bloqueado). */
export function RedefinirSenhaDialogo({ usuario, aoFechar }: { usuario: Usuario; aoFechar: () => void }) {
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const notificar = useNotificar();

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    if (!senha) return notificar({ tipo: "erro", texto: "Informe a senha temporária." });
    setEnviando(true);
    const erro = await redefinirSenhaDoUsuario(usuario.id, senha);
    setEnviando(false);
    if (erro) return notificar({ tipo: "erro", texto: erro });
    notificar({ tipo: "sucesso", texto: `Senha de ${usuario.nome} redefinida.` });
    aoFechar();
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Redefinir senha">
      <p className="text-sm text-suave">
        {usuario.nome} ({usuario.login}) entra com a senha temporária e escolhe outra em seguida. As sessões abertas são encerradas.
      </p>
      <form className="mt-4 flex flex-col gap-3" onSubmit={enviar} noValidate>
        <Campo rotulo="Senha temporária" ajuda="Mínimo de 8 caracteres, com letras e números, sem o login.">
          {(id) => <CampoSenha id={id} autoComplete="new-password" data-foco-inicial readOnly={enviando} value={senha} onChange={(e) => setSenha(e.target.value)} />}
        </Campo>
        <div className="flex justify-end gap-2">
          <Button variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" ocupado={enviando}>
            Redefinir senha
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
