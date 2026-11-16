// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import type { Integracao } from "@/features/administracao/integracoes/api";
import type { Job } from "@/features/administracao/jobs/api";

const integracoes = vi.hoisted(() => ({ listarIntegracoes: vi.fn(), obterIntegracao: vi.fn(), salvarIntegracao: vi.fn(), criarIntegracao: vi.fn() }));
const jobsApi = vi.hoisted(() => ({ listarJobs: vi.fn(), listarExecucoes: vi.fn(), executarJob: vi.fn() }));
vi.mock("@/features/administracao/integracoes/api", () => integracoes);
vi.mock("@/features/administracao/jobs/api", () => jobsApi);

const { IntegracoesRotas } = await import("@/features/administracao/integracoes/IntegracoesRotas");
const { JobsTela } = await import("@/features/administracao/jobs/JobsTela");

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

const R2: Integracao = {
  id: "cloudflare-r2",
  nome: "Cloudflare R2",
  grupo: "Armazenamento de imagens",
  descricao: "Onde ficam as fotos.",
  ativo: false,
  configurada: true,
  versao: 3,
  campos: [
    { chave: "bucket", rotulo: "Bucket", segredo: false, obrigatorio: true, ajuda: null, valor: "fotos", preenchido: true },
    { chave: "secretAccessKey", rotulo: "Secret Access Key", segredo: true, obrigatorio: true, ajuda: null, valor: null, preenchido: true },
  ],
};
const ML: Integracao = { ...R2, id: "mercado-livre", nome: "Mercado Livre", grupo: "E-commerce", configurada: false, campos: [] };

beforeEach(() => {
  for (const f of [...Object.values(integracoes), ...Object.values(jobsApi)]) f.mockReset();
});

describe("Integrações", () => {
  it("agrupa o catálogo e mostra a situação de cada integração", async () => {
    integracoes.listarIntegracoes.mockResolvedValue([R2, ML]);
    render(<Provedores rota="administracao/integracoes"><IntegracoesRotas /></Provedores>);

    expect(await screen.findByRole("region", { name: "Armazenamento de imagens" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "E-commerce" })).toBeInTheDocument();
    expect(screen.getByText("Inativa")).toBeInTheDocument();
    expect(screen.getByText("Não configurada")).toBeInTheDocument();
  });

  it("o formulário nasce dos campos do servidor: segredo em branco, valor comum preenchido, e salva sem digitar o segredo", async () => {
    integracoes.obterIntegracao.mockResolvedValue({ registro: R2, status: 200 });
    integracoes.salvarIntegracao.mockResolvedValue({ ok: true, registro: { ...R2, ativo: true, versao: 4 } });
    render(<Provedores rota="administracao/integracoes/cloudflare-r2/editar"><IntegracoesRotas /></Provedores>);

    const bucket = await screen.findByLabelText("Bucket");
    expect(bucket).toHaveValue("fotos");
    const segredo = screen.getByLabelText("Secret Access Key");
    expect(segredo).toHaveValue("");
    expect(segredo).toHaveAttribute("type", "password");
    expect(segredo).toHaveAttribute("placeholder", expect.stringContaining("deixe em branco"));

    await userEvent.click(screen.getByLabelText("Integração ativa"));
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(integracoes.salvarIntegracao).toHaveBeenCalled());
    expect(integracoes.salvarIntegracao).toHaveBeenCalledWith("cloudflare-r2", { ativo: true, valores: { bucket: "fotos", secretAccessKey: "" }, versao: 3 });
  });
});

describe("Jobs", () => {
  const BANCOS: Job = { chave: "bancos", nome: "Consultar bancos", descricao: "Busca a lista de bancos.", ultimaExecucao: null };

  it("executa o job, avisa o resultado e recarrega o histórico", async () => {
    jobsApi.listarJobs.mockResolvedValue([BANCOS]);
    jobsApi.listarExecucoes.mockResolvedValue([]);
    jobsApi.executarJob.mockResolvedValue({ ok: true, execucao: { id: "x", chave: "bancos", iniciadoEm: "2026-11-16T10:00:00Z", concluidoEm: "2026-11-16T10:00:02Z", sucesso: true, mensagem: "460 bancos atualizados.", disparadoPor: "admin" } });
    render(<Provedores rota="administracao/jobs"><JobsTela /></Provedores>);

    expect(await screen.findByText("Nunca rodou")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Executar Consultar bancos" }));

    expect(await screen.findByText("Consultar bancos: 460 bancos atualizados.")).toBeInTheDocument();
    expect(jobsApi.executarJob).toHaveBeenCalledWith("bancos");
    expect(jobsApi.listarJobs).toHaveBeenCalledTimes(2);
  });

  it("job que já está rodando vira aviso de erro", async () => {
    jobsApi.listarJobs.mockResolvedValue([BANCOS]);
    jobsApi.listarExecucoes.mockResolvedValue([]);
    jobsApi.executarJob.mockResolvedValue({ ok: false, erro: "Este job já está em execução." });
    render(<Provedores rota="administracao/jobs"><JobsTela /></Provedores>);

    await userEvent.click(await screen.findByRole("button", { name: "Executar Consultar bancos" }));
    expect(await screen.findByText("Este job já está em execução.")).toBeInTheDocument();
  });
});
