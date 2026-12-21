using Facets.Core.Events.DTOs;
using Facets.Core.Events.Interfaces;
using Facets.Core.Passes.DTOs;
using Facets.Core.Passes.Filters;
using Facets.Core.Passes.Interfaces;
using Facets.Core.Payments.DTOs;
using Facets.Core.Payments.Interfaces;
using Facets.Core.Security.AuthPolicies;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Facets.Api.Controllers.PublicSite;

[Route($"api/{APIConstants.APIGroup.Public}/events")]
[Authorize(policy: ApplicationAuthPolicy.PublicSiteUser)]
public sealed class EventsController : PublicAppControllerBase
{
    private readonly IEventService _eventService;

    public EventsController(IEventService eventService)
    {
        _eventService = eventService;
    }

    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ResponseResult<IReadOnlyList<PublicSiteEventSummaryDto>>), StatusCodes.Status200OK)]
    public async Task<ActionResult> GetEvents([FromQuery] Paginator paginator, CancellationToken token)
    {
        var response = await _eventService.GetEventsForPublicSite(paginator, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpGet("{eventId}/pass-categories")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ResponseResult<IReadOnlyList<PassCategoryDto>>), StatusCodes.Status200OK)]
    public async Task<ActionResult> GetPassCategories([FromServices] IPassCategoryService passCategoryService, [FromRoute] Guid eventId, CancellationToken token)
    {
        // Public site: only categories a visitor may pick. Staff (team member) categories are never listed.
        ResponseResult<IReadOnlyList<PassCategoryDto>> response = await passCategoryService.GetPublicPassCategories(eventId, token);
        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    /// <summary>Pavilions (and their upcoming sessions with seats left) open to this pass type. Empty when the event has none.</summary>
    [HttpGet("{eventId}/pass-categories/{id}/pavilions")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ResponseResult<IReadOnlyList<PublicPavilionOptionDto>>), StatusCodes.Status200OK)]
    public async Task<ActionResult> GetPassCategoryPavilions([FromServices] IPublicPavilionService publicPavilionService, [FromRoute] Guid eventId, [FromRoute] Guid id, CancellationToken token)
    {
        var response = await publicPavilionService.GetOptions(eventId, id, token);
        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    /// <summary>The amount this pass would cost now (remaining event days, after discounts) - same calculation as the invoice.</summary>
    [HttpGet("{eventId}/pass-categories/{id}/quote")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ResponseResult<PriceQuoteDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetPassCategoryQuote([FromServices] IPriceQuoteService priceQuoteService, [FromRoute] Guid eventId, [FromRoute] Guid id, [FromQuery] Guid[]? days, [FromQuery] Guid[]? pavilionSessions, CancellationToken token)
    {
        var response = await priceQuoteService.GetPublicQuote(eventId, id, days, token, pavilionSessions);
        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }
}


