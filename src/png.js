const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function isPng(bytes) {
  return bytes.length >= 8 && SIGNATURE.every((value, index) => bytes[index] === value);
}

function* chunks(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const end = offset + 12 + length;
    if (end > bytes.length) return;
    yield { type, offset, end, data: bytes.subarray(offset + 8, offset + 8 + length) };
    offset = end;
  }
}

function iTXtKeyword(data) {
  const zero = data.indexOf(0);
  return zero > 0 ? new TextDecoder("latin1").decode(data.subarray(0, zero)) : null;
}

/** Returns a copy of `png` carrying `text` in an uncompressed iTXt chunk named `keyword`. */
export function embedText(png, keyword, text) {
  if (!isPng(png)) throw new Error("Not a PNG file");
  const encoder = new TextEncoder();
  const head = encoder.encode(keyword);
  const body = encoder.encode(text);
  // keyword \0 compression-flag compression-method language-tag \0 translated-keyword \0 text
  const data = new Uint8Array(head.length + 5 + body.length);
  data.set(head, 0);
  data.set(body, head.length + 5);

  const typeBytes = encoder.encode("iTXt");
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(typeBytes, 4);
  chunk.set(data, 8);
  const crcInput = new Uint8Array(4 + data.length);
  crcInput.set(typeBytes, 0);
  crcInput.set(data, 4);
  view.setUint32(8 + data.length, crc32(crcInput));

  const kept = [png.subarray(0, 8)];
  let iend = null;
  for (const c of chunks(png)) {
    if (c.type === "IEND") { iend = png.subarray(c.offset, c.end); break; }
    if (c.type === "iTXt" && iTXtKeyword(c.data) === keyword) continue;
    kept.push(png.subarray(c.offset, c.end));
  }
  if (!iend) throw new Error("PNG is missing its IEND chunk");
  kept.push(chunk, iend);

  const out = new Uint8Array(kept.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of kept) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Reads the uncompressed iTXt or tEXt chunk named `keyword`, or `null` when absent. */
export function readText(png, keyword) {
  if (!isPng(png)) return null;
  for (const c of chunks(png)) {
    if (c.type === "IEND") break;
    if (c.type !== "iTXt" && c.type !== "tEXt") continue;
    if (iTXtKeyword(c.data) !== keyword) continue;
    if (c.type === "tEXt") return new TextDecoder("latin1").decode(c.data.subarray(keyword.length + 1));
    const flag = c.data[keyword.length + 1];
    if (flag !== 0) continue;
    let cursor = keyword.length + 3;
    cursor = c.data.indexOf(0, cursor) + 1;
    cursor = c.data.indexOf(0, cursor) + 1;
    if (cursor <= 0) continue;
    return new TextDecoder().decode(c.data.subarray(cursor));
  }
  return null;
}
