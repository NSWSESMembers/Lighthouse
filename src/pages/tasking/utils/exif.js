// A small EXIF reader for incident photos (JPEG): the main image's tags
// (IFD0), the camera's (Exif IFD) and the GPS ones, plus a readable summary
// for the photo viewer. No thumbnail (IFD1), maker notes or XMP.

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };

const EXIF_IFD = 0x8769;
const GPS_IFD = 0x8825;
const INTEROP_IFD = 0xa005;
const MAKER_NOTE = 0x927c;

/** Tag names, by IFD, for the ones worth naming. */
const NAMES = {
  ifd0: {
    0x010e: "ImageDescription", 0x010f: "Make", 0x0110: "Model", 0x0112: "Orientation",
    0x011a: "XResolution", 0x011b: "YResolution", 0x0128: "ResolutionUnit", 0x0131: "Software",
    0x0132: "DateTime", 0x013b: "Artist", 0x013c: "HostComputer", 0x0213: "YCbCrPositioning",
    0x8298: "Copyright", 0x0100: "ImageWidth", 0x0101: "ImageLength",
  },
  exif: {
    0x829a: "ExposureTime", 0x829d: "FNumber", 0x8822: "ExposureProgram", 0x8827: "ISO",
    0x9000: "ExifVersion", 0x9003: "DateTimeOriginal", 0x9004: "DateTimeDigitized",
    0x9010: "OffsetTime", 0x9011: "OffsetTimeOriginal", 0x9012: "OffsetTimeDigitized",
    0x9101: "ComponentsConfiguration", 0x9201: "ShutterSpeedValue", 0x9202: "ApertureValue",
    0x9203: "BrightnessValue", 0x9204: "ExposureBiasValue", 0x9205: "MaxApertureValue",
    0x9207: "MeteringMode", 0x9209: "Flash", 0x920a: "FocalLength", 0x9214: "SubjectArea",
    0x9290: "SubSecTime", 0x9291: "SubSecTimeOriginal", 0x9292: "SubSecTimeDigitized",
    0xa000: "FlashpixVersion", 0xa001: "ColorSpace", 0xa002: "PixelXDimension",
    0xa003: "PixelYDimension", 0xa217: "SensingMethod", 0xa301: "SceneType",
    0xa402: "ExposureMode", 0xa403: "WhiteBalance", 0xa404: "DigitalZoomRatio",
    0xa405: "FocalLengthIn35mmFilm", 0xa406: "SceneCaptureType", 0xa420: "ImageUniqueID",
    0xa430: "CameraOwnerName", 0xa431: "BodySerialNumber", 0xa432: "LensSpecification",
    0xa433: "LensMake", 0xa434: "LensModel", 0xa435: "LensSerialNumber",
  },
  gps: {
    0x0000: "GPSVersionID", 0x0001: "GPSLatitudeRef", 0x0002: "GPSLatitude",
    0x0003: "GPSLongitudeRef", 0x0004: "GPSLongitude", 0x0005: "GPSAltitudeRef",
    0x0006: "GPSAltitude", 0x0007: "GPSTimeStamp", 0x000c: "GPSSpeedRef", 0x000d: "GPSSpeed",
    0x000e: "GPSTrackRef", 0x000f: "GPSTrack", 0x0010: "GPSImgDirectionRef",
    0x0011: "GPSImgDirection", 0x0012: "GPSMapDatum", 0x0017: "GPSDestBearingRef",
    0x0018: "GPSDestBearing", 0x001d: "GPSDateStamp", 0x001f: "GPSHPositioningError",
  },
};

const tagName = (ifd, tag) => NAMES[ifd][tag] || `0x${tag.toString(16).padStart(4, "0")}`;

/** The TIFF block inside the JPEG's Exif APP1 segment: { view, start }, or null. */
function findTiff(view) {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return null; // pixel data: no EXIF before it
    const len = view.getUint16(offset + 2);
    if (marker === 0xffe1 && offset + 10 <= view.byteLength && view.getUint32(offset + 4) === 0x45786966) { // "Exif"
      return offset + 10;
    }
    offset += 2 + len;
  }
  return null;
}

