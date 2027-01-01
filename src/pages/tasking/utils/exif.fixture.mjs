// Test fixture: wraps fake EXIF tags round a JPEG, for exif.test.js and the
// lad-docs demos. Not used by the extension.
//
// tags: { ifd0: [[tag, type, value]], exif: [...], gps: [...] }
//   type 1 BYTE, 2 ASCII (string), 3 SHORT, 4 LONG, 5 RATIONAL (number, [n, d] pair
//   via {n, d}, or an array of either), 7 UNDEFINED (string of bytes).

const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 };

function encode(type, value) {
  if (type === 2) return { count: value.length + 1, write: (v, o) => { [...value].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); v.setUint8(o + value.length, 0); } };
  if (type === 7) return { count: value.length, write: (v, o) => [...value].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))) };
  const list = Array.isArray(value) ? value : [value];
  return {
    count: list.length,
    write: (v, o, le) => list.forEach((x, i) => {
      if (type === 1) v.setUint8(o + i, x);
      else if (type === 3) v.setUint16(o + i * 2, x, le);
      else if (type === 4) v.setUint32(o + i * 4, x, le);
      else {
        const { n, d } = typeof x === "object" ? x : { n: Math.round(x * 10000), d: 10000 };
        v.setUint32(o + i * 8, n, le);
        v.setUint32(o + i * 8 + 4, d, le);
      }
    }),
  };
}

/** The TIFF block holding `tags` (IFD0, with Exif and GPS sub-IFDs). */
export function tiffBlock(tags, { little = true } = {}) {
  const buf = new ArrayBuffer(65536);
  const v = new DataView(buf);
  v.setUint16(0, little ? 0x4949 : 0x4d4d);
  v.setUint16(2, 42, little);
  v.setUint32(4, 8, little);
  let free = 8;

  const writeIfd = (entries) => {
    const start = free;
    const sorted = [...entries].sort((a, b) => a[0] - b[0]);
    v.setUint16(start, sorted.length, little);
    free = start + 2 + sorted.length * 12 + 4;
    const fixups = {};
    sorted.forEach(([tag, type, value], i) => {
      const e = start + 2 + i * 12;
      const { count, write } = encode(type, value);
      v.setUint16(e, tag, little);
      v.setUint16(e + 2, type, little);
      v.setUint32(e + 4, count, little);
      if (SIZE[type] * count <= 4) write(v, e + 8, little);
      else {
        v.setUint32(e + 8, free, little);
        write(v, free, little);
        free += SIZE[type] * count + ((SIZE[type] * count) % 2);
      }
      fixups[tag] = e + 8;
    });
    v.setUint32(start + 2 + sorted.length * 12, 0, little);
    return fixups;
  };

  const ifd0 = [...(tags.ifd0 || [])];
  if (tags.exif?.length) ifd0.push([0x8769, 4, 0]);
  if (tags.gps?.length) ifd0.push([0x8825, 4, 0]);
  const f0 = writeIfd(ifd0);
  if (tags.exif?.length) { v.setUint32(f0[0x8769], free, little); writeIfd(tags.exif); }
  if (tags.gps?.length) { v.setUint32(f0[0x8825], free, little); writeIfd(tags.gps); }
  return new Uint8Array(buf, 0, free);
}

/** `jpeg` (bytes) with an Exif APP1 segment holding `tags` inserted after SOI. */
export function jpegWithExif(jpeg, tags, opts) {
  const tiff = tiffBlock(tags, opts);
  const src = jpeg instanceof Uint8Array ? jpeg : new Uint8Array(jpeg);
  const seg = new Uint8Array(4 + 6 + tiff.length);
  const sv = new DataView(seg.buffer);
  sv.setUint16(0, 0xffe1);
  sv.setUint16(2, 2 + 6 + tiff.length);
  seg.set([0x45, 0x78, 0x69, 0x66, 0, 0], 4); // "Exif\0\0"
  seg.set(tiff, 10);
  const out = new Uint8Array(src.length + seg.length);
  out.set(src.subarray(0, 2), 0);
  out.set(seg, 2);
  out.set(src.subarray(2), 2 + seg.length);
  return out;
}

/** Degrees as EXIF's [deg, min, sec] rationals. */
export function toDms(deg) {
  const a = Math.abs(deg);
  const d = Math.floor(a);
  const m = Math.floor((a - d) * 60);
  const s = (a - d - m / 60) * 3600;
  return [{ n: d, d: 1 }, { n: m, d: 1 }, { n: Math.round(s * 1000), d: 1000 }];
}

/** A phone-photo-like tag set taken at (lat, lng), facing `facing` degrees. */
export function phoneTags({ lat, lng, facing = 45, taken = "2026:10:15 09:12:30", offset = "+11:00", accuracy = 5 }) {
  return {
    ifd0: [
      [0x010f, 2, "Demo"], [0x0110, 2, "Demo Phone 12"], [0x0112, 3, 1],
      [0x0131, 2, "DemoOS 18.1"], [0x0132, 2, taken],
    ],
    exif: [
      [0x829a, 5, { n: 1, d: 120 }], [0x829d, 5, 1.8], [0x8827, 3, 64],
      [0x9000, 7, "0232"], [0x9003, 2, taken], [0x9004, 2, taken], [0x9011, 2, offset],
      [0x920a, 5, 6.9], [0xa002, 4, 2400], [0xa003, 4, 1600], [0xa405, 3, 26],
      [0xa434, 2, "Demo Phone 12 back camera 6.9mm f/1.8"],
    ],
    gps: [
      [0x0001, 2, lat < 0 ? "S" : "N"], [0x0002, 5, toDms(lat)],
      [0x0003, 2, lng < 0 ? "W" : "E"], [0x0004, 5, toDms(lng)],
      [0x0005, 1, 0], [0x0006, 5, 34.2],
      [0x0010, 2, "T"], [0x0011, 5, facing], [0x001f, 5, accuracy],
    ],
  };
}
