using Azure.Identity;
using Facets.Core.Common.Interfaces;
using Facets.Infrastructure.FileStorage;
using Facets.Infrastructure.NotificationServices;
using Facets.Core.Payments.Interfaces;
using Facets.Infrastructure.OnePay;
using Facets.Infrastructure.OnePay.Interfaces;
using Facets.Infrastructure.OnePay.Services;
using Facets.Infrastructure.Kiosks;
using Facets.Core.Kiosks.Interfaces;
using Facets.Infrastructure.PaymentGateways;
using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Models;
using Microsoft.Extensions.Azure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Net.Http.Headers;
using System.Net.Http.Headers;
using System.Reflection;

namespace Facets.Infrastructure;

public static class InfrastructureServiceRegistration
{
    private static readonly MediaTypeWithQualityHeaderValue mediaTypeWithQualityHeaderValue = new MediaTypeWithQualityHeaderValue("application/json");
    public static IServiceCollection AddInfrastructureServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddMediatR(opt =>
        {
            opt.RegisterServicesFromAssembly(Assembly.GetExecutingAssembly());
        });

        services.AddAzureClients(builder =>
        {
            // Add a KeyVault client
            //builder.AddSecretClient(Configuration.GetSection("KeyVault"));

            // Add a storage account client
            string? azstoragrCon = configuration.GetConnectionString("AzureStorage");

            builder.AddBlobServiceClient(azstoragrCon);
            builder.AddQueueServiceClient(azstoragrCon);

            // Use DefaultAzureCredential by default
            builder.UseCredential(new DefaultAzureCredential());

            // Set up any default settings
            //builder.ConfigureDefaults(Configuration.GetSection("AzureDefaults"));
        });

        services.TryAddScoped<IDomainEventDispatcher, DomainEventDispatcher>();
        services.AddScoped<IEmailService, EmailService>();
        services.AddScoped<IFileRespository, FileRespository>();
        services.AddSingleton<IFileUrlSigner, FileUrlSigner>();
        services.AddScoped<ISMSService, SMSService>();
        services.TryAddScoped<IOnePayService, OnePayService>();

        var OnePaySettingsConfig = configuration.GetSection(nameof(OnePaySettings));

        services.Configure<OnePaySettings>(OnePaySettingsConfig);

        OnePaySettings onepaySettings = new();

        OnePaySettingsConfig.Bind(onepaySettings);

        services.AddHttpClient<IOnePayAPIService, OnePayAPIService>((serviceProvider, httpClient) =>
        {
            httpClient.BaseAddress = new Uri(onepaySettings?.BaseURL ?? string.Empty);
            httpClient.DefaultRequestHeaders.Accept.Add(mediaTypeWithQualityHeaderValue);
            httpClient.DefaultRequestHeaders.Add(HeaderNames.Authorization, onepaySettings?.AppToken ?? string.Empty);
        });

        AddPaymentGateways(services, configuration);

        AddKioskPaymentTerminal(services, configuration);

        return services;
    }

    /// <summary>
    /// Registers the provider-agnostic kiosk card terminal. The dev <see cref="FakeKioskPaymentTerminal"/> and the real
    /// <see cref="PayableEcrKioskTerminal"/> (PAYable ECR over WebSocket) are singletons (they keep session state in memory).
    /// <see cref="IKioskPaymentTerminal"/> resolves to the one named by "KioskTerminalSettings:Provider"
    /// (Fake | PayableEcr), defaulting to the Fake terminal.
    /// </summary>
    private static void AddKioskPaymentTerminal(IServiceCollection services, IConfiguration configuration)
    {
        var kioskTerminalSettingsConfig = configuration.GetSection(nameof(KioskTerminalSettings));
        services.Configure<KioskTerminalSettings>(kioskTerminalSettingsConfig);

        KioskTerminalSettings kioskTerminalSettings = new();
        kioskTerminalSettingsConfig.Bind(kioskTerminalSettings);

        services.AddSingleton<FakeKioskPaymentTerminal>();
        services.AddSingleton<PayableEcrKioskTerminal>();

        PaymentGatewaySettings gatewaySettings = new();
        configuration.GetSection("PaymentGateway").Bind(gatewaySettings);

        services.AddSingleton<IKioskPaymentTerminal>(serviceProvider =>
        {
            if (kioskTerminalSettings.IsRealTerminal) return serviceProvider.GetRequiredService<PayableEcrKioskTerminal>();

            // The fake terminal approves every card. Outside Development it is used only when it is asked for explicitly
            // (a test copy sets PaymentGateway:AllowFake); a missing setting must not quietly turn it on.
            if (serviceProvider.GetRequiredService<IHostEnvironmentInfo>().IsDevelopment is false && gatewaySettings.AllowFake is false)
                throw new InvalidOperationException("The kiosk card terminal is not configured (KioskTerminal:Provider). The fake terminal is not allowed here.");

            return serviceProvider.GetRequiredService<FakeKioskPaymentTerminal>();
        });
    }

    /// <summary>
    /// Registers the provider-agnostic payment gateway. All three concrete implementations are
    /// registered, and <see cref="IPaymentGateway"/> resolves to the one named by
    /// "PaymentGateway:Provider" (Fake | OnePay | Payable). OnePay stays fully selectable and the
    /// legacy OnePay path is untouched.
    /// </summary>
    private static void AddPaymentGateways(IServiceCollection services, IConfiguration configuration)
    {
        // PAYable settings (placeholder) bound exactly like OnePaySettings.
        var payableSettingsConfig = configuration.GetSection(nameof(PayableSettings));
        services.Configure<PayableSettings>(payableSettingsConfig);

        PayableSettings payableSettings = new();
        payableSettingsConfig.Bind(payableSettings);

        // Typed HttpClient for PAYable, mirroring the OnePay registration. The base address is only
        // applied when configured so that the (currently unconfigured) client never throws at build.
        services.AddHttpClient<PayableGateway>((serviceProvider, httpClient) =>
        {
            if (string.IsNullOrWhiteSpace(payableSettings?.BaseURL) is false)
                httpClient.BaseAddress = new Uri(payableSettings!.BaseURL);

            httpClient.DefaultRequestHeaders.Accept.Add(mediaTypeWithQualityHeaderValue);
        });

        services.AddScoped<FakePaymentGateway>();
        services.AddScoped<OnePayGatewayAdapter>();

        // Provider selector read at registration time.
        var paymentGatewaySettingsConfig = configuration.GetSection("PaymentGateway");
        services.Configure<PaymentGatewaySettings>(paymentGatewaySettingsConfig);

        PaymentGatewaySettings paymentGatewaySettings = new();
        paymentGatewaySettingsConfig.Bind(paymentGatewaySettings);

        services.AddScoped<IPaymentGateway>(serviceProvider => paymentGatewaySettings.Provider switch
        {
            "OnePay" => serviceProvider.GetRequiredService<OnePayGatewayAdapter>(),
            "Payable" => serviceProvider.GetRequiredService<PayableGateway>(),
            _ => serviceProvider.GetRequiredService<FakePaymentGateway>()
        });
    }
}
