using Facets.Api.DIServiceExtensions;
using Facets.Api.Middleware;
using Facets.Api.Services;
using Facets.Core;
using Facets.Core.Common;
using Facets.Core.Common.Interfaces;
using Facets.Core.Security;
using Facets.Infrastructure;
using Facets.Infrastructure.NotificationServices;
using Facets.Persistence;
using Facets.SharedKernal.Interfaces;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Serilog;
using System.Threading.RateLimiting;

var builder = WebApplication.CreateBuilder(args);
{
    builder.AddSerilogConfig();

    builder.Host.UseSerilog();

    // Pictures are limited to 5 MB each (see ImageUploadRules); a whole request, several files plus the form, to 30 MB.
    builder.WebHost.ConfigureKestrel(options =>
    {
        options.AddServerHeader = false;
        options.Limits.MaxRequestBodySize = 30 * 1024 * 1024;
    });

    var services = builder.Services;

    services.AddApplicationInsightsTelemetry();

    services.AddControllerConfig();

    services.Configure<FormOptions>(options => options.MultipartBodyLengthLimit = 30 * 1024 * 1024);

    // Behind Azure the caller's address arrives in X-Forwarded-For; the limits below are per address.
    services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        options.KnownNetworks.Clear();
        options.KnownProxies.Clear();
    });

    services.AddRateLimiter(options =>
    {
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

        static string Caller(HttpContext context) => context.Connection.RemoteIpAddress?.ToString() ?? "unknown";

        // Many people share one address at a venue or behind a mobile carrier, so these are generous: they stop a
        // script hammering the server, while per-account lock-out and per-number code limits do the fine-grained work.

        // Sign in, password reset: 30 a minute per address (account lock-out still applies on top).
        options.AddPolicy("login", context => RateLimitPartition.GetFixedWindowLimiter(Caller(context),
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));

        // Codes by SMS or email cost money and can be abused: 40 requests a minute per address (a number is also
        // limited to a few codes per window inside the OTP service).
        options.AddPolicy("otp", context => RateLimitPartition.GetFixedWindowLimiter(Caller(context),
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 40, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));

        // Registration with uploads: 60 a minute per address.
        options.AddPolicy("checkout", context => RateLimitPartition.GetFixedWindowLimiter(Caller(context),
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 60, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    });

    services.AddSwaggerConfig();

    services.AddCorsConfig();

    services.AddApplicationServices();
    services.AddInfrastructureServices(builder.Configuration);
    services.AddPersistenceServices(builder.Configuration);

    services.AddHttpContextAccessor();
    services.AddScoped<ILoggedInUserService, LoggedInUserService>();
    services.AddScoped<IApplicationContext, ApplicationContext>();
    services.TryAddScoped<IQueueService, QueueService>();
    services.AddSingleton<IHostEnvironmentInfo, HostEnvironmentInfo>();

    services.Configure<JwtConfig>(builder.Configuration.GetSection(nameof(JwtConfig)));
    services.Configure<PassTokenConfig>(builder.Configuration.GetSection(nameof(PassTokenConfig)));
    services.Configure<PassOtpConfig>(builder.Configuration.GetSection("PassOtp"));
    services.Configure<PublicSiteConfig>(builder.Configuration.GetSection("PublicSite"));
    services.Configure<Facets.Core.Kiosks.KioskSecuritySettings>(builder.Configuration.GetSection("KioskSecurity"));
    services.Configure<Facets.Core.Wallets.WalletConfig>(builder.Configuration.GetSection("Wallet"));

    services.AddIdentityConfig(builder);

    services.AddMemoryCache();

    // TODO: fix watch dog multiple auth issue
    //services.AddWatchDogConfig(builder);

    services.AddOutputCacheConfig();
    services.AddMemoryCache();
}

var app = builder.Build();

// Kiosk open mode is for development / pre-launch. Make it loud if it is left on outside Development.
if (app.Environment.IsDevelopment() is false
    && builder.Configuration.GetValue<bool>("KioskSecurity:RequireDeviceAuth") is false)
{
    app.Logger.LogWarning("KioskSecurity:RequireDeviceAuth is OFF: kiosk endpoints are in OPEN mode (no device token). "
                          + "Set KioskSecurity__RequireDeviceAuth=true before go-live.");
}

app.UseForwardedHeaders();

// Browser hardening headers on every response. The Content-Security-Policy is report-only until it has been
// watched on a real run, so a missed source shows up in the browser console instead of breaking the page.
app.Use(async (context, next) =>
{
    var headers = context.Response.Headers;

    headers["X-Content-Type-Options"] = "nosniff";
    headers["X-Frame-Options"] = "DENY";
    headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    headers["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=(), payment=()";
    headers["Content-Security-Policy-Report-Only"] =
        "default-src 'self'; img-src 'self' data: blob: https://*.blob.core.windows.net; " +
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; " +
        "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; connect-src 'self' https://*.blob.core.windows.net; " +
        "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https:";

    await next();
});

app.UseCustomExceptionHandler();

// TODO: fix watch dog multiple auth issue
//app.UseWatchDogExceptionLogger();

if (app.Environment.IsDevelopment()) { }

else
{
    app.UseHsts();
}

// The API description is for developers: it is not served outside Development unless Swagger:Enabled is set.
if (app.Environment.IsDevelopment() || builder.Configuration.GetValue<bool>("Swagger:Enabled"))
{
    app.UseSwagger();

    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/Admin/swagger.json", "Admin APIs");
        c.SwaggerEndpoint("/swagger/Public/swagger.json", "Public APIs");

        c.RoutePrefix = app.Environment.IsDevelopment() ? string.Empty : c.RoutePrefix;
        c.DocExpansion(Swashbuckle.AspNetCore.SwaggerUI.DocExpansion.None);

        if (app.Environment.IsDevelopment())
        {
            c.EnablePersistAuthorization();
        }
    });
}

app.UseHttpsRedirection();

app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers.CacheControl = "no-cache, no-store, max-age=21600, must-revalidate, private";
    }
});

// Order matters. Routing, then CORS, THEN authentication/authorization: when authentication ran first (the
// implicit default) its 401/403 answers were sent without CORS headers, so the browser reported a CORS
// error instead of "please sign in".
app.UseRouting();

app.UseCors();

app.UseRateLimiter();

app.UseAuthentication();

// Visitor (OTP) tokens may only reach the public routes, whatever an endpoint's own attributes say.
app.UseMiddleware<Facets.Api.Middleware.PublicTokenScopeMiddleware>();

app.UseAuthorization();

app.UseOutputCache();

app.MapControllers().RequireAuthorization();

// TODO: output cache does not work if watchdog is used
//app.UseWatchDog(opt =>
//{
//    opt.WatchPageUsername = builder.Configuration["WatchDog:Username"];
//    opt.WatchPagePassword = builder.Configuration["WatchDog:Password"];
//});

// An unknown address under /api is a plain 404, never the web page.
app.MapFallback("/api/{**path}", () => Results.NotFound());

app.MapFallbackToFile("index.html", new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers.CacheControl = "no-cache, no-store, max-age=21600, must-revalidate, private";
    }
});


app.Run();
