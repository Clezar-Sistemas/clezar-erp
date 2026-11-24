using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using System.Threading.Channels;
using ClezarERP.Application.Whatsapp.Gateway;

namespace ClezarERP.Infra.Services.Whatsapp;

/// <summary>
/// Distribui os eventos de WhatsApp aos desktops que estão ouvindo, por empresa. Em memória: quem não está ouvindo no momento
/// não recebe depois (o estado de verdade fica no banco; o evento só avisa a tela). Um ouvinte lento perde os mais antigos.
/// </summary>
public sealed class EventosDeWhatsapp : IPublicadorDeEventosDeWhatsapp, IOuvinteDeEventosDeWhatsapp
{
    private const int CapacidadePorOuvinte = 64;

    /// <summary>Sem nenhum evento por este tempo, o ouvinte recebe um <c>ping</c>: a conexão parada não é derrubada por proxies e o desktop percebe quando ela cai.</summary>
    public static readonly TimeSpan IntervaloDoPing = TimeSpan.FromSeconds(20);

    private readonly ConcurrentDictionary<Guid, ConcurrentDictionary<Guid, Channel<EventoDeWhatsapp>>> _ouvintes = new();

    public void Publicar(Guid empresaId, EventoDeWhatsapp evento)
    {
        if (!_ouvintes.TryGetValue(empresaId, out var daEmpresa))
        {
            return;
        }

        foreach (var canal in daEmpresa.Values)
        {
            canal.Writer.TryWrite(evento);
        }
    }

    public async IAsyncEnumerable<EventoDeWhatsapp> OuvirAsync(Guid empresaId, [EnumeratorCancellation] CancellationToken ct)
    {
        var canal = Channel.CreateBounded<EventoDeWhatsapp>(new BoundedChannelOptions(CapacidadePorOuvinte)
        {
            FullMode = BoundedChannelFullMode.DropOldest,
            SingleReader = true,
        });
        var id = Guid.NewGuid();
        var daEmpresa = _ouvintes.GetOrAdd(empresaId, _ => new ConcurrentDictionary<Guid, Channel<EventoDeWhatsapp>>());
        daEmpresa[id] = canal;
        try
        {
            while (true)
            {
                EventoDeWhatsapp? proximo = null;
                using (var prazo = CancellationTokenSource.CreateLinkedTokenSource(ct))
                {
                    prazo.CancelAfter(IntervaloDoPing);
                    try
                    {
                        if (!await canal.Reader.WaitToReadAsync(prazo.Token))
                        {
                            yield break;
                        }

                        canal.Reader.TryRead(out proximo);
                    }
                    catch (OperationCanceledException) when (!ct.IsCancellationRequested)
                    {
                        proximo = new EventoDeWhatsapp("ping", Guid.Empty, null);
                    }
                }

                if (proximo is not null)
                {
                    yield return proximo;
                }
            }
        }
        finally
        {
            daEmpresa.TryRemove(id, out _);
        }
    }
}
