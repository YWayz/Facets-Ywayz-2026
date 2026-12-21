
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats.Jpeg;
using SixLabors.ImageSharp.Formats.Png;
using SixLabors.ImageSharp.Processing;

namespace Facets.SharedKernal.Helpers;

public static class ImageHelper
{
    /// <summary>A sharp photo for the printed pass: cropped (not stretched) to the portrait shape of the photo box, as a data URL.</summary>
    public static string GetPassPhotoAsDataUrl(Stream inputStream, int width = 300, int height = 400)
    {
        using var image = Image.Load(inputStream);
        image.Mutate(x => x.Resize(new ResizeOptions { Size = new Size(width, height), Mode = ResizeMode.Crop }));

        using var outStream = new MemoryStream();
        image.Save(outStream, new PngEncoder());

        return "data:image/png;base64," + Convert.ToBase64String(outStream.ToArray());
    }

    public static string GetThumbnailAsBase64(Stream inputStream)
    {
        var outStream = new MemoryStream();
        var image = Image.Load(inputStream);
        image.Mutate(x => x.Resize(150, 200));

        image.Save(outStream, image.Metadata.DecodedImageFormat!);
        image.Dispose();

        byte[] imageBytes = outStream.ToArray();
        var imageDataUrl = $"data:{image.Metadata.DecodedImageFormat!.DefaultMimeType};base64," + Convert.ToBase64String(imageBytes);
        return imageDataUrl;
    }

    /// <summary>The longest side kept for a stored document or photo. Enough to read an ID and to make the pass photo; a phone's full size is not needed.</summary>
    public const int StoredPictureMaxSide = 1600;

    /// <summary>
    /// Makes an uploaded picture small enough to store quickly: no side longer than <see cref="StoredPictureMaxSide"/>, a JPEG stays a JPEG
    /// (quality 85) and a PNG stays a PNG. The earlier version re-encoded every phone photo at full size as a 256-colour PNG, which kept the
    /// server's one CPU at 100% for minutes per registration.
    /// </summary>
    public static Stream CompressImage(Stream inputStream)
    {
        var outStream = new MemoryStream();

        using var image = Image.Load(inputStream);

        bool isPng = image.Metadata.DecodedImageFormat is PngFormat;

        if (image.Width > StoredPictureMaxSide || image.Height > StoredPictureMaxSide)
            image.Mutate(x => x.Resize(new ResizeOptions { Size = new Size(StoredPictureMaxSide, StoredPictureMaxSide), Mode = ResizeMode.Max }));

        if (isPng) image.Save(outStream, new PngEncoder { CompressionLevel = PngCompressionLevel.BestSpeed });
        else image.Save(outStream, new JpegEncoder { Quality = 85 });

        outStream.Position = 0;
        return outStream;
    }
}
