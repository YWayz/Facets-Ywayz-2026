using Facets.Core.Common.Interfaces;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Payments.DTOs;
using Facets.Infrastructure.PaymentGateways;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using System.Net;

namespace Facets.Api.Controllers.PublicSite;

/// <summary>
/// Public payment-gateway endpoints for the pending-registration checkout. Additive; the existing
/// <see cref="PaymentsController"/> is untouched. Both endpoints are anonymous: the callback is called
/// server-to-server by the gateway (and the dev fake gateway), and the fake-gateway page is a
/// dev-only convenience.
/// </summary>
[Route($"api/{APIConstants.APIGroup.Public}/payments")]
public sealed class PaymentGatewayController : PublicAppControllerBase
{
    private readonly IRegistrationCheckoutService _registrationCheckoutService;
    private readonly IHostEnvironmentInfo _hostEnvironmentInfo;
    private readonly PaymentGatewaySettings _gatewaySettings;

    public PaymentGatewayController(IRegistrationCheckoutService registrationCheckoutService,
                                    IHostEnvironmentInfo hostEnvironmentInfo,
                                    IOptions<PaymentGatewaySettings> gatewaySettings)
    {
        _registrationCheckoutService = registrationCheckoutService;
        _hostEnvironmentInfo = hostEnvironmentInfo;
        _gatewaySettings = gatewaySettings.Value;
    }

    private bool IsFakeGatewayActive => _gatewaySettings.IsFakeUsable(_hostEnvironmentInfo.IsDevelopment);

    /// <summary>
    /// Idempotent finaliser for the DEV fake gateway only. It has no signature check, so it returns 404
    /// unless <c>PaymentGateway:Provider</c> is Fake; a real provider must confirm payments through its
    /// own verified channel.
    /// </summary>
    [HttpPost("gateway-callback")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ResponseResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GatewayCallback([FromBody] GatewayCallbackDto model)
    {
        if (IsFakeGatewayActive is false) return NotFound();

        var response = await _registrationCheckoutService.FinaliseFromCallback(model, CancellationToken.None);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    /// <summary>
    /// DEV ONLY fake gateway page. Returns 404 outside Development. Renders Approve/Decline buttons
    /// that POST to <c>gateway-callback</c> then redirect the browser to the returnUrl.
    /// </summary>
    [HttpGet("fake-gateway")]
    [AllowAnonymous]
    [ApiExplorerSettings(IgnoreApi = true)]
    public ActionResult FakeGateway([FromQuery] Guid invoiceId, [FromQuery] string returnUrl)
    {
        if (IsFakeGatewayActive is false) return NotFound();

        string callbackUrl = $"{Request.Scheme}://{Request.Host}{Request.PathBase}/api/public/payments/gateway-callback";

        string safeInvoiceId = WebUtility.HtmlEncode(invoiceId.ToString());

        string html = $@"<!doctype html>
<html lang=""en"">
<head>
  <meta charset=""utf-8"" />
  <meta name=""viewport"" content=""width=device-width, initial-scale=1"" />
  <title>Fake Payment Gateway (DEV)</title>
</head>
<body style=""font-family: system-ui, sans-serif; max-width: 480px; margin: 48px auto; padding: 0 16px; text-align: center;"">
  <h2>Fake Payment Gateway</h2>
  <p>Development only. Invoice: <code>{safeInvoiceId}</code></p>
  <button id=""approve"" style=""padding:12px 20px;margin:8px;font-size:16px;"">Approve</button>
  <button id=""decline"" style=""padding:12px 20px;margin:8px;font-size:16px;"">Decline</button>
  <p id=""status""></p>
  <script>
    var invoiceId = {System.Text.Json.JsonSerializer.Serialize(invoiceId.ToString())};
    var returnUrl = {System.Text.Json.JsonSerializer.Serialize(returnUrl ?? string.Empty)};
    var callbackUrl = {System.Text.Json.JsonSerializer.Serialize(callbackUrl)};

    function finalise(success) {{
      document.getElementById('status').textContent = 'Processing...';
      fetch(callbackUrl, {{
        method: 'POST',
        headers: {{ 'Content-Type': 'application/json' }},
        body: JSON.stringify({{ invoiceId: invoiceId, gatewayReference: 'FAKE-' + Date.now(), success: success }})
      }}).then(function () {{
        if (returnUrl) window.location.href = success ? returnUrl : returnUrl + (returnUrl.indexOf('?') >= 0 ? '&' : '?') + 'status=failed';
        else document.getElementById('status').textContent = success ? 'Approved.' : 'Declined.';
      }}).catch(function (e) {{
        document.getElementById('status').textContent = 'Error: ' + e;
      }});
    }}

    document.getElementById('approve').addEventListener('click', function () {{ finalise(true); }});
    document.getElementById('decline').addEventListener('click', function () {{ finalise(false); }});
  </script>
</body>
</html>";

        return Content(html, "text/html");
    }
}
