// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { combinacaoDoEvento, corresponde, rotuloDeTeclas, AtalhosProvider } from "@/app/atalhos";
import { AtalhosDoUsuarioDialogo } from "@/app/AtalhosDoUsuarioDialogo";
import { NavegacaoProvider } from "@/app/navegacao";
import { DataGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid } from "@/shared/grid/logica";
import { FormularioPadrao } from "@/shared/form/FormularioPadrao";
import { CampoTexto } from "@/shared/form/campos";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";

afterEach(cleanup);

const ev = (e: Partial<KeyboardEvent>) => ({ key: "", metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...e });

describe("combinações", () => {
  it("o + vale com ou sem Shift, e a barra também", () => {
    expect(corresponde(ev({ key: "+" }), "mais", false)).toBe(true);
    expect(corresponde(ev({ key: "+", shiftKey: true }), "mais", true)).toBe(true);
    expect(corresponde(ev({ key: "+", ctrlKey: true }), "mais", false)).toBe(false);
    expect(corresponde(ev({ key: "/", ctrlKey: true }), "mod+barra", false)).toBe(true);
  });

  it("Enter e Shift+Enter são diferentes; Esc e setas têm nome", () => {
    expect(corresponde(ev({ key: "Enter" }), "enter", false)).toBe(true);
    expect(corresponde(ev({ key: "Enter", shiftKey: true }), "enter", false)).toBe(false);
    expect(corresponde(ev({ key: "Enter", shiftKey: true }), "shift+enter", false)).toBe(true);
    expect(corresponde(ev({ key: "Escape" }), "escape", false)).toBe(true);
    expect(corresponde(ev({ key: "ArrowDown" }), "arrowdown", true)).toBe(true);
  });

  it("ctrl é sempre a tecla Ctrl, mesmo no Mac; no Mac o Option usa a tecla física", () => {
    expect(corresponde(ev({ key: "Tab", ctrlKey: true }), "ctrl+tab", true)).toBe(true);
    expect(corresponde(ev({ key: "Tab", metaKey: true }), "ctrl+tab", true)).toBe(false);
    expect(corresponde({ ...ev({ key: "ß", altKey: true }), code: "KeyS" }, "alt+s", true)).toBe(true);
  });

  it("o que se aperta vira a combinação guardada, e só o que cabe no formato", () => {
    expect(combinacaoDoEvento(ev({ key: "s", metaKey: true }), true)).toBe("mod+s");
    expect(combinacaoDoEvento(ev({ key: "s", ctrlKey: true }), false)).toBe("mod+s");
    expect(combinacaoDoEvento(ev({ key: "Tab", ctrlKey: true, shiftKey: true }), true)).toBe("ctrl+shift+tab");
    expect(combinacaoDoEvento(ev({ key: "+", shiftKey: true }), false)).toBe("mais");
    expect(combinacaoDoEvento(ev({ key: "Shift", shiftKey: true }), false)).toBeNull();
    expect(combinacaoDoEvento(ev({ key: "ç" }), false)).toBeNull();
  });

  it("rótulos para mostrar", () => {
    expect(rotuloDeTeclas("mod+s", true)).toBe("⌘S");
    expect(rotuloDeTeclas("shift+enter", false)).toBe("Shift+Enter");
    expect(rotuloDeTeclas("arrowdown", false)).toBe("↓");
    expect(rotuloDeTeclas("mais", false)).toBe("+");
    expect(rotuloDeTeclas("escape", false)).toBe("Esc");
  });
});

interface Linha {
  id: string;
  nome: string;
}
const COLUNAS: ColunaGrid<Linha>[] = [{ id: "nome", titulo: "Nome", celula: (l) => l.nome }];
const LINHAS: Linha[] = [0, 1, 2].map((i) => ({ id: `p${i}`, nome: `Pessoa ${i}` }));

function Provedores({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <NavegacaoProvider inicial="clientes">{children}</NavegacaoProvider>
        </AtalhosProvider>
      </ConfirmacaoProvider>
    </ToastProvider>
  );
}

