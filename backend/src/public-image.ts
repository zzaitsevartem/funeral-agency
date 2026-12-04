import sharp from "sharp";

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const MAX_DIMENSION = 8192;
const MAX_FRAMES = 100;

export async function normalizePublicImage(
  source: Buffer,
  format: "jpeg" | "png" | "webp" | "gif",
): Promise<Buffer> {
  if (source.length === 0 || source.length > MAX_BYTES) throw new Error("Invalid image size");
  if (format === "png") {
    // Sharp currently decodes APNG as a single frame; reject rather than lose animation.
    for (let offset = 8; offset + 12 <= source.length;) {
      const length = source.readUInt32BE(offset);
      if (length > source.length - offset - 12) break;
      if (source.toString("ascii", offset + 4, offset + 8) === "acTL") {
        throw new Error("Animated PNG (APNG) is not supported");
      }
      offset += length + 12;
    }
  }
  const image = sharp(source, { animated: true, limitInputPixels: MAX_PIXELS, failOn: "warning" });
  const metadata = await image.metadata();
  const frames = metadata.pages ?? 1;
  if (
    metadata.format !== format || !metadata.width || !metadata.height ||
    metadata.width > MAX_DIMENSION || (metadata.pageHeight ?? metadata.height) > MAX_DIMENSION ||
    frames > MAX_FRAMES || metadata.width * metadata.height > MAX_PIXELS
  ) throw new Error("Unsupported image");
  const output = await image.autoOrient().toFormat(format).toBuffer();
  if (output.length > MAX_BYTES) throw new Error("Encoded image is too large");
  return output;
}
