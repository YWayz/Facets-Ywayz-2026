using Xunit;
using Facets.SharedKernal.Helpers;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats.Jpeg;
using SixLabors.ImageSharp.Formats.Png;
using SixLabors.ImageSharp.PixelFormats;

namespace Facets.Infrastructure.Tests;

public class ImageHelperTests
{
    private static MemoryStream Picture(int width, int height, bool png)
    {
        using var image = new Image<Rgba32>(width, height, new Rgba32(180, 120, 60));
        var ms = new MemoryStream();

        if (png) image.Save(ms, new PngEncoder()); else image.Save(ms, new JpegEncoder());

        ms.Position = 0;
        return ms;
    }

    [Theory]
    [InlineData(4000, 3000, false)]
    [InlineData(3000, 4000, false)]
    [InlineData(4000, 3000, true)]
    public void A_large_picture_is_scaled_down_and_keeps_its_format(int width, int height, bool png)
    {
        using var result = ImageHelper.CompressImage(Picture(width, height, png));

        var info = Image.Identify(result);

        Assert.True(info.Width <= ImageHelper.StoredPictureMaxSide && info.Height <= ImageHelper.StoredPictureMaxSide);
        Assert.Equal(width > height ? ImageHelper.StoredPictureMaxSide : (int)Math.Round(ImageHelper.StoredPictureMaxSide * (double)width / height), info.Width);
        Assert.Equal(png ? "PNG" : "JPEG", info.Metadata.DecodedImageFormat!.Name);
    }

    [Fact]
    public void A_small_picture_is_not_enlarged()
    {
        using var result = ImageHelper.CompressImage(Picture(800, 600, false));

        var info = Image.Identify(result);

        Assert.Equal(800, info.Width);
        Assert.Equal(600, info.Height);
    }
}
