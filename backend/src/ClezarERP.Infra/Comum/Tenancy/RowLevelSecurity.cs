namespace ClezarERP.Infra.Comum.Tenancy;

/// <summary>
/// SQL de Row Level Security. O banco só enxerga as linhas da empresa definida em
/// <c>app.empresa_id</c>; sem a variável, nenhuma linha é visível ou gravável.
/// </summary>
public static class RowLevelSecurity
{
    public const string Variavel = "app.empresa_id";

    public const string PapelDaAplicacao = "clezar_app";

    /// <summary>Habilita e força RLS na tabela, que precisa ter a coluna <c>empresa_id</c>.</summary>
    public static string Aplicar(string tabela) => $"""
        ALTER TABLE "{tabela}" ENABLE ROW LEVEL SECURITY;
        ALTER TABLE "{tabela}" FORCE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS isolamento_empresa ON "{tabela}";
        CREATE POLICY isolamento_empresa ON "{tabela}"
            USING (empresa_id = nullif(current_setting('{Variavel}', true), '')::uuid)
            WITH CHECK (empresa_id = nullif(current_setting('{Variavel}', true), '')::uuid);
        """;

    /// <summary>
    /// RLS para tabelas com <c>empresa_id</c> opcional (auditoria, idempotência): cada empresa vê só as suas linhas
    /// e a sessão sem empresa vê só as linhas de sistema (empresa nula).
    /// </summary>
    public static string AplicarEmpresaOpcional(string tabela) => $"""
        ALTER TABLE "{tabela}" ENABLE ROW LEVEL SECURITY;
        ALTER TABLE "{tabela}" FORCE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS isolamento_empresa ON "{tabela}";
        CREATE POLICY isolamento_empresa ON "{tabela}"
            USING (empresa_id IS NOT DISTINCT FROM nullif(current_setting('{Variavel}', true), '')::uuid)
            WITH CHECK (empresa_id IS NOT DISTINCT FROM nullif(current_setting('{Variavel}', true), '')::uuid);
        """;

    /// <summary>Tira da aplicação o direito de alterar ou apagar linhas (só inserir e ler).</summary>
    public static string TornarImutavel(string tabela) => $"""
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{PapelDaAplicacao}') THEN
                REVOKE UPDATE, DELETE, TRUNCATE ON "{tabela}" FROM {PapelDaAplicacao};
            END IF;
        END $$;
        """;
}
