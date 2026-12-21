using Facets.Core.Participants.Interfaces;
using Facets.Core.Participants.Specs;
using Facets.Core.Passes.DTOs;
using Facets.Core.Passes.Interfaces;
using Facets.Core.Payments.Interfaces;
using Facets.Core.Payments.Specs;
using Facets.SharedKernal;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Extensions;
using Facets.SharedKernal.Responses;
using Net.Codecrete.QrCodeGenerator;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Passes.Services;

/// <summary>
/// PDF pass renderer (A3). QuestPDF is used only inside this class so the PDF engine stays swappable
/// behind <see cref="IPassDocumentService"/>. The QR encodes the registration's signed pass token.
/// QuestPDF runs under the Community license (free for organisations below the vendor revenue
/// threshold); see the checkpoint notes for approval.
/// </summary>
internal sealed class PassDocumentService : IPassDocumentService
{
    private readonly IVisitorRegistrationRepository _visitorRegistrationRepository;
    private readonly IInvoiceRepository _invoiceRepository;

    static PassDocumentService()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public PassDocumentService(IVisitorRegistrationRepository visitorRegistrationRepository,
                               IInvoiceRepository invoiceRepository)
    {
        _visitorRegistrationRepository = visitorRegistrationRepository;
        _invoiceRepository = invoiceRepository;
    }

    public async Task<ResponseResult<PassDocumentDto>> GeneratePassPdf(Guid registrationId, CancellationToken token)
    {
        var data = await _visitorRegistrationRepository
                             .GetProjectedRegistrationBySpec(new PassDocumentDataSpec(registrationId), token);

        // Only a Confirmed registration that carries an issued signed pass token can produce a pass.
        if (data is null || data.Status is not RegistrationStatus.Confirmed || string.IsNullOrWhiteSpace(data.PassToken))
            return new(new NotFoundException(nameof(registrationId), "Pass", registrationId));

        string referenceNumber = await _invoiceRepository
                                           .GetProjectedInvoiceBySpec(new PassReferenceNumberByRegistrationSpec(registrationId), token)
                                       ?? string.Empty;

        string datesText = data.EventDates.Count is 0
            ? "-"
            : string.Join(", ", data.EventDates.Select(d => d.GetLocalTime(AppConstants.SriLankaTimeZone).ToApplicationDateFormat()));

        string qrSvg = QrCode.EncodeText(data.PassToken!, QrCode.Ecc.Medium).ToSvgString(4);

        byte[] pdf = Render(data, referenceNumber, datesText, qrSvg);

        string fileName = $"pass-{registrationId}.pdf";

        return new(new PassDocumentDto(pdf, fileName, "application/pdf"));
    }

    public async Task<ResponseResult<PassViewDto>> GetPassView(Guid registrationId, CancellationToken token)
    {
        var data = await _visitorRegistrationRepository
                             .GetProjectedRegistrationBySpec(new PassDocumentDataSpec(registrationId), token);

        if (data is null || data.Status is not RegistrationStatus.Confirmed || string.IsNullOrWhiteSpace(data.PassToken))
            return new(new NotFoundException(nameof(registrationId), "Pass", registrationId));

        string referenceNumber = await _invoiceRepository
                                           .GetProjectedInvoiceBySpec(new PassReferenceNumberByRegistrationSpec(registrationId), token)
                                       ?? string.Empty;

        var dates = data.EventDates
                        .Select(d => d.GetLocalTime(AppConstants.SriLankaTimeZone).ToApplicationDateFormat())
                        .ToList();

        // What the visitor actually paid (null for a free pass), so the pass page can show a real receipt.
        decimal? amountPaid = await _invoiceRepository
                                        .GetProjectedInvoiceBySpec(new PassAmountPaidByRegistrationSpec(registrationId), token);

        return new(new PassViewDto(data.RegistrationId,
                                   data.EventName,
                                   data.VisitorFirstName,
                                   data.VisitorLastName,
                                   data.PassCategoryName,
                                   data.PassToken!,
                                   referenceNumber,
                                   dates,
                                   data.CountryName,
                                   amountPaid));
    }

    private static byte[] Render(PassDocumentDataDto data, string referenceNumber, string datesText, string qrSvg)
    {
        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A6);
                page.Margin(20);
                page.DefaultTextStyle(x => x.FontSize(11));

                page.Header()
                    .Text(data.EventName)
                    .SemiBold().FontSize(16).FontColor(Colors.Purple.Medium);

                page.Content().PaddingVertical(10).Column(column =>
                {
                    column.Spacing(6);

                    column.Item().Text($"{data.VisitorFirstName} {data.VisitorLastName}").FontSize(13).SemiBold();
                    column.Item().Text($"Pass Category: {data.PassCategoryName}");
                    column.Item().Text($"Event Dates: {datesText}");
                    column.Item().Text($"Reference No: {referenceNumber}");

                    column.Item().PaddingTop(12).AlignCenter().Width(160).Height(160).Svg(qrSvg);
                });

                page.Footer()
                    .AlignCenter()
                    .Text("Please present this pass at the entrance.")
                    .FontSize(9).FontColor(Colors.Grey.Medium);
            });
        });

        return document.GeneratePdf();
    }
}
