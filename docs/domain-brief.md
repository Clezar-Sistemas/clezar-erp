# Domain brief — ClezarERP

Levantamento do que o legado (`Clezar-Sistemas/sono-leve`) já validou em operação. É **referência funcional**, não base de código: o legado foi gerado de forma acelerada e tem problemas de segurança e UX. Regras de negócio daqui devem ser reescritas e testadas, não copiadas.

Fonte: `docs/`, `.planning/` e `Domain/` do sono-leve (leitura em 2026-10-26).

## 1. Negócio

Confecção de pijamas, duas empresas independentes (mãe e filho), mesmo processo. Hoje tudo em papel. 2–3 usuários por empresa, todos administradores. Ambas MEI/Simples.

- **Tenant = empresa.** Isolamento total: catálogo, clientes, financeiro, numeração e configurações próprios.
- Um usuário pode pertencer a mais de uma empresa (o dono do sistema precisa entrar nas duas).
- Canais de venda: balcão/PDV, WhatsApp (lançamento manual), fichas de revendedoras, encomendas.
- Pagamento principalmente em cartão (maquininha externa, sem integração), além de dinheiro e PIX. Sem crediário. Sem leitor de código de barras nem impressora no balcão.

## 2. Modelo de domínio no legado

| Entidade | Pontos relevantes |
|---|---|
| **Empresa** | Config: permitir venda sem estoque, avisar venda sem estoque, destacar tamanhos sem estoque, dias de alerta de encomenda (padrão 3), prefixos de numeração (VEN, ENC, FIC, CR, CP), mensagens de WhatsApp de encomenda parcial/concluída |
| **Usuario / UsuarioEmpresa** | N:N com empresas; admin global; troca de senha obrigatória no 1º acesso; atalhos de teclado salvos por usuário |
| **Cliente** | CPF, endereço com lat/long, saldo de crédito. Quem compra (vendas, encomendas) |
| **Revendedor** | Cadastro próprio, não é Cliente: quem leva mercadoria em ficha (consignação). Mesmos dados de contato, documento e endereço. **Ficha é de Revendedor, nunca de Cliente** |
| **Produto** | Referência/SKU, marca, tipo, subtipo, categoria, coleção, composição, preço varejo/atacado, modalidade aberto/fechado, imagens (URLs HTTPS), **saldos e preços por tamanho** |
| **MovimentacaoEstoque** | Tipo (entrada, saída, devolução, ajuste, descarte), origem (venda, ficha, acerto, cancelamentos, ajuste manual), saldo anterior/posterior, usuário |
| **Venda / ItemVenda / PagamentoVenda** | Origem balcão/encomenda/ficha, desconto por item e total, múltiplos pagamentos, status gerada/cancelada |
| **Encomenda / ItemEncomenda / PagamentoEncomenda** | Previsão de entrega; por item: solicitada, **fabricada**, **entregue**, disponível; pagamentos parciais ou totais |
| **Ficha / ItemFicha** | Enviada, vendida, devolvida, **saldo**; status aberta/parcial/finalizada/cancelada |
| **ContaReceber** | Uma conta por parcela, vinculada a venda/encomenda, manual ou não; taxa de cartão; conciliação |
| **ContaPagar** | Itens + pagamentos parciais, vinculada a fornecedor |
| **FormaPagamento / BandeiraCartao / ConfiguracaoTaxaCartao(+Parcela)** | Taxa % e fixa por forma × bandeira × nº de parcelas, com prazo de recebimento |
| **LiquidacaoRecebimento** | Lote de conciliação com crédito bancário (OFX) |
| **AuditLog, IdempotencyRecord** | Auditoria de escritas e idempotência por empresa |

## 3. Regras de negócio validadas

**Numeração:** sequencial por empresa para venda, encomenda, ficha, CR e CP; prefixo configurável e separado do número armazenado. Busca aceita número simples ou referência com prefixo (`ENC-000002`).

