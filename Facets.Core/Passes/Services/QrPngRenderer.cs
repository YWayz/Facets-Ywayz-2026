using System.IO.Compression;
using Net.Codecrete.QrCodeGenerator;

namespace Facets.Core.Passes.Services;

/// <summary>
/// Renders a QR code as a small greyscale PNG (no imaging dependency). Used for the registration
/// email, where an SVG attachment is not previewed by Gmail/Outlook/iOS Mail but a PNG is.
/// A 1–5 day pass token (QR version ~17–21) produces a few KB, far under the 64 KB email-queue limit.
/// </summary>
internal static class QrPngRenderer
{
    private const int Border = 4; // quiet zone, in modules (QR spec minimum)

    public static byte[] Render(string content, int minPixels = 480)
    {
        var qr = QrCode.EncodeText(content, QrCode.Ecc.Medium);

        int modules = qr.Size + 2 * Border;
        int scale = Math.Max(4, minPixels / modules);
        int px = modules * scale;

        // Raw scanlines: 1 filter byte (0 = none) + px greyscale bytes per row.
        byte[] raw = new byte[(px + 1) * px];

        for (int y = 0; y < px; y++)
        {
            int rowStart = y * (px + 1);
            raw[rowStart] = 0;

            int my = y / scale - Border;

            for (int x = 0; x < px; x++)
            {
                int mx = x / scale - Border;

                bool dark = mx >= 0 && my >= 0 && mx < qr.Size && my < qr.Size && qr.GetModule(mx, my);

                raw[rowStart + 1 + x] = dark ? (byte)0x00 : (byte)0xFF;
            }
        }

        using var idat = new MemoryStream();
        using (var z = new ZLibStream(idat, CompressionLevel.SmallestSize, leaveOpen: true))
            z.Write(raw, 0, raw.Length);

        using var png = new MemoryStream();
        png.Write(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }, 0, 8);

        byte[] ihdr = new byte[13];
        WriteBigEndian(ihdr, 0, px);
        WriteBigEndian(ihdr, 4, px);
        ihdr[8] = 8;  // bit depth
        ihdr[9] = 0;  // colour type 0 = greyscale
        ihdr[10] = 0; // compression
        ihdr[11] = 0; // filter
        ihdr[12] = 0; // interlace

        WriteChunk(png, "IHDR", ihdr);
        WriteChunk(png, "IDAT", idat.ToArray());
        WriteChunk(png, "IEND", Array.Empty<byte>());

        return png.ToArray();
    }

    private static void WriteChunk(Stream stream, string type, byte[] data)
    {
        byte[] length = new byte[4];
        WriteBigEndian(length, 0, data.Length);
        stream.Write(length, 0, 4);

        byte[] typeBytes = System.Text.Encoding.ASCII.GetBytes(type);
        stream.Write(typeBytes, 0, 4);
        stream.Write(data, 0, data.Length);

        uint crc = Crc32(typeBytes, data);
        byte[] crcBytes = new byte[4];
        WriteBigEndian(crcBytes, 0, unchecked((int)crc));
        stream.Write(crcBytes, 0, 4);
    }

    private static void WriteBigEndian(byte[] buffer, int offset, int value)
    {
        buffer[offset] = (byte)(value >> 24);
        buffer[offset + 1] = (byte)(value >> 16);
        buffer[offset + 2] = (byte)(value >> 8);
        buffer[offset + 3] = (byte)value;
    }

    private static readonly uint[] CrcTable = BuildCrcTable();

    private static uint[] BuildCrcTable()
    {
        var table = new uint[256];

        for (uint n = 0; n < 256; n++)
        {
            uint c = n;
            for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320u ^ (c >> 1) : c >> 1;
            table[n] = c;
        }

        return table;
    }

    private static uint Crc32(byte[] type, byte[] data)
    {
        uint c = 0xFFFFFFFFu;

        foreach (byte b in type) c = CrcTable[(c ^ b) & 0xFF] ^ (c >> 8);
        foreach (byte b in data) c = CrcTable[(c ^ b) & 0xFF] ^ (c >> 8);

        return c ^ 0xFFFFFFFFu;
    }
}