function readValue(view, type, count, at, little) {
  const one = (o) => {
    switch (type) {
      case 1: case 7: return view.getUint8(o);
      case 6: return view.getInt8(o);
      case 3: return view.getUint16(o, little);
      case 8: return view.getInt16(o, little);
      case 4: return view.getUint32(o, little);
      case 9: return view.getInt32(o, little);
      case 5: { const d = view.getUint32(o + 4, little); return d ? view.getUint32(o, little) / d : 0; }
      case 10: { const d = view.getInt32(o + 4, little); return d ? view.getInt32(o, little) / d : 0; }
      case 11: return view.getFloat32(o, little);
      case 12: return view.getFloat64(o, little);
      default: return null;
    }
  };
  if (type === 2) {
    let s = "";
    for (let i = 0; i < count; i++) {
      const c = view.getUint8(at + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s.trim();
  }
  const size = TYPE_SIZE[type];
  if (type === 7 && count > 4) {
    // Undefined bytes: versions ("0232") are ASCII; anything else is opaque.
    const bytes = Array.from({ length: Math.min(count, 64) }, (_, i) => view.getUint8(at + i));
    return bytes.every((b) => b >= 0x20 && b < 0x7f) ? String.fromCharCode(...bytes) : `(${count} bytes)`;
  }
  if (type === 7) {
    const bytes = Array.from({ length: count }, (_, i) => view.getUint8(at + i));
    return bytes.every((b) => b >= 0x30 && b <= 0x39) ? String.fromCharCode(...bytes) : bytes;
  }
  if (count === 1) return one(at);
  return Array.from({ length: Math.min(count, 64) }, (_, i) => one(at + i * size));
}

function readIfd(view, tiff, dir, little, ifd, out, seen) {
  if (dir <= 0 || tiff + dir + 2 > view.byteLength || seen.has(dir)) return {};
  seen.add(dir);
  const pointers = {};
  const start = tiff + dir;
  const entries = view.getUint16(start, little);
  for (let i = 0; i < entries; i++) {
    const e = start + 2 + i * 12;
    if (e + 12 > view.byteLength) break;
    const tag = view.getUint16(e, little);
    const type = view.getUint16(e + 2, little);
    const count = view.getUint32(e + 4, little);
    const size = TYPE_SIZE[type];
    if (!size) continue;
    if (tag === EXIF_IFD || tag === GPS_IFD || tag === INTEROP_IFD) {
      pointers[tag] = view.getUint32(e + 8, little);
      continue;
    }
    if (tag === MAKER_NOTE) continue;
    const bytes = size * count;
    const at = bytes > 4 ? tiff + view.getUint32(e + 8, little) : e + 8;
    if (at + bytes > view.byteLength) continue;
    out[ifd][tagName(ifd, tag)] = readValue(view, type, count, at, little);
  }
  return pointers;
}

/**
 * The photo's EXIF tags as { ifd0, exif, gps }, each { TagName: value },
 * or null when it has none. Rationals come back as numbers; byte arrays
 * that aren't text as `(n bytes)`.
 *
 * @param {ArrayBuffer} buffer  the JPEG's bytes
 */
export function readExif(buffer) {
  try {
    const view = new DataView(buffer);
    const tiff = findTiff(view);
    if (tiff == null) return null;
    const order = view.getUint16(tiff);
    if (order !== 0x4949 && order !== 0x4d4d) return null;
    const little = order === 0x4949;
    const out = { ifd0: {}, exif: {}, gps: {} };
    const seen = new Set();
    const p = readIfd(view, tiff, view.getUint32(tiff + 4, little), little, "ifd0", out, seen);
    if (p[EXIF_IFD]) readIfd(view, tiff, p[EXIF_IFD], little, "exif", out, seen);
    if (p[GPS_IFD]) readIfd(view, tiff, p[GPS_IFD], little, "gps", out, seen);
    const any = Object.keys(out.ifd0).length + Object.keys(out.exif).length + Object.keys(out.gps).length;
    return any ? out : null;
  } catch (_e) {
    return null;
  }
}

// --- Summary ---------------------------------------------------------------

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compassPoint = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

function dms(v, ref) {
  const [d, m, s] = Array.isArray(v) ? v : [v, 0, 0];
  if (![d, m, s].every(Number.isFinite)) return null;
  const dec = d + m / 60 + s / 3600;
  return ref === "S" || ref === "W" ? -dec : dec;
}

/** The photo's position from its GPS tags: { lat, lng, accuracyM?, altitudeM?, facing?, facingRef? }, or null. */
export function exifPosition(exif) {
  const g = exif?.gps;
  if (!g) return null;
  const lat = dms(g.GPSLatitude, g.GPSLatitudeRef);
  const lng = dms(g.GPSLongitude, g.GPSLongitudeRef);
  if (lat == null || lng == null || (lat === 0 && lng === 0)) return null;
  const pos = { lat, lng };
  if (Number.isFinite(g.GPSHPositioningError)) pos.accuracyM = g.GPSHPositioningError;
  if (Number.isFinite(g.GPSAltitude)) pos.altitudeM = g.GPSAltitudeRef === 1 ? -g.GPSAltitude : g.GPSAltitude;
  if (Number.isFinite(g.GPSImgDirection)) {
    pos.facing = g.GPSImgDirection;
    pos.facingRef = g.GPSImgDirectionRef === "M" ? "magnetic" : "true";
  }
  return pos;
}

const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;

/** Metres and bearing (degrees from north) from a to b. */
export function distanceAndBearing(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  const metres = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  const y = Math.sin(dLng) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLng);
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return { metres, bearing };
}

const distanceText = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);

