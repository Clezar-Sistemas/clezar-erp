using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>
/// Quem paga a empresa pelas vendas no cartão (Stone, Cielo...). Cada meio de cartão aponta para a sua. Quando a operadora antecipa, as parcelas
/// que o cliente deve são <b>substituídas</b> por um título só, devido por ela (ver <see cref="Substituicao"/>). O nome é único por empresa;
/// com histórico não é excluída: é desativada.
/// </summary>
public sealed class Operadora : CadastroComNome;
