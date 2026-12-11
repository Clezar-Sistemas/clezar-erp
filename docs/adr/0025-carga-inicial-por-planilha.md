# 0025. Carga inicial por planilha

Data: 2026-12-08. Situação: revogada em 2026-12-10 (a operação foi removida: não é necessária).

## Contexto
Para começar a usar o sistema é preciso trazer o que está em aberto no controle antigo; só os produtos tinham importação.

## Decisão
- Uma planilha por tipo: clientes, revendedores, contas a receber, contas a pagar, fichas abertas e encomendas não entregues. Tudo ou nada, com conferência antes.
- Cada tipo é uma classe (`ICargaDePlanilha`) que grava pelos mesmos serviços das telas, dentro da transação do `CargaInicialService`.
- Fichas: as peças entram no estoque e saem pela ficha, mantendo o saldo contado. Preço de atacado atual.
- Encomendas: o sinal entra como recebido na data do pedido; o saldo inicial das contas deve ser informado sem ele.
- Pessoas com nome já cadastrado são recusadas. Contas, fichas e encomendas não têm como ser reconhecidas: importar duas vezes duplica.
