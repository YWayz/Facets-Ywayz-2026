using Microsoft.AspNetCore.Http;
using SixLabors.ImageSharp;

namespace Facets.Core.Common.Validators;

/// <summary>
/// What an uploaded picture must look like before the server opens it. The checks run on the file's own bytes (the
/// name and the declared type are only claims), and they look at the picture's header, so a huge or damaged file is
/// refused with a clear message instead of exhausting memory or failing with a server error.
/// </summary>
public static class ImageUploadRules
{
    public const long MaxBytes = 5L * 1024 * 1024;

    public const long MaxPixels = 25_000_000;

    public const int MaxSide = 10_000;

    private static readonly string[] AllowedFormats = { "JPEG", "PNG" };

    /// <summary>Returns why the file cannot be accepted, or null when it is a usable JPG or PNG picture.</summary>
    public static string? Check(IFormFile? file)
    {
        if (file is null || file.Length == 0) return "This file is empty. Choose a JPG or PNG picture.";

        if (file.Length > MaxBytes) return $"This file is too large. The limit is {MaxBytes / (1024 * 1024)} MB.";

        try
        {
            using var stream = file.OpenReadStream();

            var info = Image.Identify(stream);

            string? format = info.Metadata.DecodedImageFormat?.Name;

            if (format is null || AllowedFormats.Contains(format, StringComparer.OrdinalIgnoreCase) is false)
                return "Only JPG or PNG pictures can be uploaded.";

            if (info.Width > MaxSide || info.Height > MaxSide || (long)info.Width * info.Height > MaxPixels)
                return "This picture is too large in size (pixels). Choose a smaller one.";

            return null;
        }
        catch (Exception ex) when (ex is UnknownImageFormatException or InvalidImageContentException or NotSupportedException or InvalidOperationException or IOException)
        {
            return "This file is not a valid JPG or PNG picture.";
        }
    }
}
