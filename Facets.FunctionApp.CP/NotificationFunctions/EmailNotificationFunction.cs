using Facets.FunctionApp.CP.NotificationFunctions.Models;
using Facets.SharedKernal;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using MimeKit;
using MimeKit.Text;

namespace Facets.FunctionApp.CP.NotificationFunctions;

public sealed class EmailNotificationFunction
{
    private readonly ILogger _logger;

    public EmailNotificationFunction(ILoggerFactory loggerFactory)
    {
        _logger = loggerFactory.CreateLogger<EmailNotificationFunction>();
    }

    [Function(nameof(SendEmailFunc))]
    public async Task SendEmailFunc([QueueTrigger(AppConstants.QueueStorage.QueueName.EmailQueue)] EmailMessage emailMessage)
    {
        try
        {
            _logger.LogInformation($"Sending email to: {emailMessage.To} | Subject: {emailMessage.Subject}");

            // SMTP settings come from configuration (environment variables / local.settings.json),
            // never hard-coded. Host/port fall back to Gmail defaults; from-address and password are required.
            string host = Environment.GetEnvironmentVariable("Smtp_Host") ?? "smtp.gmail.com";
            int port = int.TryParse(Environment.GetEnvironmentVariable("Smtp_Port"), out var parsedPort) ? parsedPort : 587;
            string from = Environment.GetEnvironmentVariable("Smtp_From")
                          ?? throw new InvalidOperationException("Smtp_From is not configured");
            string fromPassword = Environment.GetEnvironmentVariable("Smtp_Password")
                          ?? throw new InvalidOperationException("Smtp_Password is not configured");

            MimeMessage message = new();
            message.From.Add(MailboxAddress.Parse(from));
            message.To.Add(MailboxAddress.Parse(emailMessage.To));
            if (!string.IsNullOrWhiteSpace(emailMessage.Bcc)) message.Bcc.Add(MailboxAddress.Parse(emailMessage.Bcc.Trim()));
            message.Subject = emailMessage.Subject;

            var builder = new BodyBuilder
            {
                HtmlBody = emailMessage.Body
            };

            // Add attachments. Large fixed files (logo, flyer) arrive by name and are read from the app's own folder.
            foreach (var attachment in emailMessage.Attachments)
            {
                byte[]? bytes = attachment.Content;

                if (bytes is not { Length: > 0 } && string.IsNullOrWhiteSpace(attachment.AssetName) is false)
                {
                    // Only a plain file name inside EmailTemplates/assets: never a path.
                    string assetPath = Path.Combine(AppContext.BaseDirectory, "EmailTemplates", "assets", Path.GetFileName(attachment.AssetName));

                    if (File.Exists(assetPath) is false)
                    {
                        _logger.LogError("Email asset {Asset} was not found, so it was left out of the email to {To}", attachment.AssetName, emailMessage.To);
                        continue;
                    }

                    bytes = await File.ReadAllBytesAsync(assetPath);
                }

                if (bytes is not { Length: > 0 }) continue;

                var contentType = ContentType.Parse(attachment.ContentType);

                if (string.IsNullOrWhiteSpace(attachment.ContentId))
                {
                    builder.Attachments.Add(attachment.FileName, bytes, contentType);
                }
                else
                {
                    // Shown inside the body: <img src="cid:...">
                    var inline = builder.LinkedResources.Add(attachment.FileName, bytes, contentType);
                    inline.ContentId = attachment.ContentId;
                }
            }

            message.Body = builder.ToMessageBody();

            using var client = new SmtpClient();
            await client.ConnectAsync(host, port, SecureSocketOptions.StartTls);
            await client.AuthenticateAsync(from, fromPassword);
            await client.SendAsync(message);
            await client.DisconnectAsync(true);
            _logger.LogInformation($"Sent email to: {emailMessage.To} | Subject: {emailMessage.Subject}");
        }
        catch (Exception ex)
        {
            string message = $"""
            Failed sending email to: {emailMessage.To} | Subject: {emailMessage.Subject} |
            Error Msg: {ex.InnerException?.Message ?? ex.Message}
            """;
            _logger.LogError(message);
            throw;
        }
    }
}
