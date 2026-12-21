using Facets.Core.Participants.DTOs;

namespace Facets.Core.Participants.Interfaces;

/// <summary>Sends the "registration received, pay at the counter" email when a visitor registers with Pay at Event.</summary>
public interface IPayAtEventNotifier
{
    /// <summary>Best effort: a failure is logged and never stops the registration.</summary>
    Task Send(CreatePendingCheckoutDto model, Guid visitorId, CancellationToken token);
}
