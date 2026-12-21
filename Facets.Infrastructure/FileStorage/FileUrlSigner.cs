using Azure.Storage.Blobs;
using Azure.Storage.Sas;
using Facets.Core.Common.Interfaces;
using Facets.SharedKernal;

namespace Facets.Infrastructure.FileStorage;

internal sealed class FileUrlSigner : IFileUrlSigner
{
    // Event logos are public marketing images on the landing page; every other container holds personal data.
    private static readonly string[] PublicContainers = { AppConstants.BlobStorage.ContainerName.EventLogos };

    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(60);

    private readonly BlobServiceClient _blobServiceClient;
    private readonly string _prefix;

    public FileUrlSigner(BlobServiceClient blobServiceClient)
    {
        _blobServiceClient = blobServiceClient;
        _prefix = blobServiceClient.Uri.ToString().TrimEnd('/') + "/";
    }

    public bool IsPrivateFile(string value)
    {
        if (string.IsNullOrEmpty(value) || value.StartsWith(_prefix, StringComparison.OrdinalIgnoreCase) is false) return false;

        string rest = value[_prefix.Length..];

        string container = rest.Split('/', 2)[0];

        return PublicContainers.Contains(container, StringComparer.OrdinalIgnoreCase) is false;
    }

    public string Sign(string url)
    {
        if (IsPrivateFile(url) is false || url.Contains("sig=", StringComparison.OrdinalIgnoreCase)) return url;

        try
        {
            var parts = new BlobUriBuilder(new Uri(url));

            var blob = _blobServiceClient.GetBlobContainerClient(parts.BlobContainerName).GetBlobClient(parts.BlobName);

            return blob.CanGenerateSasUri
                ? blob.GenerateSasUri(BlobSasPermissions.Read, DateTimeOffset.UtcNow.Add(Lifetime)).ToString()
                : url;
        }
        catch (UriFormatException)
        {
            return url;
        }
    }
}
