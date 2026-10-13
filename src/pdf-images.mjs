import UPNGModule from '@pdf-lib/upng';
const UPNG = UPNGModule.default || UPNGModule;

// Keep the original PNG untouched. Only bleed samples are cropped, never scaled
// or quantized; two guard pixels preserve interpolation at the clipping edge.
export async function embedCardImage(doc, bytes, withBleed) {
  const image = await doc.embedPng(bytes);
  if (!withBleed) return { image };
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const png = { width: image.width, height: image.height };
  let rgba;
  const patches = new Map();
  return {
    image,
    async patch(s, rotation) {
      const u = rotation ? 1 - s.x - s.width : s.x;
      const v = rotation ? 1 - s.y - s.height : s.y;
      const x = Math.max(0, Math.floor(u * png.width) - 2);
      const y = Math.max(0, Math.floor(v * png.height) - 2);
      const w = Math.min(png.width, Math.ceil((u + s.width) * png.width) + 2) - x;
      const h = Math.min(png.height, Math.ceil((v + s.height) * png.height) + 2) - y;
      const key = `${x},${y},${w},${h}`;
      if (!patches.has(key)) {
        if (!rgba) rgba = new Uint8Array(UPNG.toRGBA8(UPNG.decode(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)))[0]);
        const crop = new Uint8Array(w * h * 4);
        for (let row = 0; row < h; row++) {
          const start = ((y + row) * png.width + x) * 4;
          crop.set(rgba.subarray(start, start + w * 4), row * w * 4);
        }
        const encoded = UPNG.encode([crop.buffer], w, h, 0);
        patches.set(key, { image: await doc.embedPng(encoded), u: x / png.width, v: y / png.height, width: w / png.width, height: h / png.height });
        if (patches.size >= 8) rgba = undefined;
      }
      return patches.get(key);
    },
  };
}
