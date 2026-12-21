using Ardalis.Specification;
using Facets.Core.Participants.Entities;
using Facets.Core.Payments.Entities;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.Specs;

/// <summary>Minimal view of a visitor's existing registration for an event (checkout retry handling).</summary>
internal sealed record CheckoutExistingRegistrationDto(Guid Id, RegistrationStatus Status, Guid PassCategoryId);

/// <summary>Minimal view of a registration's latest live invoice (checkout retry handling).</summary>
internal sealed record CheckoutExistingInvoiceDto(Guid Id, decimal TotalAmount, PaymentStatus PaymentStatus);

/// <summary>
/// The visitor's live (not cancelled) registration for the event, including Pending/Abandoned ones that the
/// global query filter hides. A unique index on (EventId, VisitorId) means at most one can exist.
/// </summary>
internal sealed class CheckoutExistingRegistrationSpec : Specification<VisitorRegistration, CheckoutExistingRegistrationDto>
{
    public CheckoutExistingRegistrationSpec(Guid eventId, Guid visitorId)
    {
        Query.IgnoreQueryFilters();

        Query.Where(w => w.EventId == eventId &&
                         w.VisitorId == visitorId &&
                         w.RegistrationCancelled == false &&
                         w.IsDeleted == false);

        Query.Select(w => new CheckoutExistingRegistrationDto(w.Id, w.Status, w.PassCategoryId));
    }
}

/// <summary>Loads a registration entity by id including Pending/Abandoned ones (use with asTracking: true to modify it).</summary>
internal sealed class CheckoutRegistrationEntitySpec : Specification<VisitorRegistration>
{
    public CheckoutRegistrationEntitySpec(Guid registrationId)
    {
        Query.IgnoreQueryFilters();

        Query.Where(w => w.Id == registrationId && w.IsDeleted == false);
    }
}

/// <summary>The newest non-cancelled invoice of a registration (Pending registrations are hidden by the query filter).</summary>
internal sealed class CheckoutExistingInvoiceSpec : Specification<Invoice, CheckoutExistingInvoiceDto>
{
    public CheckoutExistingInvoiceSpec(Guid registrationId)
    {
        Query.IgnoreQueryFilters();

        Query.Where(w => w.VisitorRegistrationId == registrationId &&
                         w.InvoiceCancelled == false &&
                         w.IsDeleted == false)
             .OrderByDescending(w => w.CreatedOn);

        Query.Select(w => new CheckoutExistingInvoiceDto(w.Id, w.TotalAmount, w.PaymentStatus));
    }
}