**Estoque**
- Saldo por tamanho; toda entrada, saída, devolução e descarte gera movimento rastreável.
- Venda sem saldo: política por empresa em três flags. A API é a autoridade final e responde conflito se não for permitido.
- Entrada rápida por teclado: `Enter` avança entre os campos de quantidade dos tamanhos.

**Encomenda**
- **Produção e entrega são estados independentes**, por item e em várias etapas (fabricada parcialmente e entregue parcialmente).
- Venda pode consolidar várias encomendas do mesmo cliente **e** itens de estoque.
- Cancelar encomenda: gerar estoque ou descartar o que já foi fabricado.
- Alertas por prazo: atrasada (vermelho) e próxima do prazo (amarelo), filtrados no backend antes da paginação.
- Pagamento cobre parte, tudo ou nada; o restante vira conta a receber com vencimento na previsão de entrega. Ao virar venda, os recebíveis são transferidos mantendo a conciliação.

**Ficha (consignação)**
- Remessa gera saldo por item e por tamanho.
- **Acerto parcial ou total:** seleciona vendidos, devolvidos e saldo mantido. O saldo mantido pode compor nova ficha com novos produtos.
- O acerto gera uma venda (origem ficha). Itens vendidos preservam a origem para que cancelamentos devolvam cada saldo ao lugar certo.

**Venda**
- Itens preservam a origem (estoque, encomenda ou ficha). Cancelar devolve ao lugar correto.
- Pagamentos múltiplos; resumo mostra bruto, taxa, líquido e previsão de recebimento.

**Financeiro**
- Cada pagamento gera uma conta por parcela. Valores e taxa são repartidos em centavos, com o resto na última parcela.
- Cartão e boleto aguardam conciliação; dinheiro e PIX são imediatos.
- Prazo de recebimento em dias úteis (sem calendário de feriados); parcelas seguintes mensais com ajuste de fim de semana.
- Conciliação por OFX: importa o extrato, seleciona crédito, contraparte e recebíveis. Referência banco+conta+FITID é única por empresa. Transação serializável contra baixas concorrentes.
- Extrato unificado de entradas e saídas, com rastreio venda ↔ título ↔ movimentos de estoque.
- Contas a pagar com itens, pagamentos parciais e status aberto/parcial/pago/atrasado/cancelado.

**Criação de produtos em lote:** grade editável, preenchida à mão ou por planilha CSV/XLSX (até 2.000 linhas, colunas `estoque_<tamanho>`), com fotos e validação total antes de gravar (ADR 0017).

## 4. Decisões do Clezar para a reconstrução

| Tema | Decisão |
|---|---|
| Plataforma | Desktop Electron (Windows e macOS); iPhone em Swift no futuro |
| Backend | ASP.NET Core 10 com Controllers, no mini PC via Docker; acesso por Tailscale |
| Tenant | Banco único, `EmpresaId` + filtro global no EF Core + **RLS no Postgres** |
| Estoque negativo | Configuração por empresa |
| Compras | Apenas registro e geração de contas a pagar; **não movimenta estoque** e sem controle de fabricação |
| Cartão | Taxa por tipo (débito, crédito à vista, crédito parcelado); **bandeira opcional**, usando a taxa média do tipo quando desconhecida |
| Fiscal | Por último; DFe.NET atrás de `IEmissorFiscal`; MEI/Simples |
| Crediário | Fora do escopo |
| Hardware de balcão | Fora do escopo; PDV orientado a busca e teclado |

## 5. O que o legado fez e deve mudar

**Modelo de dados**
- Estoque e preços por tamanho como **dicionário JSON dentro do Produto**, com `Estoque` total duplicado. Sem entidade de grade nem de SKU: dificulta consulta, índice, integridade e concorrência. **Novo:** `Grade` + `Modelo` + `Produto` (modelo × cor) + `Sku` (produto × tamanho), estoque no nível do SKU.
- Não encontrei controle de concorrência (xmin/rowversion) nas entidades. Baixa de estoque e acerto de ficha em paralelo podem corromper saldo. **Novo:** token de concorrência e operações de saldo atômicas.
- Pagamentos de venda e de encomenda são duas tabelas quase idênticas. Considerar uma só.
- Totais denormalizados em Ficha e Venda (`Enviadas`, `Vendidas`, `Pecas`) exigem recálculo manual. Preferir derivar ou proteger com invariantes testadas.
- Nomes de status e tipo de movimentação são strings soltas em português acentuado. **Novo:** enums.

