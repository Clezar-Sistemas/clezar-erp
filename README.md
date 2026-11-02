# ClezarERP

Sistema de gestão (ERP) para confecção de pijamas. Substitui o controle em papel por um só lugar para vender, controlar estoque, atender encomendas e acompanhar o dinheiro.

Feito para pequenas confecções (MEI e Simples Nacional), com poucos usuários por empresa. Uma mesma instalação atende mais de uma empresa, cada uma com seus próprios dados, sem misturar nada.

## O que o sistema cobre

- **Cadastros:** clientes, revendedores e fornecedores.
- **Produtos e estoque:** saldo e preço por tamanho, com histórico de toda entrada e saída. Cada empresa decide se aceita vender sem saldo.
- **Vendas:** balcão, WhatsApp, encomendas e fichas, com vários pagamentos (cartão, dinheiro e PIX) e desconto.
- **Encomendas:** acompanha o que foi pedido, fabricado e entregue, com alerta de prazo.
- **Fichas de revendedor (consignação):** controla o que foi levado, vendido e devolvido, com acerto parcial ou total.
- **Financeiro:** contas a receber e a pagar, taxa de cartão por parcela e conciliação com o extrato do banco.

Parte disso ainda está em construção. O escopo funcional completo está em [docs/domain-brief.md](docs/domain-brief.md).

## Como se usa

Aplicativo de computador para Windows e macOS, que conversa com um servidor na própria empresa. Um app para iPhone está nos planos.

## Para quem desenvolve

Como rodar, testar e contribuir: [README.dev.md](README.dev.md).
