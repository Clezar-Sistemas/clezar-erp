import { Button } from "@/components/ui/button";
import { Cartao } from "@/components/ui/cartao";
import { Formulario } from "@/components/Formulario";
import type { EstadoSessao } from "@shared/tipos";

const ponte = () => window.clezar;

export function ConfigurarServidor({ servidorAtual }: { servidorAtual: string | null }) {
  return (
    <Formulario
      titulo="Servidor ClezarERP"
      descricao="Informe o endereço do servidor (por exemplo, o nome do mini PC no Tailscale)."
      campos={[{ nome: "servidor", rotulo: "Endereço", autoComplete: "url" }]}
      acao="Conectar"
      aoEnviar={(v) => ponte().servidor.definir(v["servidor"] ?? servidorAtual ?? "")}
    />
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
        <button type="button" className="text-primaria underline" onClick={aoTrocarServidor}>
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
        <button type="button" className="text-primaria underline" onClick={() => void ponte().sessao.sair()}>
          Sair
        </button>
      }
    />
  );
}

export function SelecionarEmpresa({ estado }: { estado: EstadoSessao }) {
  return (
    <main className="flex h-full items-center justify-center p-6">
      <Cartao>
        <h1 className="text-xl font-semibold">Escolha a empresa</h1>
        <p className="mt-1 text-sm text-suave">Você tem acesso a mais de uma empresa.</p>
        {estado.empresas.length === 0 && (
          <p role="alert" className="mt-4 text-sm text-perigo">
            Seu usuário não está vinculado a nenhuma empresa ativa. Procure o administrador.
          </p>
        )}
        <ul className="mt-4 flex flex-col gap-2">
          {estado.empresas.map((empresa) => (
            <li key={empresa.id}>
              <Button variante="contorno" className="w-full justify-start" onClick={() => void ponte().sessao.selecionarEmpresa(empresa.id)}>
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

export function Inicio({ estado, aoTrocarEmpresa }: { estado: EstadoSessao; aoTrocarEmpresa: () => void }) {
  const empresa = estado.empresas.find((e) => e.id === estado.empresaAtivaId);
  return (
    <main className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-borda px-6 py-3">
        <strong>{empresa?.nome ?? "ClezarERP"}</strong>
        <div className="flex gap-2">
          {estado.empresas.length > 1 && (
            <Button variante="contorno" tamanho="pequeno" onClick={aoTrocarEmpresa}>
              Trocar empresa
            </Button>
          )}
          <Button variante="fantasma" tamanho="pequeno" onClick={() => void ponte().sessao.sair()}>
            Sair
          </Button>
        </div>
      </header>
      <section className="flex flex-1 items-center justify-center text-suave">Os módulos entram nas próximas etapas.</section>
    </main>
  );
}