**Autenticação e segurança**
- Sessão por cookie + CSRF, adequada a navegador. Para Electron e iOS o caminho é **JWT + refresh token**, guardado no Keychain/Credential Manager.
- Login via cabeçalho de identidade do Tailscale Serve com "marcador de proxy" em nginx. Funciona, mas é frágil e acopla o app à infraestrutura. **Novo:** login normal; Tailscale só como rede privada, sem autenticação por cabeçalho.
- Há 20 usos de `IgnoreQueryFilters` no servidor. Cada um precisa ser justificado ou removido; RLS passa a ser a segunda barreira.
- Segredos: apenas `.env.example` está versionado (correto), mas o `.env` local existe na raiz. Verificar histórico do Git antes de reutilizar qualquer credencial do legado e rotacionar o que tiver circulado.
- Itens de checklist para a Fundação: bloqueio por tentativas, política de senha, rate limiting por IP e usuário, autorização por política em todo controller, validação de entrada, auditoria imutável, scan de dependências e de segredos no CI, backups testados.

**UX**
- Telas de cadastro com uma tela por ação (`NovoX`, `NovaX`): 47 telas. Padronizar formulário e grid como componentes genéricos.
- Pontos bons para manter: entrada de quantidade por teclado, filtros em tempo real, grid configurável com visões salvas, ações desabilitadas com motivo explicado, valor monetário digitado como centavos, somente leitura via `?modo=visualizar`, links de origem entre venda, título e movimento.
- Definir o design system (tokens, espaçamentos, estados vazios, erros) **antes** das telas.

## 6. Mapa para as epics

| # | Epic | Cobre do legado |
|---|---|---|
| 0 | Fundação | Auth, multiempresa + RLS, usuários, auditoria, CI, deploy no mini PC, backup, shell Electron, design system |
| 1 | Cadastros | Cliente, fornecedor, catálogo (grade, modelo, produto, SKU), forma de pagamento, taxa de cartão, importação por planilha |
| 2 | Estoque | Saldos por SKU, movimentações, ajuste, política de saldo negativo |
| 3 | Vendas (PDV) | Venda de balcão e WhatsApp, descontos, pagamentos múltiplos, cancelamento, devolução, numeração |
| 4 | Financeiro | Contas a receber/pagar, parcelas, taxa de cartão, extrato, conciliação (OFX) |
| 5 | Fichas | Remessa, acerto parcial/total, nova ficha com saldo mantido |
| 6 | Encomendas | Produção e entrega por item, sinal, alertas de prazo, conversão em venda |
| 7 | Compras | Registro e contas a pagar |
| 8 | Fiscal | Emissão MEI/Simples via DFe.NET |

## 7. Perguntas em aberto

1. ~~**Revendedora = Cliente?**~~ Decidido: **não**. Revendedor é cadastro próprio (módulo Fichas); Cliente não tem marca de revendedora. Falta definir o que é só do revendedor (comissão, prazo de acerto...).
2. **Conciliação OFX:** necessária no MVP do Financeiro ou entra depois? É um item caro.
3. **Crédito do cliente** (`Cliente.Credito`): como é gerado e usado? Não encontrei documentação.
4. ~~**Modalidade do produto (aberto/fechado)**~~ Decidido: é atributo do pijama (camisa aberta/abotoada vs. fechada), flag descritiva no Produto. Ver [ADR 0007](adr/0007-catalogo-de-produtos.md).
5. ~~**Preço por tamanho**~~ Decidido: preço no Produto; por tamanho só se a operação pedir. Ver ADR 0007.
6. **Edição de venda** existe no legado (`Edição de venda`). Manter, ou só cancelar e refazer?
7. **Dados do papel:** haverá carga inicial de clientes, produtos e saldos? Se sim, entra na epic de Cadastros.
