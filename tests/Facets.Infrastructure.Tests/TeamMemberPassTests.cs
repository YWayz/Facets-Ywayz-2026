using System.Text.Json.Nodes;
using Facets.Core.TeamMembers.Services;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats.Jpeg;
using SixLabors.ImageSharp.PixelFormats;
using Xunit;

namespace Facets.Infrastructure.Tests;

public class TeamMemberPassTests
{
    private static MemoryStream Photo(int w, int h)
    {
        using var image = new Image<Rgba32>(w, h, new Rgba32(10, 120, 200));
        var ms = new MemoryStream(); image.Save(ms, new JpegEncoder()); ms.Position = 0; return ms;
    }

    private const string Template = """
        {"version":"5.4.0","objects":[
          {"type":"image","left":10,"top":144,"width":150,"height":200,"scaleX":1,"scaleY":1,"src":"https://exhibition.facetssrilanka.com/assets/images/user-profile.png"},
          {"type":"image","left":178,"top":305,"width":100,"height":100,"scaleX":1.4,"scaleY":1.4,"src":"https://exhibition.facetssrilanka.com/assets/images/qr-code.png"},
          {"type":"text","left":0,"top":0,"width":10,"height":10,"text":"JANE"}]}
        """;

    [Fact]
    public void The_photo_replaces_the_placeholder_whatever_address_the_template_was_designed_on_and_keeps_its_shape_on_the_pass()
    {
        string result = TeamMemberEventService.PutPhotoOnPass(Template, Photo(1200, 900));

        var objects = JsonNode.Parse(result)!["objects"]!.AsArray();
        var photo = objects[0]!.AsObject();

        Assert.StartsWith("data:image/png;base64,", (string)photo["src"]!);
        // shown size is unchanged (150 x 200), at twice the sharpness
        Assert.Equal(150d, (int)photo["width"]! * (double)photo["scaleX"]!, 3);
        Assert.Equal(200d, (int)photo["height"]! * (double)photo["scaleY"]!, 3);
        Assert.Equal(300, (int)photo["width"]!);
        // the QR placeholder and the text are untouched
        Assert.EndsWith("qr-code.png", (string)objects[1]!["src"]!);
        Assert.Equal("JANE", (string)objects[2]!["text"]!);
    }

    [Fact]
    public void A_template_that_is_not_readable_or_a_photo_that_is_not_a_picture_leaves_the_pass_as_it_was()
    {
        Assert.Equal("not json", TeamMemberEventService.PutPhotoOnPass("not json", Photo(10, 10)));
        Assert.Contains("user-profile.png", TeamMemberEventService.PutPhotoOnPass(Template, new MemoryStream(new byte[] { 1, 2, 3 })));
    }
}
