using System.Linq.Expressions;
using System.Text.Json;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Entities.Compras;
using ClezarERP.Domain.Entities.Encomendas;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Fichas;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Domain.Entities.Whatsapp;
using ClezarERP.Domain.Entities.Pessoas;
using ClezarERP.Domain.Entities.Plataforma;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

namespace ClezarERP.Infra.Data;

public class ClezarDbContext : DbContext
{
    private readonly ITenantContext _tenant;

    public ClezarDbContext(DbContextOptions<ClezarDbContext> options, ITenantContext tenant)
        : this((DbContextOptions)options, tenant)
    {
    }

    protected ClezarDbContext(DbContextOptions options, ITenantContext tenant)
        : base(options)
    {
        _tenant = tenant;
    }

    public DbSet<Empresa> Empresas => Set<Empresa>();

    public DbSet<Usuario> Usuarios => Set<Usuario>();

    public DbSet<UsuarioEmpresa> UsuariosEmpresas => Set<UsuarioEmpresa>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public DbSet<PreferenciasDoUsuario> PreferenciasDoUsuario => Set<PreferenciasDoUsuario>();

    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    public DbSet<IdempotencyRecord> IdempotencyRecords => Set<IdempotencyRecord>();

    public DbSet<SequenciaNumeracao> SequenciasNumeracao => Set<SequenciaNumeracao>();

    public DbSet<Cliente> Clientes => Set<Cliente>();

    public DbSet<Revendedor> Revendedores => Set<Revendedor>();

    public DbSet<Fornecedor> Fornecedores => Set<Fornecedor>();

    public DbSet<Marca> Marcas => Set<Marca>();

    public DbSet<Colecao> Colecoes => Set<Colecao>();

    public DbSet<Composicao> Composicoes => Set<Composicao>();

    public DbSet<Selo> Selos => Set<Selo>();

    public DbSet<ProdutoSelo> ProdutoSelos => Set<ProdutoSelo>();

    public DbSet<ClezarERP.Domain.Entities.Impressao.EspelhoDeImpressao> EspelhosDeImpressao => Set<ClezarERP.Domain.Entities.Impressao.EspelhoDeImpressao>();
    public DbSet<ClezarERP.Domain.Entities.Catalogo.ModeloDeCatalogo> ModelosDeCatalogo => Set<ClezarERP.Domain.Entities.Catalogo.ModeloDeCatalogo>();

    public DbSet<Categoria> Categorias => Set<Categoria>();

    public DbSet<Grade> Grades => Set<Grade>();

    public DbSet<Tamanho> Tamanhos => Set<Tamanho>();

    public DbSet<Produto> Produtos => Set<Produto>();

    public DbSet<Sku> Skus => Set<Sku>();

    public DbSet<ProdutoImagem> ProdutoImagens => Set<ProdutoImagem>();

    public DbSet<SaldoEstoque> Saldos => Set<SaldoEstoque>();

    public DbSet<MovimentacaoEstoque> Movimentacoes => Set<MovimentacaoEstoque>();

    public DbSet<Integracao> Integracoes => Set<Integracao>();

    public DbSet<ExecucaoDeJob> ExecucoesDeJob => Set<ExecucaoDeJob>();

    public DbSet<ContaBancaria> ContasBancarias => Set<ContaBancaria>();

    public DbSet<CategoriaFinanceira> CategoriasFinanceiras => Set<CategoriaFinanceira>();

    public DbSet<CondicaoDePagamento> CondicoesDePagamento => Set<CondicaoDePagamento>();

    public DbSet<ConfiguracaoDeVendas> ConfiguracoesDeVendas => Set<ConfiguracaoDeVendas>();

    public DbSet<NumeroDeWhatsapp> NumerosDeWhatsapp => Set<NumeroDeWhatsapp>();

    public DbSet<MensagemDeWhatsapp> MensagensDeWhatsapp => Set<MensagemDeWhatsapp>();

    public DbSet<ConversaDeWhatsapp> ConversasDeWhatsapp => Set<ConversaDeWhatsapp>();

    public DbSet<MensagemDaConversa> MensagensDasConversas => Set<MensagemDaConversa>();

    public DbSet<Encomenda> Encomendas => Set<Encomenda>();

    public DbSet<ItemDeEncomenda> ItensDeEncomenda => Set<ItemDeEncomenda>();

    public DbSet<Ficha> Fichas => Set<Ficha>();

