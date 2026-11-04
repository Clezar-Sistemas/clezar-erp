// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import type { GradeCompleta } from "@/features/estoque/grades/api";

const api = vi.hoisted(() => ({
  obterGrade: vi.fn(),
  criarGrade: vi.fn(),
  atualizarGrade: vi.fn(),
  alterarSituacaoDaGrade: vi.fn(),
  carregarGrades: vi.fn(),
}));

vi.mock("@/features/estoque/grades/api", () => api);

const { GradeFormulario } = await import("@/features/estoque/grades/GradeFormulario");
const { deGradeParaValores, esquemaDeGrade, paraPedido } = await import("@/features/estoque/grades/valores");

function completa(extra: Partial<GradeCompleta> = {}): GradeCompleta {
  return {
    id: "g1",
    nome: "Adulto",
    tamanhos: [
      { id: "t1", nome: "P" },
      { id: "t2", nome: "M" },
      { id: "t3", nome: "G" },
    ],
    ativo: true,
    versao: 3,
    ...extra,
  };
}

function Provedores({ children, rota }: { children: React.ReactNode; rota: string }) {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <NavegacaoProvider inicial={rota}>{children}</NavegacaoProvider>
        </AtalhosProvider>
      </ConfirmacaoProvider>
    </ToastProvider>
  );
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  (window as unknown as { clezar?: unknown }).clezar = undefined;
});

describe("valores da grade", () => {
  it("o pedido leva os ids dos tamanhos só na edição", () => {
    const valores = deGradeParaValores(completa());

    expect(paraPedido(valores, 3).tamanhos).toEqual([
      { id: "t1", nome: "P" },
      { id: "t2", nome: "M" },
      { id: "t3", nome: "G" },
    ]);
    // Grade nova, ou a cópia de outra, não tem tamanhos que já existam.
    expect(paraPedido(valores, null).tamanhos.map((t) => t.id)).toEqual([null, null, null]);
    expect(paraPedido({ nome: "  X  ", tamanhos: [{ tamanhoId: "", nome: " p " }] }, null)).toEqual({ nome: "X", tamanhos: [{ id: null, nome: "P" }], versao: null });
  });

  it("a validação pede ao menos um tamanho, sem vazio e sem repetido (ignorando a caixa)", () => {
    const base = { nome: "Adulto", tamanhos: [{ tamanhoId: "", nome: "P" }] };
    expect(esquemaDeGrade.safeParse(base).success).toBe(true);
    expect(esquemaDeGrade.safeParse({ ...base, tamanhos: [] }).success).toBe(false);
    expect(esquemaDeGrade.safeParse({ ...base, tamanhos: [{ tamanhoId: "", nome: " " }] }).success).toBe(false);
    expect(esquemaDeGrade.safeParse({ ...base, tamanhos: [{ tamanhoId: "", nome: "P" }, { tamanhoId: "", nome: "p" }] }).success).toBe(false);
    expect(esquemaDeGrade.safeParse({ ...base, tamanhos: Array.from({ length: 31 }, (_, i) => ({ tamanhoId: "", nome: `T${i}` })) }).success).toBe(false);
  });
});

