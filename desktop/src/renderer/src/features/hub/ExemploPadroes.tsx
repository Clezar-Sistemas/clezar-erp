import { useState } from "react";
import { z } from "zod";
import { Button } from "@/shared/ui/button";
import { Cartao } from "@/shared/ui/cartao";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/Estados";
import { useNotificar } from "@/shared/ui/Toasts";
import { DataGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid } from "@/shared/grid/logica";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { CampoQuantidades, CampoTexto, CampoValor } from "@/shared/form/campos";
import { FormularioPadrao } from "@/shared/form/FormularioPadrao";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { clienteApi } from "@/shared/lib/api";
import { classificarResposta } from "@/shared/lib/erros";
import { SeletorDeCliente } from "@/features/pessoas/clientes/SeletorDeCliente";
import type { ClienteResumo } from "@/features/pessoas/clientes/api";
import { TelaDeListagem } from "@/app/TelaDeListagem";
import { AcaoDaLinha, AcoesDaLinha } from "@/shared/ui/AcoesDaLinha";
import { IconeLapis, IconeOlho } from "@/shared/ui/icones";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { formatarData } from "@/shared/lib/formatos";
import { CLIENTES, PEDIDOS, listarClientes, listarPedidos, prazoDoPedido, type ClienteExemplo, type PedidoExemplo, type SituacaoDoPedido } from "./exemploDados";

const COLUNAS: ColunaGrid<ClienteExemplo>[] = [
  { id: "nome", titulo: "Nome", celula: (c) => c.nome, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "cidade", titulo: "Cidade", celula: (c) => c.cidade, ordenavel: true },
  {
    id: "tipo",
    titulo: "Tipo",
    celula: (c) => (c.tipo === "atacado" ? "Atacado" : "Varejo"),
    filtro: { tipo: "selecao", opcoes: [{ valor: "varejo", rotulo: "Varejo" }, { valor: "atacado", rotulo: "Atacado" }] },
  },
  { id: "saldo", titulo: "Saldo", celula: (c) => formatarCentavos(c.saldoEmCentavos), ordenavel: true, alinharDireita: true },
];

type EmpresaDaApi = { id: string; nome: string; ativo: boolean };

// Colunas com os mesmos nomes que o servidor publica para ordenar e filtrar (ver AdministracaoService).
const COLUNAS_EMPRESAS: ColunaGrid<EmpresaDaApi>[] = [
  { id: "nome", titulo: "Empresa", celula: (e) => e.nome, ordenavel: true, filtro: { tipo: "texto" } },
  {
    id: "ativo",
    titulo: "Situação",
    celula: (e) => (e.ativo ? "Ativa" : "Inativa"),
    filtro: { tipo: "selecao", opcoes: [{ valor: "true", rotulo: "Ativas" }, { valor: "false", rotulo: "Inativas" }] },
  },
];

const carregarEmpresas = carregarDoServidor<EmpresaDaApi>((query) => clienteApi().GET("/api/admin/empresas", { params: { query } }));

const SITUACOES: Record<SituacaoDoPedido, { rotulo: string; tom: TomDoSelo }> = {
  novo: { rotulo: "Novo", tom: "neutro" },
  producao: { rotulo: "Em produção", tom: "alerta" },
  pronto: { rotulo: "Pronto", tom: "sucesso" },
  entregue: { rotulo: "Entregue", tom: "destaque" },
};

// Uma consulta é só isto: colunas (com seus filtros), como carregar e o que abrir. Sem "novo": quem cria é uma operação.
const COLUNAS_PEDIDOS: ColunaGrid<PedidoExemplo>[] = [
  { id: "numero", titulo: "Número", celula: (p) => p.numero, ordenavel: true },
  { id: "cliente", titulo: "Cliente", celula: (p) => p.cliente, ordenavel: true },
  {
    id: "situacao",
    titulo: "Situação",
    celula: (p) => <Selo tom={SITUACOES[p.situacao].tom}>{SITUACOES[p.situacao].rotulo}</Selo>,
    filtro: { tipo: "selecao", opcoes: Object.entries(SITUACOES).map(([valor, { rotulo }]) => ({ valor, rotulo })) },
  },
  { id: "entrega", titulo: "Entrega", celula: (p) => formatarData(p.entrega), ordenavel: true, filtro: { tipo: "periodo" } },
  {
    id: "prazo",
    titulo: "Prazo",
    celula: (p) => {
      const prazo = prazoDoPedido(p);
      return prazo === "atrasada" ? <Selo tom="perigo">Atrasada</Selo> : prazo === "proxima" ? <Selo tom="alerta">Próxima</Selo> : "—";
    },
    filtro: {
      tipo: "alternancia",
      opcoes: [
        { valor: "atrasada", rotulo: "Atrasadas", tom: "perigo" },
        { valor: "proxima", rotulo: "Próximas do prazo", tom: "alerta" },
      ],
    },
  },
  { id: "total", titulo: "Total", celula: (p) => formatarCentavos(p.totalEmCentavos), ordenavel: true, alinharDireita: true },
];