    public DbSet<ItemDeFicha> ItensDeFicha => Set<ItemDeFicha>();

    public DbSet<AcertoDeFicha> AcertosDeFicha => Set<AcertoDeFicha>();

    public DbSet<ItemDeAcerto> ItensDeAcerto => Set<ItemDeAcerto>();

    public DbSet<Venda> Vendas => Set<Venda>();

    public DbSet<DevolucaoDeVenda> DevolucoesDeVenda => Set<DevolucaoDeVenda>();

    public DbSet<ItemDeVenda> ItensDeVenda => Set<ItemDeVenda>();

    public DbSet<Compra> Compras => Set<Compra>();

    public DbSet<ItemDeCompra> ItensDeCompra => Set<ItemDeCompra>();

    public DbSet<MeioDePagamento> MeiosDePagamento => Set<MeioDePagamento>();

    public DbSet<TaxaDeCartao> TaxasDeCartao => Set<TaxaDeCartao>();

    public DbSet<Operadora> Operadoras => Set<Operadora>();

    public DbSet<Substituicao> Substituicoes => Set<Substituicao>();

    public DbSet<ContaReceber> ContasAReceber => Set<ContaReceber>();

    public DbSet<ContaPagar> ContasAPagar => Set<ContaPagar>();

    public DbSet<BaixaDeReceber> BaixasDeReceber => Set<BaixaDeReceber>();

    public DbSet<BaixaDePagar> BaixasDePagar => Set<BaixaDePagar>();

    public DbSet<LancamentoDeConta> LancamentosDeConta => Set<LancamentoDeConta>();

    public DbSet<ContaRecorrente> ContasRecorrentes => Set<ContaRecorrente>();

    public DbSet<ExtratoImportado> ExtratosImportados => Set<ExtratoImportado>();

    public DbSet<TransacaoBancaria> TransacoesBancarias => Set<TransacaoBancaria>();

    public DbSet<ConciliacaoDeBaixa> ConciliacoesDeBaixa => Set<ConciliacaoDeBaixa>();

