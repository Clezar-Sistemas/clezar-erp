# 0008 — Armazenamento de imagens

**Status:** aceita

## Decisão
Fotos de produto ficam no **Cloudflare R2**, não no mini PC (pouco armazenamento). O banco guarda só a chave do objeto.

- Acesso por `IArmazenamentoDeImagens`, como o fiscal no ADR 0005; o R2 pode ser trocado sem reescrever o resto.
- Chave com prefixo `empresa_id/`, mantendo o isolamento entre empresas.
- Credenciais do R2 só por configuração/segredo, nunca no repositório.
- Cada Produto tem **uma foto principal e até 4 extras**.
- O desktop redimensiona e comprime a foto antes do envio (máx. ~1600 px), para reduzir custo e tempo de upload.

## Consequências
- Ver foto exige internet, ao contrário do resto do sistema, que roda pela rede privada. Aceitável para 2–3 usuários por empresa.
- Custo: ~US$ 0,015/GB-mês, 10 GB grátis, sem cobrança por saída de dados.