describe("teclado na lista", () => {
  function montar() {
    const aoAbrir = vi.fn();
    const aoNovo = vi.fn();
    const editar = vi.fn();
    render(
      <Provedores>
        <DataGrid
          chave="atalhos-lista"
          titulo="Pessoas"
          colunas={COLUNAS}
          carregar={async () => ({ itens: LINHAS, total: 3 })}
          idDaLinha={(l) => l.id}
          aoAbrir={aoAbrir}
          acoes={(l) => [{ id: "editar", rotulo: "Editar", icone: null, aoClicar: () => editar(l.id) }]}
          novo={{ rotulo: "Nova pessoa", aoClicar: aoNovo }}
        />
      </Provedores>,
    );
    return { aoAbrir, aoNovo, editar };
  }

  it("a seta já anda pelas linhas, sem clicar antes; Enter abre e Shift+Enter mostra as ações", async () => {
    const { aoAbrir, editar } = montar();
    await screen.findByText("Pessoa 0");

    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByText("Pessoa 0").closest("tr")).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(screen.getByText("Pessoa 2").closest("tr")).toHaveFocus(); // para na última
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByText("Pessoa 1").closest("tr")).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    expect(aoAbrir).toHaveBeenCalledWith({ id: "p1", nome: "Pessoa 1" });

    await userEvent.keyboard("{Shift>}{Enter}{/Shift}");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Editar" }));
    expect(editar).toHaveBeenCalledWith("p1");
  });

  it("+ abre o cadastro; / vai para a busca, e a seta de lá desce para a lista; digitar + na busca escreve", async () => {
    const { aoNovo } = montar();
    await screen.findByText("Pessoa 0");

    await userEvent.keyboard("+");
    expect(aoNovo).toHaveBeenCalledTimes(1);

    await userEvent.keyboard("/");
    const busca = screen.getByRole("searchbox", { name: "Buscar" });
    expect(busca).toHaveFocus();
    await userEvent.keyboard("+55");
    expect(busca).toHaveValue("+55");
    expect(aoNovo).toHaveBeenCalledTimes(1);

    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByText("Pessoa 0").closest("tr")).toHaveFocus();
  });
});

describe("teclado no cadastro", () => {
  const schema = z.object({ nome: z.string().min(1, "Informe o nome.") });

  it("Ctrl+S salva (mesmo digitando) e Esc volta", async () => {
    const aoSalvar = vi.fn(async () => ({ ok: true }) as const);
    const aoCancelar = vi.fn();
    render(
      <Provedores>
        <FormularioPadrao titulo="Cliente" schema={schema} valoresIniciais={{ nome: "" }} aoSalvar={aoSalvar} aoCancelar={aoCancelar}>
          {(form) => <CampoTexto<z.infer<typeof schema>> controle={form.control} nome="nome" rotulo="Nome" />}
        </FormularioPadrao>
      </Provedores>,
    );
    const nome = screen.getByLabelText(/^Nome/);
    await waitFor(() => expect(nome).toHaveFocus());

    await userEvent.keyboard("{Control>}s{/Control}"); // sem alterações: não salva
    expect(aoSalvar).not.toHaveBeenCalled();

    await userEvent.type(nome, "Ana");
    await userEvent.keyboard("{Control>}s{/Control}");
    await waitFor(() => expect(aoSalvar).toHaveBeenCalledWith({ nome: "Ana" }));

    await userEvent.keyboard("{Escape}");
    expect(aoCancelar).toHaveBeenCalledTimes(1);
  });
});

describe("tela de atalhos", () => {
  const requisitar = vi.fn();
  beforeEach(() => {
    requisitar.mockReset();
    requisitar.mockImplementation(async () => ({ status: 200, corpo: JSON.stringify({ mac: {}, windows: {} }), cabecalhos: { "content-type": "application/json" } }));
    (window as unknown as { clezar: unknown }).clezar = { api: { requisitar } };
  });

  it("troca a combinação, guarda no servidor, recusa uma que já está em uso e volta ao padrão", async () => {
    render(
      <ToastProvider>
        <AtalhosProvider>
          <AtalhosDoUsuarioDialogo aoFechar={() => undefined} />
        </AtalhosProvider>
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: /Salvar ou registrar: Ctrl\+S/ }));
    await userEvent.keyboard("{Control>}{Shift>}s{/Shift}{/Control}");
    await waitFor(() => expect(screen.getByRole("button", { name: /Salvar ou registrar: Ctrl\+Shift\+S/ })).toBeInTheDocument());
    const envio = requisitar.mock.calls.map((c) => c[0]).find((c) => c.metodo === "PUT");
    expect(envio.caminho).toBe("/api/conta/atalhos");
    expect(JSON.parse(envio.corpo).windows).toEqual({ salvar: "mod+shift+s" });

    // Ctrl+K já é a busca: a troca não vale e a tecla segue sendo a antiga.
    await userEvent.click(screen.getByRole("button", { name: /Imprimir o que está na tela: Ctrl\+P/ }));
    await userEvent.keyboard("{Control>}k{/Control}");
    expect(await screen.findByText(/já é usado em/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Imprimir o que está na tela: aperte as teclas novas/ })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /Imprimir o que está na tela: Ctrl\+P/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Padrão" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Salvar ou registrar: Ctrl\+S\./ })).toBeInTheDocument());
  });
});
