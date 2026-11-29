// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AtalhosProvider } from "@/app/atalhos";
import { EmAndamento } from "@/app/EmAndamento";
import { NavegacaoProvider, PainelDaAba, useAbas } from "@/app/navegacao";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { Gaveta } from "@/shared/ui/Gaveta";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { ToastProvider } from "@/shared/ui/Toasts";

function Provedores({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <NavegacaoProvider inicial="vendas/vendas">{children}</NavegacaoProvider>
        </AtalhosProvider>
      </ConfirmacaoProvider>
    </ToastProvider>
  );
}

function Controles() {
  const { abrir } = useAbas();
  return (
    <>
      <button onClick={() => void abrir("vendas/vendas/nova")}>abrir nova venda</button>
      <button onClick={() => void abrir("cadastros/clientes")}>abrir clientes</button>
      <button onClick={() => void abrir("empresa")}>abrir configurações</button>
    </>
  );
}

/** O botão de voltar que a tela ativa mostra na própria barra. */
function VoltarDaTela() {
  const { ativaId } = useAbas();
  return (
    <PainelDaAba abaId={ativaId}>
      <VoltarDoDesvio />
    </PainelDaAba>
  );
}

function Faixas() {
  const { abas, ativaId, ativar, fechar } = useAbas();
  return (
    <>
      <VoltarDaTela />
      <EmAndamento abas={abas} ativaId={ativaId} ativar={ativar} fechar={fechar} />
    </>
  );
}

describe("sem barra de abas: Voltar e Em andamento", () => {
  it("não mostra nada quando só há a tela do módulo", () => {
    render(
      <Provedores>
        <Faixas />
      </Provedores>,
    );
    expect(screen.queryByRole("button", { name: /Voltar para/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Em andamento/ })).not.toBeInTheDocument();
  });

  it("um desvio mostra o botão de voltar, e voltar fecha o desvio e devolve à origem", async () => {
    render(
      <Provedores>
        <Controles />
        <Faixas />
      </Provedores>,
    );
    await userEvent.click(screen.getByRole("button", { name: "abrir nova venda" }));
    await userEvent.click(screen.getByRole("button", { name: "abrir clientes" })); // aberta a partir da venda
    await userEvent.click(screen.getByRole("button", { name: "Voltar para Nova venda" }));
    expect(screen.queryByRole("button", { name: /Voltar para Nova venda/ })).not.toBeInTheDocument();
    // A venda continua aberta (é a ativa); a tela do módulo não conta como "em andamento".
    expect(screen.queryByRole("button", { name: /Em andamento/ })).not.toBeInTheDocument();
  });

  it("tela de módulo (as configurações da empresa) é menu: não mostra 'Voltar'", async () => {
    render(
      <Provedores>
        <Controles />
        <Faixas />
      </Provedores>,
    );
    await userEvent.click(screen.getByRole("button", { name: "abrir configurações" }));
    expect(screen.queryByRole("button", { name: /Voltar para/ })).not.toBeInTheDocument();
  });

  it("telas deixadas de lado aparecem em 'Em andamento', com contador, para voltar ou fechar", async () => {
    render(
      <Provedores>
        <Controles />
        <Faixas />
      </Provedores>,
    );
    await userEvent.click(screen.getByRole("button", { name: "abrir nova venda" }));
    await userEvent.click(screen.getByRole("button", { name: "abrir clientes" }));
    // Estando em Clientes (aberta a partir da venda), a venda é a única em andamento.
    const chip = screen.getByRole("button", { name: /Em andamento/ });
    expect(chip).toHaveTextContent("1");
    await userEvent.click(chip);
    const lista = screen.getByRole("group", { name: "Em andamento" });
    expect(within(lista).getByText("Nova venda")).toBeInTheDocument();
    await userEvent.click(within(lista).getByRole("button", { name: "Fechar Nova venda" }));
    expect(screen.queryByRole("button", { name: /Em andamento/ })).not.toBeInTheDocument();
  });
});

describe("Gaveta", () => {
  it("abre sobre a tela com título, fecha pelo botão e devolve o controle a quem abriu", async () => {
    let fechou = 0;
    render(
      <Gaveta aberto aoFechar={() => fechou++} titulo="Cadastro rápido">
        <p>conteúdo</p>
      </Gaveta>,
    );
    expect(screen.getByRole("heading", { name: "Cadastro rápido" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(fechou).toBe(1);
  });
});
