// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it } from "vitest";
import { MODULOS } from "@/app/modulos";
import { NavegacaoProvider } from "@/app/navegacao";
import { OrdemDasColunasDialogo } from "@/app/OrdemDasColunasDialogo";
import { UsuarioDasPreferencias } from "@/app/ordemDasColunas";
import { HubDoModulo } from "@/features/hub/Hub";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
});

const tela = (moduloId: string, usuario: string, comDialogo = false) =>
  render(
    <ConfirmacaoProvider>
      <NavegacaoProvider inicial={moduloId}>
        <UsuarioDasPreferencias.Provider value={usuario}>
          <HubDoModulo modulo={MODULOS.find((m) => m.id === moduloId)!} />
          {comDialogo && <OrdemDasColunasDialogo aoFechar={() => {}} />}
        </UsuarioDasPreferencias.Provider>
      </NavegacaoProvider>
    </ConfirmacaoProvider>,
  );

const titulos = () => screen.getAllByRole("region").map((r) => within(r).getByRole("heading").textContent);

const PADRAO = ["Registros e consultas", "Operações", "Cadastros"];

describe("colunas da tela de módulo", () => {
  it.each(["vendas", "fichas", "compras", "financeiro", "encomendas", "administracao"])("são sempre três, sem relatórios: %s", (id) => {
    tela(id, "a");
    expect(titulos()).toEqual(PADRAO);
  });

  it("no menu Relatórios, eles ocupam o lugar de Registros e consultas", () => {
    tela("relatorios", "a");
    expect(titulos()).toEqual(["Relatórios", "Operações", "Cadastros"]);
  });

  it("seguem a ordem que cada usuário escolhe, e dá para voltar ao padrão", async () => {
    const usuario = userEvent.setup();
    const { unmount } = tela("vendas", "maria", true);

    await usuario.click(screen.getByRole("button", { name: "Mover Cadastros para a esquerda", hidden: true }));
    expect(titulos()).toEqual([PADRAO[0], "Cadastros", "Operações"]);
    expect(localStorage.getItem("clezar.ordem-das-colunas.maria")).toBe("registros,cadastros,operacoes");
    unmount();

    // Outro usuário no mesmo computador continua no padrão.
    const outro = tela("vendas", "joao");
    expect(titulos()).toEqual(PADRAO);
    outro.unmount();

    tela("vendas", "maria", true);
    await usuario.click(screen.getByRole("button", { name: "Restaurar padrão", hidden: true }));
    expect(titulos()).toEqual(PADRAO);
  });
});
