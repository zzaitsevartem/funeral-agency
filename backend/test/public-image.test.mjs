import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { normalizePublicImage } from "../dist/src/public-image.js";

test("public images keep their format while stripping metadata", async () => {
  for (const format of ["jpeg", "png", "webp", "gif"]) {
    const source = await sharp({ create: { width: 3, height: 2, channels: 3, background: "red" } })
      .toFormat(format).withMetadata({ orientation: 6 }).toBuffer();
    const result = await normalizePublicImage(source, format);
    const metadata = await sharp(result).metadata();
    assert.equal(metadata.format, format);
    assert.equal(metadata.exif, undefined);
    assert.equal(metadata.icc, undefined);
    assert.equal(metadata.xmp, undefined);
    assert.equal(metadata.orientation, undefined);
    if (format !== "gif") assert.deepEqual([metadata.width, metadata.height], [2, 3]);
    await assert.rejects(normalizePublicImage(source, format === "jpeg" ? "png" : "jpeg"));
  }
});

test("animated GIF and WebP retain their frames", async () => {
  for (const format of ["gif", "webp"]) {
    const pixels = Buffer.alloc(2 * 4 * 3);
    pixels.fill(255, 0, 2 * 2 * 3);
    const source = await sharp(pixels, { raw: { width: 2, height: 4, channels: 3, pageHeight: 2 } })
      .toFormat(format, { delay: [100, 200], loop: 0 }).toBuffer();
    const result = await normalizePublicImage(source, format);
    const metadata = await sharp(result, { animated: true }).metadata();
    assert.equal(metadata.pages, 2);
    assert.deepEqual(metadata.delay, [100, 200]);
    assert.equal(metadata.loop, 0);
  }
});

test("invalid and oversized inputs are rejected", async () => {
  const wide = await sharp({ create: { width: 8193, height: 1, channels: 3, background: "red" } }).png().toBuffer();
  await assert.rejects(normalizePublicImage(wide, "png"));
  await assert.rejects(normalizePublicImage(Buffer.from("invalid image"), "png"));
  await assert.rejects(normalizePublicImage(Buffer.alloc(8 * 1024 * 1024 + 1), "png"));
});

// Two 2×2 frames (red, blue), with acTL, fcTL, IDAT and fdAT chunks.
test("animated PNG is rejected instead of losing frames", async () => {
  const apng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACGFjVEwAAAACAAAAAPONk3AAAAAaZmNUTAAAAAAAAAACAAAAAgAAAAAAAAAAAAEACgAA6FTcAAAAABNJREFUCJlj+M/A8J8BjP8zMAAAH+4D/akvwOIAAAAaZmNUTAAAAAEAAAACAAAAAgAAAAAAAAAAAAEACgAAcyc21AAAABNmZEFUAAAAAgiZY2Bg+A9GYAoAF/YD/TOH3G4AAAAASUVORK5CYII=", "base64");
  assert.equal((await sharp(apng, { animated: true }).metadata()).format, "png");
  await assert.rejects(normalizePublicImage(apng, "png"), /Animated PNG/);
});