describe("cadastro de grade", () => {
  it("Enter no tamanho cria o próximo logo abaixo e o pedido segue na ordem digitada", async () => {
    api.criarGrade.mockResolvedValue({ ok: true, registro: completa() });
    render(
      <Provedores rota="estoque/grades/novo">
        <GradeFormulario />
      </Provedores>,
    );

    expect(screen.getByRole("heading", { name: "Nova grade" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), "Adulto");
    await userEvent.type(screen.getByLabelText("Tamanho 1"), "P{Enter}");
    await userEvent.type(await screen.findByLabelText("Tamanho 2"), "M{Enter}");
    await userEvent.type(await screen.findByLabelText("Tamanho 3"), "G");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar grade" }));

    await waitFor(() => expect(api.criarGrade).toHaveBeenCalledOnce());
    expect(api.criarGrade.mock.calls[0]?.[0]).toEqual({
      nome: "Adulto",
      tamanhos: [{ id: null, nome: "P" }, { id: null, nome: "M" }, { id: null, nome: "G" }],
      versao: null,
    });
  });

  it("os campos de tamanho não mostram rótulo numerado, só a dica de exemplo; o nome continua para leitores de tela, e as mensagens de erro vêm juntas abaixo", async () => {
    render(
      <Provedores rota="estoque/grades/novo">
        <GradeFormulario />
      </Provedores>,
    );

    const campo = screen.getByLabelText("Tamanho 1");
    expect(campo).toHaveAttribute("placeholder", "Ex.: P");
    // O rótulo existe (acessível), mas escondido da tela: "Tamanho 1" em cima do campo parecia o nome do tamanho.
    expect(screen.getByText("Tamanho 1")).toHaveClass("sr-only");
    expect(screen.getByText(/na ordem em que devem aparecer/)).toBeInTheDocument();
  });

  it("os erros de tamanho aparecem uma vez, juntos, abaixo das fichas, e não dentro delas", async () => {
    render(
      <Provedores rota="estoque/grades/novo">
        <GradeFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Adulto");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar tamanho" }));
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar grade" }));

    // Dois campos vazios, uma só mensagem; os campos ficam marcados como inválidos.
    expect(await screen.findAllByText("Informe o tamanho.")).toHaveLength(1);
    expect(screen.getByLabelText("Tamanho 1")).toBeInvalid();
    expect(screen.getByLabelText("Tamanho 2")).toBeInvalid();
    expect(screen.getByLabelText("Tamanho 1").closest("li")).not.toHaveTextContent("Informe o tamanho.");
  });

  it("o tamanho digitado em minúscula já vira maiúscula no campo e no pedido; número não muda", async () => {
    api.criarGrade.mockResolvedValue({ ok: true, registro: completa() });
    render(
      <Provedores rota="estoque/grades/novo">
        <GradeFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Adulto");
    await userEvent.type(screen.getByLabelText("Tamanho 1"), "p");
    expect(screen.getByLabelText("Tamanho 1")).toHaveValue("P");
    await userEvent.type(screen.getByLabelText("Tamanho 1"), "{Enter}");
    await userEvent.type(await screen.findByLabelText("Tamanho 2"), "gg{Enter}");
    await userEvent.type(await screen.findByLabelText("Tamanho 3"), "10");
    expect(screen.getByLabelText("Tamanho 2")).toHaveValue("GG");
    expect(screen.getByLabelText("Tamanho 3")).toHaveValue("10");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar grade" }));

    await waitFor(() => expect(api.criarGrade).toHaveBeenCalledOnce());
    expect(api.criarGrade.mock.calls[0]?.[0].tamanhos.map((t: { nome: string }) => t.nome)).toEqual(["P", "GG", "10"]);
  });

  it("tentar repetir um tamanho avisa na hora e não deixa: o campo esvazia, nada novo é criado e o foco fica nele", async () => {
    render(
      <Provedores rota="estoque/grades/novo">
        <GradeFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Tamanho 1"), "p{Enter}");
    await userEvent.type(await screen.findByLabelText("Tamanho 2"), "m{Enter}");
    await userEvent.type(await screen.findByLabelText("Tamanho 3"), "P{Enter}");

    expect(await screen.findByText("O tamanho P já existe nesta grade.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tamanho 3")).toHaveValue("");
    expect(screen.getByLabelText("Tamanho 3")).toHaveFocus();
    // Enter não criou um quarto campo.
    expect(screen.queryByLabelText("Tamanho 4")).not.toBeInTheDocument();
  });

  it("sair do campo com um tamanho repetido também o esvazia e avisa", async () => {
    render(
      <Provedores rota="estoque/grades/novo">
        <GradeFormulario />
      </Provedores>,
    );
    await userEvent.type(screen.getByLabelText("Tamanho 1"), "M{Enter}");
    await userEvent.type(await screen.findByLabelText("Tamanho 2"), "m");

    await userEvent.click(screen.getByLabelText("Nome"));

    expect(await screen.findByText("O tamanho M já existe nesta grade.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tamanho 2")).toHaveValue("");
  });

  it("G dentro de GG não é barrado no meio da digitação: só vale o que está no campo ao terminar", async () => {
    render(
      <Provedores rota="estoque/grades/novo">
        <GradeFormulario />
      </Provedores>,
    );
    await userEvent.type(screen.getByLabelText("Tamanho 1"), "G{Enter}");

    await userEvent.type(await screen.findByLabelText("Tamanho 2"), "GG");

    expect(screen.getByLabelText("Tamanho 2")).toHaveValue("GG");
    expect(screen.queryByText(/já existe nesta grade/)).not.toBeInTheDocument();
  });

  it("a validação do formulário também aponta quais tamanhos se repetem (caso venham repetidos de outro lugar)", () => {
    const r = esquemaDeGrade.safeParse({ nome: "Adulto", tamanhos: [{ tamanhoId: "", nome: "P" }, { tamanhoId: "", nome: "M" }, { tamanhoId: "", nome: "p" }, { tamanhoId: "", nome: "m" }] });

    expect(r.success).toBe(false);
    const mensagens = r.success ? [] : r.error.issues.map((i) => ({ caminho: i.path.join("."), mensagem: i.message }));
    expect(mensagens.map((m) => m.caminho)).toEqual(["tamanhos.0.nome", "tamanhos.1.nome", "tamanhos.2.nome", "tamanhos.3.nome"]);
    expect(mensagens[0]?.mensagem).toBe("Tamanho repetido: P, M. Cada tamanho só pode aparecer uma vez na grade.");
  });

  it("Adicionar tamanho acrescenta uma linha no fim", async () => {
    render(
      <Provedores rota="estoque/grades/novo">
        <GradeFormulario />
      </Provedores>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Adicionar tamanho" }));

    expect(await screen.findByLabelText("Tamanho 2")).toBeInTheDocument();
  });

  it("a edição carrega, reordena e remove tamanhos mantendo os ids e enviando a versão carregada", async () => {
    api.obterGrade.mockResolvedValue({ registro: completa(), status: 200 });
    api.atualizarGrade.mockResolvedValue({ ok: true, registro: completa({ versao: 4 }) });
    render(
      <Provedores rota="estoque/grades/g1/editar">
        <GradeFormulario id="g1" editar />
      </Provedores>,
    );

    expect(await screen.findByDisplayValue("Adulto")).toBeInTheDocument();
    // P, M, G → leva o G para a esquerda duas vezes (G, P, M) e remove o M (G, P).
    await userEvent.click(screen.getByRole("button", { name: "Mover o tamanho 3 para a esquerda" }));
    await userEvent.click(screen.getByRole("button", { name: "Mover o tamanho 2 para a esquerda" }));
    expect(screen.getAllByRole("textbox").map((c) => (c as HTMLInputElement).value)).toEqual(["Adulto", "G", "P", "M"]);
    await userEvent.click(screen.getByRole("button", { name: "Remover o tamanho 3" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(api.atualizarGrade).toHaveBeenCalledOnce());
    expect(api.atualizarGrade.mock.calls[0]?.[0]).toBe("g1");
    expect(api.atualizarGrade.mock.calls[0]?.[1]).toEqual({
      nome: "Adulto",
      tamanhos: [{ id: "t3", nome: "G" }, { id: "t1", nome: "P" }],
      versao: 3,
    });
  });

  it("a última linha não pode ser removida e as pontas não sobem nem descem", async () => {
    api.obterGrade.mockResolvedValue({ registro: completa({ tamanhos: [{ id: "t1", nome: "P" }] }), status: 200 });
    render(
      <Provedores rota="estoque/grades/g1/editar">
        <GradeFormulario id="g1" editar />
      </Provedores>,
    );

    await screen.findByDisplayValue("P");
    expect(screen.getByRole("button", { name: "Remover o tamanho 1" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Mover o tamanho 1 para a esquerda" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Mover o tamanho 1 para a direita" })).toHaveAttribute("aria-disabled", "true");
  });

  it("a cópia cria uma grade nova sem mandar os ids dos tamanhos do original", async () => {
    api.obterGrade.mockResolvedValue({ registro: completa(), status: 200 });
    api.criarGrade.mockResolvedValue({ ok: true, registro: completa({ id: "g2" }) });
    render(
      <Provedores rota="estoque/grades/g1/duplicar">
        <GradeFormulario id="g1" duplicar />
      </Provedores>,
    );

    expect(await screen.findByDisplayValue("Adulto")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar grade" }));

    await waitFor(() => expect(api.criarGrade).toHaveBeenCalledOnce());
    expect(api.criarGrade.mock.calls[0]?.[0]).toEqual({
      nome: "Adulto",
      tamanhos: [{ id: null, nome: "P" }, { id: null, nome: "M" }, { id: null, nome: "G" }],
      versao: null,
    });
    expect(api.atualizarGrade).not.toHaveBeenCalled();
  });

  it("na consulta os tamanhos aparecem sem os botões de editar a lista", async () => {
    api.obterGrade.mockResolvedValue({ registro: completa(), status: 200 });
    render(
      <Provedores rota="estoque/grades/g1">
        <GradeFormulario id="g1" />
      </Provedores>,
    );

    expect(await screen.findByDisplayValue("P")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Adicionar tamanho" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remover o tamanho/ })).not.toBeInTheDocument();
  });

  it("mostra o erro de tamanhos devolvido pelo servidor", async () => {
    api.criarGrade.mockResolvedValue({ ok: false, campos: { tamanhos: "Há tamanhos repetidos na grade." } });
    render(
      <Provedores rota="estoque/grades/novo">
        <GradeFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Adulto");
    await userEvent.type(screen.getByLabelText("Tamanho 1"), "P");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar grade" }));

    expect(await screen.findByText("Há tamanhos repetidos na grade.")).toBeInTheDocument();
  });

  it("desativada mostra o aviso da grade", async () => {
    api.obterGrade.mockResolvedValue({ registro: completa({ ativo: false }), status: 200 });
    render(
      <Provedores rota="estoque/grades/g1">
        <GradeFormulario id="g1" />
      </Provedores>,
    );

    expect(await screen.findByText("Grade desativada: não aparece nas buscas de produto.")).toBeInTheDocument();
  });
});
