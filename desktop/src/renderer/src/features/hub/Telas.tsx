import { useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { AbasEmPilula } from "@/shared/ui/AbasEmPilula";
import { Cenario } from "@/shared/ui/Cenario";
import { CartaoDeEntrada } from "@/shared/ui/CartaoDeEntrada";
import { Formulario } from "@/app/Formulario";
import { Marca } from "@/shared/ui/Mascote";
import { useAbas } from "@/app/navegacao";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { IconeEsquerda } from "@/shared/ui/icones";
import { ToggleTema } from "@/app/ToggleTema";
import type { EstadoSessao, SituacaoDaVersao } from "@comum/tipos";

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
/** O que a janela mostra enquanto a sessão anterior é retomada no servidor. */
export function AbrindoOSistema() {
  return (
    <main className="relative isolate flex h-full items-center justify-center p-6">
      <Cenario />
      <div className="arrastavel absolute inset-x-0 top-0 h-14" aria-hidden="true" />
      <CartaoDeEntrada>
        <div className="flex flex-col items-center text-center">
          <Marca className="text-3xl" />
          <p role="status" className="mt-4 text-sm text-suave">
            Abrindo o ClezarERP...
          </p>
        </div>
      </CartaoDeEntrada>
    </main>
  );
}

export function ConectandoAoServidor({ servidor, aoTrocarServidor }: { servidor: string; aoTrocarServidor: () => void }) {
  return (
    <main className="relative isolate flex h-full items-center justify-center p-6">
      <Cenario />
      <div className="arrastavel absolute inset-x-0 top-0 h-14" aria-hidden="true" />
      <ToggleTema className="absolute right-4 top-4" />
      <CartaoDeEntrada>
        <div className="flex flex-col items-center text-center">
          <Marca className="text-3xl" />
          <h1 className="mt-4 text-base font-medium">Conectando ao servidor...</h1>
          <p role="status" className="mt-1 text-sm text-suave">
            Aguardando {servidor} responder. Assim que ele subir, você segue para o login.
          </p>
          <button type="button" className="mt-6 text-sm text-tinta underline" onClick={aoTrocarServidor}>
            Trocar servidor
          </button>
        </div>
      </CartaoDeEntrada>
    </main>
  );
}

/** O servidor não aceita mais esta versão: nada do sistema abre até atualizar. */
export function AtualizacaoObrigatoria({ situacao, aoTrocarServidor }: { situacao: SituacaoDaVersao; aoTrocarServidor: () => void }) {
  return (
    <main className="relative isolate flex h-full items-center justify-center p-6">
      <Cenario />
      <div className="arrastavel absolute inset-x-0 top-0 h-14" aria-hidden="true" />
      <ToggleTema className="absolute right-4 top-4" />
      <CartaoDeEntrada>
        <div className="flex flex-col items-center text-center">
          <Marca className="text-3xl" />
          <h1 className="mt-4 text-base font-medium">Atualize o ClezarERP</h1>
          <p className="mt-1 text-sm text-suave">
            Você está na versão {situacao.atual} e o servidor exige a {situacao.minima} ou mais nova. Instale a nova e abra o app de novo.
          </p>
          {situacao.link ? (
            <Button className="mt-6" onClick={() => void window.clezar.servidor.baixarNovaVersao()}>
              Baixar a versão nova
            </Button>
          ) : (
            <p className="mt-6 text-sm font-medium">Peça o novo instalador ao administrador.</p>
          )}
          <button type="button" className="mt-6 text-sm text-tinta underline" onClick={aoTrocarServidor}>
            Trocar servidor
          </button>
        </div>
      </CartaoDeEntrada>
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
      descricao="Sua senha atual é temporária. Escolha uma nova para continuar: mínimo de 8 caracteres, com letras e números."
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
    <main className="relative isolate flex h-full items-center justify-center p-6">
      <Cenario />
      <div className="arrastavel absolute inset-x-0 top-0 h-14" aria-hidden="true" />
      <ToggleTema className="absolute right-4 top-4" />
      <CartaoDeEntrada>
        <div className="flex flex-col items-center text-center">
          <Marca className="text-2xl" />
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
      </CartaoDeEntrada>
    </main>
  );
}

/** Uma aba do Início. O conteúdo vem de fora (o app o monta): uma feature não importa de outra. */
export interface AbaDoInicio {
  id: string;
  rotulo: string;
  conteudo: ReactNode;
  /** O ícone e o módulo que dá a cor dele. */
  icone?: ReactNode;
  modulo?: string;
}

const ATALHOS_DO_INICIO = [
  { rotulo: "Nova ficha", modulo: "fichas", rota: "fichas/fichas/nova" },
  { rotulo: "Nova encomenda", modulo: "encomendas", rota: "encomendas/encomendas/nova" },
  { rotulo: "Nova venda", modulo: "vendas", rota: "vendas/vendas/nova" },
];

export function Inicio({ abas = [] }: { abas?: AbaDoInicio[] }) {
  const [abaAtiva, setAbaAtiva] = useState(abas[0]?.id ?? "");
  const { abrir } = useAbas();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">Início</h1>
      <div className="cascata grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
        {ATALHOS_DO_INICIO.map((a) => (
          <button
            key={a.rota}
            type="button"
            data-modulo={a.modulo}
            className="elevar flex min-h-16 items-center gap-3 rounded-3xl bg-primaria p-4 text-left font-medium text-primaria-texto shadow-md hover:shadow-xl"
            onClick={() => void abrir(a.rota)}
          >
            <span aria-hidden="true" className="inline-flex size-10 items-center justify-center rounded-2xl bg-primaria-texto/20 [&_svg]:size-5">
              <IconeDoModulo id={a.modulo} />
            </span>
            {a.rotulo}
          </button>
        ))}
      </div>
      {abas.length > 1 && (
        <AbasEmPilula
          rotulo="Painéis do Início"
          abas={abas}
          ativaId={abaAtiva}
          aoAtivar={setAbaAtiva}
          idDaAba={(id) => `inicio-aba-${id}`}
          idDoPainel={(id) => `inicio-painel-${id}`}
        />
      )}
      {abas.map((a) => (
        <div
          key={a.id}
          role={abas.length > 1 ? "tabpanel" : undefined}
          id={`inicio-painel-${a.id}`}
          aria-labelledby={abas.length > 1 ? `inicio-aba-${a.id}` : undefined}
          hidden={a.id !== abaAtiva}
          className="surgir vidro rounded-3xl border p-4"
        >
          {a.id === abaAtiva && a.conteudo}
        </div>
      ))}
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
