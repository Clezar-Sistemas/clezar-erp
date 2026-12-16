import { useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/app/Avatar";
import { clienteApi } from "@/shared/lib/api";
import { LADO_DA_FOTO_DE_PESSOA, paraBase64, reduzirFoto } from "@/shared/lib/imagem";
import { Button } from "@/shared/ui/button";
import { Campo } from "@/shared/ui/Campo";
import { CampoSenha } from "@/shared/ui/campos";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";

interface Props {
  nome: string;
  login: string;
  fotoUrl?: string | null;
  aoFechar: () => void;
}

/** A conta de quem está logado: a foto (vale na hora) e a troca da própria senha. */
export function MinhaContaDialogo({ nome, login, fotoUrl, aoFechar }: Props) {
  // No body: o topo, de onde o menu abre, arrasta a janela, e o diálogo herdaria isso.
  return createPortal(
    <Dialogo aberto aoFechar={aoFechar} titulo="Minha conta">
      <FotoDaConta nome={nome} login={login} fotoUrl={fotoUrl} />
      <TrocaDaPropriaSenha aoTrocar={aoFechar} />
    </Dialogo>,
    document.body,
  );
}

function FotoDaConta({ nome, login, fotoUrl }: Omit<Props, "aoFechar">) {
  const arquivo = useRef<HTMLInputElement>(null);
  const notificar = useNotificar();
  const [enviando, setEnviando] = useState(false);

  async function gravar(pedido: () => Promise<{ response: Response }>, sucesso: string) {
    setEnviando(true);
    try {
      const { response } = await pedido();
      if (!response.ok) throw new Error();
      // A foto vem na sessão: pedi-la de novo atualiza o topo e este diálogo.
      await window.clezar.sessao.recarregar();
      notificar({ tipo: "sucesso", texto: sucesso });
    } catch {
      notificar({ tipo: "erro", texto: "Não foi possível alterar a foto." });
    } finally {
      setEnviando(false);
    }
  }

  async function escolher(escolhido: File | undefined) {
    if (!escolhido) return;
    let dadosBase64: string;
    try {
      dadosBase64 = await paraBase64(await reduzirFoto(escolhido, LADO_DA_FOTO_DE_PESSOA));
    } catch {
      notificar({ tipo: "erro", texto: "Não foi possível abrir essa imagem." });
      return;
    }
    await gravar(() => clienteApi().PUT("/api/conta/foto", { body: { dadosBase64 } }), "Foto atualizada.");
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar nome={nome} foto={fotoUrl} className="size-20 text-xl" />
      <div className="min-w-0">
        <p className="truncate font-medium">{nome}</p>
        <p className="truncate text-xs text-suave">{login}</p>
        <div className="mt-2 flex gap-2">
          <Button variante="contorno" tamanho="pequeno" ocupado={enviando} onClick={() => arquivo.current?.click()}>
            {fotoUrl ? "Trocar foto" : "Escolher foto"}
          </Button>
          {fotoUrl && (
            <Button variante="fantasma" tamanho="pequeno" disabled={enviando} onClick={() => void gravar(() => clienteApi().DELETE("/api/conta/foto"), "Foto removida.")}>
              Remover
            </Button>
          )}
        </div>
        <input
          ref={arquivo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="Arquivo da foto"
          className="hidden"
          onChange={(e) => {
            void escolher(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

const SEM_SENHAS = { atual: "", nova: "", confirmacao: "" };

function TrocaDaPropriaSenha({ aoTrocar }: { aoTrocar: () => void }) {
  const [senhas, setSenhas] = useState(SEM_SENHAS);
  const [enviando, setEnviando] = useState(false);
  const notificar = useNotificar();

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    const falta = !senhas.atual || !senhas.nova ? "Informe a senha atual e a nova." : senhas.nova !== senhas.confirmacao ? "As senhas não conferem." : null;
    if (falta) return notificar({ tipo: "erro", texto: falta });
    setEnviando(true);
    const resultado = await window.clezar.sessao.trocarSenha(senhas.atual, senhas.nova);
    setEnviando(false);
    if (!resultado.ok) return notificar({ tipo: "erro", texto: resultado.erro });
    notificar({ tipo: "sucesso", texto: "Senha alterada." });
    aoTrocar();
  }

  const campo = (chave: keyof typeof SEM_SENHAS, rotulo: string, autoComplete: string, ajuda?: string) => (
    <Campo rotulo={rotulo} ajuda={ajuda}>
      {(id) => <CampoSenha id={id} autoComplete={autoComplete} readOnly={enviando} value={senhas[chave]} onChange={(e) => setSenhas((s) => ({ ...s, [chave]: e.target.value }))} />}
    </Campo>
  );

  return (
    <form className="mt-5 flex flex-col gap-3 border-t border-borda pt-4" onSubmit={enviar} noValidate aria-label="Trocar senha">
      <h3 className="text-sm font-medium">Trocar senha</h3>
      {campo("atual", "Senha atual", "current-password")}
      {campo("nova", "Nova senha", "new-password", "Mínimo de 8 caracteres, com letras e números, sem o login.")}
      {campo("confirmacao", "Repita a nova senha", "new-password")}
      <Button type="submit" className="self-end" ocupado={enviando}>
        Salvar senha
      </Button>
    </form>
  );
}
