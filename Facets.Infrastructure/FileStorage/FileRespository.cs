using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Facets.Core.Common.Dtos;
using Facets.Core.Common.Interfaces;
using Facets.SharedKernal;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Helpers;
using Facets.SharedKernal.Responses;

namespace Facets.Infrastructure.FileStorage;

internal sealed class FileRespository : IFileRespository
{
    private readonly BlobServiceClient _blobServiceClient;
    private const string ContentType = "application/octet-stream";

    public FileRespository(BlobServiceClient blobServiceClient)
    {
        _blobServiceClient = blobServiceClient;
    }

    public async Task<ResponseResult> DeleteFile(string containerName, string blobName, CancellationToken token)
    {
        var blobContainerClient = await GetContainerAsync(containerName);

        var blob = blobContainerClient.GetBlobClient(blobName);

        var response = await blob.DeleteIfExistsAsync(cancellationToken: token);

        if (response.Value is false) return new ResponseResult(new BadRequestException("DeleteFailed", $"File ({blobName}) failed to delete"));

        return new();
    }

    public async Task<ResponseResult<Stream>> DownloadAsStream(string containerName, string blobName, CancellationToken token)
    {
        // A record with no stored file, or an address that is not ours, must come back as a normal failure the caller can handle,
        // never as an exception (which the API turns into an HTTP 500 and a blank screen).
        if (string.IsNullOrWhiteSpace(blobName)) return new(new OperationFailedException("File", "No file is stored for this record"));

        if (Uri.TryCreate(blobName, UriKind.Absolute, out var address) && address.Host.Equals(_blobServiceClient.Uri.Host, StringComparison.OrdinalIgnoreCase) is false)
            return new(new OperationFailedException("File", "The stored file is on a different storage account and cannot be opened here"));

        blobName = blobName.Replace(_blobServiceClient.Uri.OriginalString, string.Empty).Replace(containerName, string.Empty);

        try
        {
            var blobContainerClient = await GetContainerAsync(containerName);

            var blob = blobContainerClient.GetBlobClient(blobName);

            var response = await blob.DownloadContentAsync(token);

            if (response.GetRawResponse().IsError) return new(new OperationFailedException("File", "Failed to load document"));

            return new(response.Value.Content.ToStream());
        }
        catch (Azure.RequestFailedException)
        {
            // Missing blob, no access, bad name: the file cannot be opened.
            return new(new OperationFailedException("File", "Failed to load document"));
        }
    }

    public async Task<ResponseResult<FileUploadedResponse>> UploadFile(Stream fileStream, string fileName, string containerName, CancellationToken cancellationToken, string? folderPath = null, string? contentType = null)
    {
        var blobContainerClient = await GetContainerAsync(containerName);

        var extension = FileHelper.GetFileExtension(fileName);

        var uniqueFileName = $"{Guid.NewGuid()}{extension}";

        BlobClient blobClient = blobContainerClient.GetBlobClient($"{folderPath}/{uniqueFileName}");

        var blobContentInfo = await blobClient.UploadAsync(fileStream, new BlobHttpHeaders
        {
            ContentType = contentType ?? ContentType
        }, cancellationToken: cancellationToken);

        if (blobContentInfo.GetRawResponse().IsError) return new(new BadRequestException("FileUpload", $"File ({fileName}) failed to upload"));

        FileUploadedResponse file = new()
        {
            BlobName = blobClient.Name,
            FileName = fileName,
            UniqueName = uniqueFileName,
            URI = blobClient.Uri.ToString(),
        };

        return new(file);
    }

    // Containers that were created public in the past are switched to private the first time they are used.
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, bool> EnsuredContainers = new();

    private async Task<BlobContainerClient> GetContainerAsync(string containerName)
    {
        var containerClient = _blobServiceClient.GetBlobContainerClient(containerName);

        // Only the event logos (shown on the public landing page) are public; ID documents, selfies and photos are private.
        var access = containerName == AppConstants.BlobStorage.ContainerName.EventLogos ? PublicAccessType.Blob : PublicAccessType.None;

        if (EnsuredContainers.ContainsKey(containerName) is false)
        {
            await containerClient.CreateIfNotExistsAsync(publicAccessType: access);

            if (access == PublicAccessType.None) await containerClient.SetAccessPolicyAsync(PublicAccessType.None);

            EnsuredContainers[containerName] = true;
        }

        return containerClient;
    }
}