const TAMANHOS = ["P", "M", "G", "GG"];

const esquema = z.object({
  nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras)."),
  preco: z.number().int().min(1, "Informe um valor maior que zero."),
  quantidades: z.record(z.string(), z.number()).refine((q) => Object.values(q).some((n) => n > 0), "Informe ao menos uma quantidade."),
});

/** Tela-modelo (só no ambiente de desenvolvimento): mostra cada padrão funcionando junto. */
export function ExemploPadroes() {
  const notificar = useNotificar();
  const [somenteLeitura, setSomenteLeitura] = useState(false);
  const [falhar, setFalhar] = useState(false);
  const [clienteEscolhido, setClienteEscolhido] = useState<ClienteResumo | null>(null);

  return (
    <div className="flex flex-col gap-10">
      <header>
        <h1 className="text-xl font-semibold">Padrões (exemplo)</h1>
        <p className="text-sm text-suave">Esta tela só existe em desenvolvimento. Os módulos reais usam os mesmos componentes.</p>
      </header>

      <section aria-labelledby="sec-grid" className="flex flex-col gap-3">
        <h2 id="sec-grid" className="text-lg font-semibold">
          Grid
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={falhar} onChange={(e) => setFalhar(e.target.checked)} />
          Simular servidor fora do ar
        </label>
        <DataGrid
          key={String(falhar)}
          chave="exemplo-clientes"
          titulo="Clientes"
          colunas={COLUNAS}
          carregar={(params, sinal) => listarClientes(params, sinal, falhar)}
          idDaLinha={(c) => c.id}
          aoAbrir={(c) => notificar({ tipo: "info", texto: `Abrir ${c.nome} (de ${CLIENTES.length} clientes)` })}
        />
      </section>

      <section aria-labelledby="sec-consulta" className="flex flex-col gap-3">
        <h2 id="sec-consulta" className="text-lg font-semibold">
          Tela de listagem: consulta
        </h2>
        <p className="text-sm text-suave">
          Um componente só (<code>TelaDeListagem</code>) para cadastro e consulta. Esta consulta de pedidos tem filtro de seleção, de período e de alternar, selos de situação e ações por linha. Um cadastro novo, como Produtos,
          é a mesma coisa com o botão + (<code>novo</code>) e a rota do formulário.
        </p>
        <div className="h-[34rem] overflow-hidden rounded-padrao border border-borda bg-fundo">
          <TelaDeListagem
            nome="Pedidos (exemplo)"
            colunas={[
              ...COLUNAS_PEDIDOS,
              {
                id: "acoes",
                titulo: "Ações",
                alinharDireita: true,
                celula: (p) => (
                  <AcoesDaLinha>
                    <AcaoDaLinha icone={<IconeOlho />} rotulo={`Consultar ${p.numero}`} aoClicar={() => notificar({ tipo: "info", texto: `Consultar ${p.numero}` })} />
                    <AcaoDaLinha
                      icone={<IconeLapis />}
                      rotulo={`Editar ${p.numero}`}
                      indisponivelPorque={p.situacao === "entregue" ? "Pedido já entregue: não pode mais ser editado." : undefined}
                      aoClicar={() => notificar({ tipo: "info", texto: `Editar ${p.numero}` })}
                    />
                  </AcoesDaLinha>
                ),
              },
            ]}
            carregar={listarPedidos}
            idDaLinha={(p) => p.id}
            mensagemVazia={`Nenhum dos ${PEDIDOS.length} pedidos de exemplo atende aos filtros.`}
          />
        </div>
      </section>

      <section aria-labelledby="sec-api" className="flex flex-col gap-3">
        <h2 id="sec-api" className="text-lg font-semibold">
          Grid ligada à API real
        </h2>
        <p className="text-sm text-suave">Lista as empresas pelo contrato comum de listagem. Só o administrador da plataforma tem acesso (e ele não usa este módulo); os usuários do sistema veem o estado de "sem permissão".</p>
        <DataGrid
          chave="exemplo-empresas-api"
          titulo="Empresas"
          colunas={COLUNAS_EMPRESAS}
          carregar={carregarEmpresas}
          idDaLinha={(e) => e.id}
          mensagemVazia="Nenhuma empresa cadastrada."
        />
      </section>

      <section aria-labelledby="sec-seletor" className="flex flex-col gap-3">
        <h2 id="sec-seletor" className="text-lg font-semibold">
          Seletor rápido de cliente
        </h2>
        <p className="text-sm text-suave">Busca na API real (só clientes ativos). Sem resultado, oferece cadastrar na hora.</p>
        <div className="max-w-md">
          <SeletorDeCliente valor={clienteEscolhido} aoEscolher={setClienteEscolhido} permitirCadastro />
        </div>
      </section>

      <section aria-labelledby="sec-form" className="flex flex-col gap-3">
        <h2 id="sec-form" className="text-lg font-semibold">
          Formulário
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={somenteLeitura} onChange={(e) => setSomenteLeitura(e.target.checked)} />
          Modo somente leitura (consulta)
        </label>
        <FormularioPadrao
          titulo="Produto de exemplo"
          schema={esquema}
          valoresIniciais={{ nome: "", preco: 0, quantidades: {} }}
          somenteLeitura={somenteLeitura}
          aoSalvar={async (valores) => {
            await new Promise((r) => setTimeout(r, 400));
            if (valores.nome.toLowerCase() === "duplicado") {
              return { ok: false, campos: { nome: "Já existe um produto com este nome." } };
            }
            return { ok: true };
          }}
        >
          {(form) => (
            <>
              <CampoTexto controle={form.control} nome="nome" rotulo="Nome" ajuda='Digite "duplicado" para ver um erro vindo do servidor.' />
              <CampoValor controle={form.control} nome="preco" rotulo="Preço de venda" ajuda="Digite o valor; a vírgula separa os centavos (100,50)." />
              <CampoQuantidades controle={form.control} nome="quantidades" rotulo="Quantidade inicial" tamanhos={TAMANHOS} desabilitados={["GG"]} />
            </>
          )}
        </FormularioPadrao>
      </section>

      <section aria-labelledby="sec-estados" className="flex flex-col gap-3">
        <h2 id="sec-estados" className="text-lg font-semibold">
          Estados e avisos
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button variante="contorno" onClick={() => notificar({ tipo: "sucesso", texto: "Venda registrada." })}>
            Aviso de sucesso
          </Button>
          <Button variante="contorno" onClick={() => notificar({ tipo: "info", texto: "Sincronizando o catálogo." })}>
            Informação
          </Button>
          <Button variante="contorno" onClick={() => notificar({ tipo: "aviso", texto: "Estoque abaixo do mínimo em 3 produtos." })}>
            Aviso
          </Button>
          <Button variante="contorno" onClick={() => notificar({ tipo: "erro", texto: "Não foi possível salvar a venda." })}>
            Erro
          </Button>
          <Button motivoDesabilitado="Registre ao menos um item antes de fechar a venda.">Fechar venda</Button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Cartao className="max-w-none p-0">
            <Carregando rotulo="Carregando exemplo" linhas={3} />
          </Cartao>
          <Cartao className="max-w-none p-0">
            <EstadoVazio titulo="Nenhuma venda hoje" descricao="As vendas registradas aparecem aqui." acao={<Button variante="contorno">Nova venda</Button>} />
          </Cartao>
          <Cartao className="max-w-none p-0">
            <EstadoErro erro={classificarResposta(503, { title: "Não foi possível conectar ao servidor." })} aoTentarNovamente={() => notificar({ tipo: "info", texto: "Tentando de novo..." })} />
          </Cartao>
          <Cartao className="max-w-none p-0">
            <EstadoErro erro={classificarResposta(403)} />
          </Cartao>
          <Cartao className="max-w-none p-0">
            <EstadoErro erro={classificarResposta(500, { traceId: "00-4bf92f3577b34da6a3ce929d0e0e4736-00" })} aoTentarNovamente={() => undefined} />
          </Cartao>
        </div>
      </section>
    </div>
  );
}