/** "2026:10:15 09:12:30" (+ "+11:00") as a readable time, keeping the camera's own clock. */
function takenText(stamp, offset) {
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/.exec(String(stamp || ""));
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  // Built in UTC so the viewer's time zone doesn't shift the camera's clock.
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi));
  if (Number.isNaN(t.getTime())) return null;
  const text = new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  }).format(t);
  return offset ? `${text} (UTC${offset})` : text;
}

/** When the photo was taken, as epoch ms, when the camera recorded its time zone. */
export function takenAtMs(exif) {
  const e = exif?.exif || {};
  const stamp = e.DateTimeOriginal || e.DateTimeDigitized;
  const offset = e.OffsetTimeOriginal || e.OffsetTimeDigitized || e.OffsetTime;
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(stamp || ""));
  const o = /^([+-])(\d{2}):(\d{2})$/.exec(String(offset || ""));
  if (!m || !o) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number);
  const off = (o[1] === "-" ? -1 : 1) * (Number(o[2]) * 60 + Number(o[3]));
  return Date.UTC(y, mo - 1, d, h, mi, s) - off * 60000;
}

function ageText(ms) {
  const min = Math.round(ms / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 48 * 60) return `${Math.floor(min / 60)} hr ${min % 60 ? `${min % 60} min ` : ""}ago`;
  return `${Math.floor(min / 1440)} days ago`;
}

/**
 * The viewer's summary rows: [{ key, label, value, note }], only for what
 * the photo has: when it was taken, and where from (how far and
 * which way from `incident` ({ lat, lng }), and which way it faced). The
 * position itself is drawn on the viewer's map (exifPosition).
 */
export function summariseExif(exif, { incident = null, nowMs = Date.now() } = {}) {
  if (!exif) return [];
  const i0 = exif.ifd0 || {};
  const e = exif.exif || {};
  const rows = [];

  const offset = e.OffsetTimeOriginal || e.OffsetTimeDigitized || e.OffsetTime;
  const taken = takenText(e.DateTimeOriginal || e.DateTimeDigitized || i0.DateTime, offset);
  if (taken) {
    const at = takenAtMs(exif);
    rows.push({ key: "taken", label: "Taken", value: taken, note: at != null ? ageText(nowMs - at) : "camera's own clock, time zone not recorded" });
  }

  const pos = exifPosition(exif);
  if (pos) {
    const parts = [];
    if (incident && Number.isFinite(incident.lat) && Number.isFinite(incident.lng)) {
      const { metres, bearing } = distanceAndBearing(incident, pos);
      parts.push(metres < 15 ? "At the incident" : `${distanceText(metres)} ${compassPoint(bearing)} of the incident`);
    }
    if (pos.facing != null) parts.push(`${parts.length ? "facing" : "Facing"} ${compassPoint(pos.facing)}`);
    rows.push({
      key: "where", label: "From", value: parts.join(", ") || "Position recorded",
      note: pos.accuracyM != null && pos.accuracyM > 8 ? `position accurate to ±${Math.round(pos.accuracyM)} m` : "",
    });
  }
  return rows;
}
