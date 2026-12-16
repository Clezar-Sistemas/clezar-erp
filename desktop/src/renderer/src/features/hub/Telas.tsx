import { useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { AbasEmPilula } from "@/shared/ui/AbasEmPilula";
import { Cenario } from "@/shared/ui/Cenario";
import { CartaoDeEntrada } from "@/shared/ui/CartaoDeEntrada";
import { Formulario } from "@/app/Formulario";
import { AvisoDeAtualizacao } from "@/app/AvisoDeAtualizacao";
import { Marca } from "@/shared/ui/Mascote";
import { useAbas } from "@/app/navegacao";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { IconeEsquerda } from "@/shared/ui/icones";
import { ToggleTema } from "@/app/ToggleTema";
import type { EstadoSessao } from "@comum/tipos";

const ponte = () => window.clezar;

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

export function Login() {
  return (
    <Formulario
      titulo="Entrar"
      campos={[
        { nome: "login", rotulo: "Usuário", autoComplete: "username" },
        { nome: "senha", rotulo: "Senha", tipo: "password", autoComplete: "current-password" },
      ]}
      acao="Entrar"
      validar={(v) => (!v["login"]?.trim() || !v["senha"] ? "Informe usuário e senha." : null)}
      aoEnviar={(v) => ponte().sessao.login(v["login"] ?? "", v["senha"] ?? "")}
      rodape={<AvisoDeAtualizacao />}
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
      <ToggleTema className="canto-da-janela absolute top-4" />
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
      {/* Uma linha só: as abas à esquerda e os atalhos de lançamento à direita. Em janela estreita, os atalhos descem. */}
      <div className="flex flex-wrap items-center gap-3">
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
        <div className="cascata ml-auto flex flex-wrap justify-end gap-2">
          {ATALHOS_DO_INICIO.map((a) => (
            <button
              key={a.rota}
              type="button"
              data-modulo={a.modulo}
              className="elevar flex h-12 items-center gap-2 rounded-full bg-primaria px-5 text-sm font-medium text-primaria-texto shadow-md hover:shadow-xl [&_svg]:size-4"
              onClick={() => void abrir(a.rota)}
            >
              <span aria-hidden="true" className="inline-flex">
                <IconeDoModulo id={a.modulo} />
              </span>
              {a.rotulo}
            </button>
          ))}
        </div>
      </div>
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
