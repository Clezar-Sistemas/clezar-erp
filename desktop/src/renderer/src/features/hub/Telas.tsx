import { Button } from "@/shared/ui/button";
import { Cartao } from "@/shared/ui/cartao";
import { Formulario } from "@/app/Formulario";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { Marca, Mascote } from "@/shared/ui/Mascote";
import { MODULOS, rotaDoModulo } from "@/app/modulos";
import { useAbas } from "@/app/navegacao";
import { IconeEsquerda } from "@/shared/ui/icones";
import { ToggleTema } from "@/app/ToggleTema";
import type { EstadoSessao } from "@comum/tipos";

const ponte = () => window.clezar;

/** `aoVoltar` só existe quando já há um servidor configurado (trocar servidor): sem ele, não há para onde voltar. */
export function ConfigurarServidor({ servidorAtual, aoVoltar }: { servidorAtual: string | null; aoVoltar?: () => void }) {
  return (
    <Formulario
      titulo="Servidor ClezarERP"
      descricao="Informe o endereço do servidor (por exemplo, o nome do mini PC no Tailscale)."
      campos={[{ nome: "servidor", rotulo: "Endereço", autoComplete: "url" }]}
      acao="Conectar"
      aoEnviar={(v) => ponte().servidor.definir(v["servidor"] ?? servidorAtual ?? "")}
      rodape={
        aoVoltar && (
          <button type="button" className="inline-flex cursor-pointer items-center gap-1 text-tinta underline" onClick={aoVoltar}>
            <IconeEsquerda />
            Voltar
          </button>
        )
      }
    />
  );
}

/** O app abriu antes do servidor (ou ele está reiniciando): espera sozinho e segue para o login quando ele responder. */
export function ConectandoAoServidor({ servidor, aoTrocarServidor }: { servidor: string; aoTrocarServidor: () => void }) {
  return (
    <main className="relative flex h-full items-center justify-center bg-moldura p-6">
      <div className="arrastavel absolute inset-x-0 top-0 h-14" aria-hidden="true" />
      <ToggleTema className="absolute right-4 top-4" />
      <Cartao>
        <div className="flex flex-col items-center text-center">
          <Mascote className="size-32" />
          <Marca className="mt-1 text-3xl" />
          <h1 className="mt-4 text-base font-medium">Conectando ao servidor...</h1>
          <p role="status" className="mt-1 text-sm text-suave">
            Aguardando {servidor} responder. Assim que ele subir, você segue para o login.
          </p>
          <button type="button" className="mt-6 text-sm text-tinta underline" onClick={aoTrocarServidor}>
            Trocar servidor
          </button>
        </div>
      </Cartao>
    </main>
  );
}

export function Login({ servidor, aoTrocarServidor }: { servidor: string; aoTrocarServidor: () => void }) {
  return (
    <Formulario
      titulo="Entrar"
      descricao={`Servidor: ${servidor}`}
      campos={[
        { nome: "login", rotulo: "Usuário", autoComplete: "username" },
        { nome: "senha", rotulo: "Senha", tipo: "password", autoComplete: "current-password" },
      ]}
      acao="Entrar"
      validar={(v) => (!v["login"]?.trim() || !v["senha"] ? "Informe usuário e senha." : null)}
      aoEnviar={(v) => ponte().sessao.login(v["login"] ?? "", v["senha"] ?? "")}
      rodape={
        <button type="button" className="text-tinta underline" onClick={aoTrocarServidor}>
          Trocar servidor
        </button>
      }
    />
  );
}

export function TrocarSenha() {
  return (
    <Formulario
      titulo="Defina sua senha"
      descricao="Sua senha atual é temporária. Escolha uma nova para continuar: mínimo de 10 caracteres, com letras e números."
      campos={[
        { nome: "atual", rotulo: "Senha atual", tipo: "password", autoComplete: "current-password" },
        { nome: "nova", rotulo: "Nova senha", tipo: "password", autoComplete: "new-password" },
        { nome: "confirmacao", rotulo: "Repita a nova senha", tipo: "password", autoComplete: "new-password" },
      ]}
      acao="Salvar senha"
      validar={(v) => (v["nova"] !== v["confirmacao"] ? "As senhas não conferem." : null)}
      aoEnviar={(v) => ponte().sessao.trocarSenha(v["atual"] ?? "", v["nova"] ?? "")}
      rodape={
        <button type="button" className="text-tinta underline" onClick={() => void ponte().sessao.sair()}>
          Sair
        </button>
      }
    />
  );
}

export function SelecionarEmpresa({ estado }: { estado: EstadoSessao }) {
  return (
    <main className="relative flex h-full items-center justify-center bg-moldura p-6">
      <div className="arrastavel absolute inset-x-0 top-0 h-14" aria-hidden="true" />
      <ToggleTema className="absolute right-4 top-4" />
      <Cartao>
        <div className="flex flex-col items-center text-center">
          <Mascote className="size-24" />
          <Marca className="mt-1 text-2xl" />
          <h1 className="mt-3 text-base font-medium">Escolha a empresa</h1>
          <p className="mt-1 text-sm text-suave">Você tem acesso a mais de uma empresa.</p>
        </div>
        {estado.empresas.length === 0 && (
          <p role="alert" className="mt-4 text-sm text-perigo">
            Seu usuário não está vinculado a nenhuma empresa ativa. Procure o administrador.
          </p>
        )}
        <ul className="mt-4 flex flex-col gap-2">
          {estado.empresas.map((empresa) => (
            <li key={empresa.id}>
              <Button variante="contorno" className="h-12 w-full justify-start" onClick={() => void ponte().sessao.selecionarEmpresa(empresa.id)}>
                {empresa.nome}
              </Button>
            </li>
          ))}
        </ul>
        <Button variante="fantasma" tamanho="pequeno" className="mt-4" onClick={() => void ponte().sessao.sair()}>
          Sair
        </Button>
      </Cartao>
    </main>
  );
}

export function Inicio({ estado }: { estado: EstadoSessao }) {
  const { irParaModulo } = useAbas();
  const empresa = estado.empresas.find((e) => e.id === estado.empresaAtivaId);
  const atalhos = MODULOS.filter((m) => m.disponivel && m.id !== "inicio" && !m.somenteDesenvolvimento && !m.somenteAdministrador && !m.foraDoMenu);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Mascote estado="acordada" className="size-20" />
        <div>
          <h1 className="text-2xl font-semibold">Olá, {estado.usuarioNome || estado.usuarioLogin}</h1>
          <p className="text-suave">Você está em {empresa?.nome}. Os demais módulos entram nas próximas etapas.</p>
        </div>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
        {atalhos.map((modulo) => (
          <li key={modulo.id}>
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-2xl border border-borda bg-cartao p-4 text-left shadow-cartao hover:border-borda-forte"
              onClick={() => void irParaModulo(rotaDoModulo(modulo))}
            >
              <span className="inline-flex size-10 items-center justify-center rounded-padrao bg-fundo-suave">
                <IconeDoModulo id={modulo.id} />
              </span>
              <span className="font-medium">{modulo.rotulo}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ModuloEmBreve({ nome }: { nome: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-xl font-semibold">{nome}</h1>
      <p className="text-suave">Este módulo ainda não foi desenvolvido.</p>
    </div>
  );
}