    /// <summary>Empresa da sessão, usada pelo filtro global. Sem empresa, o filtro não retorna nada.</summary>
    internal Guid? EmpresaAtual => _tenant.EmpresaId;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        // Busca sem acento nas listagens (ver MapaDeListagem).
        modelBuilder.HasPostgresExtension("unaccent");

        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ClezarDbContext).Assembly);

        foreach (var entity in modelBuilder.Model.GetEntityTypes().ToList())
        {
            var tipo = entity.ClrType;

            // Concorrência otimista em toda entidade: Version vira xmin no Postgres.
            if (typeof(EntidadeBase).IsAssignableFrom(tipo))
            {
                modelBuilder.Entity(tipo).Property(nameof(EntidadeBase.Version)).IsRowVersion();
            }

            // Filtro global de tenant em toda entidade de negócio.
            if (typeof(EntidadeTenant).IsAssignableFrom(tipo))
            {
                modelBuilder.Entity(tipo).HasQueryFilter(FiltroDeEmpresa(tipo));

                // Documento numerado: o banco impede dois documentos com o mesmo número na mesma empresa.
                if (typeof(IEntidadeNumerada).IsAssignableFrom(tipo))
                {
                    // As parcelas de um lançamento dividem o número do título.
                    string[] colunas = typeof(Titulo).IsAssignableFrom(tipo)
                        ? [nameof(EntidadeTenant.EmpresaId), nameof(IEntidadeNumerada.Numero), nameof(Titulo.Parcela)]
                        : [nameof(EntidadeTenant.EmpresaId), nameof(IEntidadeNumerada.Numero)];
                    modelBuilder.Entity(tipo).HasIndex(colunas).IsUnique();
                }
            }
        }
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        AplicarRegrasDeGravacao();
        return base.SaveChangesAsync(cancellationToken);
    }

    public override int SaveChanges()
    {
        AplicarRegrasDeGravacao();
        return base.SaveChanges();
    }

    private LambdaExpression FiltroDeEmpresa(Type tipo)
    {
        var e = Expression.Parameter(tipo, "e");
        var empresaDaEntidade = Expression.Convert(Expression.Property(e, nameof(EntidadeTenant.EmpresaId)), typeof(Guid?));
        var empresaAtual = Expression.Property(Expression.Constant(this), nameof(EmpresaAtual));
        var igual = Expression.Equal(empresaDaEntidade, empresaAtual);
        // Se não há empresa na sessão, empresaAtual é nula e a igualdade nunca é verdadeira.
        var temEmpresa = Expression.NotEqual(empresaAtual, Expression.Constant(null, typeof(Guid?)));
        return Expression.Lambda(Expression.AndAlso(temEmpresa, igual), e);
    }

    private void AplicarRegrasDeGravacao()
    {
        var agora = DateTime.UtcNow;

        foreach (var entry in ChangeTracker.Entries<EntidadeBase>())
        {
            if (entry.State == EntityState.Modified)
            {
                entry.Entity.AtualizadoEm = agora;
            }
        }

        foreach (var entry in ChangeTracker.Entries<EntidadeTenant>()
                     .Where(e => e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            var empresa = EmpresaAtual
                ?? throw new InvalidOperationException("Gravação de dado de empresa sem empresa na sessão.");

            if (entry.State == EntityState.Added && entry.Entity.EmpresaId == Guid.Empty)
            {
                entry.Entity.EmpresaId = empresa;
            }

            var original = entry.State == EntityState.Added ? entry.Entity.EmpresaId : entry.OriginalValues.GetValue<Guid>(nameof(EntidadeTenant.EmpresaId));
            if (entry.Entity.EmpresaId != empresa || original != empresa)
            {
                throw new InvalidOperationException("Gravação de dado de outra empresa é proibida.");
            }
        }

        GerarAuditoria(agora);
    }

    private static readonly HashSet<Type> TiposNaoAuditados = [typeof(AuditLog), typeof(RefreshToken), typeof(PreferenciasDoUsuario), typeof(IdempotencyRecord), typeof(Integracao), typeof(ExecucaoDeJob),
        // O que se conversa no WhatsApp não vai para a auditoria: é volume alto e conteúdo pessoal do contato.
        typeof(ConversaDeWhatsapp), typeof(MensagemDaConversa)];

    // Nunca vão para a auditoria: segredos e metadados que mudam a cada gravação.
    private static readonly HashSet<string> CamposOmitidos =
        [nameof(EntidadeBase.Version), nameof(EntidadeBase.AtualizadoEm), nameof(Usuario.SenhaHash), nameof(RefreshToken.TokenHash),
         // Contadores de login: mudam a cada tentativa errada e já saem como eventos de segurança no log.
         nameof(Usuario.TentativasFalhas), nameof(Usuario.BloqueadoAte)];

    private void GerarAuditoria(DateTime agora)
    {
        var entradas = ChangeTracker.Entries()
            .Where(e => e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted
                        && !TiposNaoAuditados.Contains(e.Metadata.ClrType))
            .ToList();

        foreach (var entrada in entradas)
        {
            var alteracoes = ColetarAlteracoes(entrada);
            if (alteracoes.Count == 0)
            {
                continue;
            }

            var empresa = entrada.Entity is EntidadeTenant tenant ? tenant.EmpresaId : _tenant.EmpresaId;
            AuditLogs.Add(new AuditLog
            {
                EmpresaId = empresa,
                UsuarioId = _tenant.UsuarioId,
                Entidade = entrada.Metadata.ClrType.Name,
                EntidadeId = string.Join('|', entrada.Metadata.FindPrimaryKey()!.Properties
                    .Select(p => entrada.Property(p.Name).CurrentValue)),
                Acao = entrada.State switch
                {
                    EntityState.Added => "Criado",
                    EntityState.Deleted => "Excluido",
                    _ => "Alterado",
                },
                Alteracoes = JsonSerializer.Serialize(alteracoes),
                CriadoEm = agora,
            });
        }
    }

    private static Dictionary<string, object?> ColetarAlteracoes(EntityEntry entrada)
    {
        var campos = entrada.Properties.Where(p => !CamposOmitidos.Contains(p.Metadata.Name));
        var resultado = new Dictionary<string, object?>();

        foreach (var propriedade in campos)
        {
            switch (entrada.State)
            {
                case EntityState.Added:
                    resultado[propriedade.Metadata.Name] = propriedade.CurrentValue;
                    break;
                case EntityState.Deleted:
                    resultado[propriedade.Metadata.Name] = propriedade.OriginalValue;
                    break;
                default:
                    if (propriedade.IsModified && !Equals(propriedade.OriginalValue, propriedade.CurrentValue))
                    {
                        resultado[propriedade.Metadata.Name] = new { antes = propriedade.OriginalValue, depois = propriedade.CurrentValue };
                    }

                    break;
            }
        }

        return resultado;
    }
}
