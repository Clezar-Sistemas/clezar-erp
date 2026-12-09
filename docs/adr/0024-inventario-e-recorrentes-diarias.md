# 0024. Inventário em lote e contas recorrentes diárias

Data: 2026-12-08. Situação: aceita.

## Contexto
Corrigir o estoque era produto por produto, e as contas recorrentes só nasciam quando alguém lembrava de gerar.

## Decisão
- **Inventário:** a tela manda, por tamanho, o contado e o saldo que mostrava. Se algum saldo mudou desde então, nada é aplicado (o ajuste apagaria a venda feita no meio). O que difere vira movimentação de ajuste, num lançamento só; o que não foi contado fica como está. Não há "sessão de inventário" gravada.
- **Recorrentes:** um serviço em segundo plano roda ao subir a API e a cada 24 horas, empresa por empresa, gerando até o mês de daqui a 15 dias. Repetir não duplica (a conta guarda o último mês gerado). Desligável com `Manutencao:ContasRecorrentes=false`. O botão "Gerar" continua valendo.
