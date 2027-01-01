import { describe, it, expect } from "vitest";
import { readExif, exifPosition, summariseExif, takenAtMs, compassPoint, distanceAndBearing } from "./exif.js";
import { jpegWithExif, phoneTags } from "./exif.fixture.mjs";

// SOI, a comment segment, then start of scan.
const BARE_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xfe, 0x00, 0x04, 0x68, 0x69, 0xff, 0xda, 0x00, 0x02]);
const buf = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);

const INCIDENT = { lat: -33.8136, lng: 151.0034 };

describe("readExif", () => {
  for (const little of [true, false]) {
    it(`reads IFD0, Exif and GPS tags (${little ? "little" : "big"}-endian)`, () => {
      const exif = readExif(buf(jpegWithExif(BARE_JPEG, phoneTags({ lat: -33.8125, lng: 151.0021 }), { little })));
      expect(exif.ifd0.Make).toBe("Demo");
      expect(exif.ifd0.Model).toBe("Demo Phone 12");
      expect(exif.ifd0.Orientation).toBe(1);
      expect(exif.exif.ExposureTime).toBeCloseTo(1 / 120);
      expect(exif.exif.FNumber).toBeCloseTo(1.8);
      expect(exif.exif.ISO).toBe(64);
      expect(exif.exif.ExifVersion).toBe("0232");
      expect(exif.exif.PixelXDimension).toBe(2400);
      expect(exif.gps.GPSLatitudeRef).toBe("S");
      expect(exif.gps.GPSLatitude).toHaveLength(3);
      expect(exif.gps.GPSAltitudeRef).toBe(0);
    });
  }

  it("returns null for a JPEG without EXIF, and for non-JPEG bytes", () => {
    expect(readExif(buf(BARE_JPEG))).toBeNull();
    expect(readExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBeNull();
    expect(readExif(new ArrayBuffer(0))).toBeNull();
  });

  it("survives a truncated EXIF block", () => {
    const full = jpegWithExif(BARE_JPEG, phoneTags({ lat: -33.8, lng: 151 }));
    expect(() => readExif(buf(full.subarray(0, 60)))).not.toThrow();
  });
});

describe("exifPosition", () => {
  it("turns degrees/minutes/seconds and refs into signed decimals", () => {
    const pos = exifPosition(readExif(buf(jpegWithExif(BARE_JPEG, phoneTags({ lat: -33.8125, lng: 151.0021, facing: 200 })))));
    expect(pos.lat).toBeCloseTo(-33.8125, 5);
    expect(pos.lng).toBeCloseTo(151.0021, 5);
    expect(pos.facing).toBeCloseTo(200);
    expect(pos.facingRef).toBe("true");
    expect(pos.accuracyM).toBeCloseTo(5);
    expect(pos.altitudeM).toBeCloseTo(34.2);
  });

  it("ignores a 0,0 position (no fix)", () => {
    expect(exifPosition({ gps: { GPSLatitude: [0, 0, 0], GPSLatitudeRef: "N", GPSLongitude: [0, 0, 0], GPSLongitudeRef: "E" } })).toBeNull();
  });
});

describe("takenAtMs", () => {
  it("uses the recorded time zone", () => {
    const exif = { exif: { DateTimeOriginal: "2026:10:15 09:12:30", OffsetTimeOriginal: "+11:00" } };
    expect(new Date(takenAtMs(exif)).toISOString()).toBe("2026-10-14T22:12:30.000Z");
  });

  it("is null without a time zone", () => {
    expect(takenAtMs({ exif: { DateTimeOriginal: "2026:10:15 09:12:30" } })).toBeNull();
  });
});

describe("summariseExif", () => {
  const exif = readExif(buf(jpegWithExif(BARE_JPEG, phoneTags({ lat: -33.8125, lng: 151.0021, facing: 47 }))));
  const rows = summariseExif(exif, { incident: INCIDENT, nowMs: Date.parse("2026-10-14T23:00:00Z") });
  const row = (k) => rows.find((r) => r.key === k);

  it("gives readable rows in order", () => {
    expect(rows.map((r) => r.key)).toEqual(["taken", "where"]);
  });

  it("keeps the camera's clock and says how long ago", () => {
    expect(row("taken").value).toMatch(/^Thu,? 15 Oct 2026,? 9:12 am \(UTC\+11:00\)$/);
    expect(row("taken").note).toBe("48 min ago");
  });

  it("says how far and which way from the incident, and which way it faced", () => {
    expect(row("where").value).toMatch(/^1\d\d m NW of the incident, facing NE$/);
    expect(row("where").note).toBe(""); // ±5 m isn't worth a note
  });

  it("without an incident position, says only which way it faced", () => {
    expect(summariseExif(exif).find((r) => r.key === "where").value).toBe("Facing NE");
  });

  it("notes a rough position", () => {
    const rough = readExif(buf(jpegWithExif(BARE_JPEG, phoneTags({ lat: -33.8125, lng: 151.0021, accuracy: 40 }))));
    expect(summariseExif(rough).find((r) => r.key === "where").note).toBe("position accurate to ±40 m");
  });

  it("is empty without EXIF", () => {
    expect(summariseExif(null)).toEqual([]);
  });

  it("notes an unknown time zone", () => {
    const r = summariseExif({ ifd0: {}, exif: { DateTimeOriginal: "2026:10:15 09:12:30" }, gps: {} });
    expect(r[0].note).toMatch(/time zone not recorded/);
  });
});

describe("helpers", () => {
  it("compassPoint", () => {
    expect(compassPoint(0)).toBe("N");
    expect(compassPoint(359)).toBe("N");
    expect(compassPoint(47)).toBe("NE");
    expect(compassPoint(-90)).toBe("W");
  });

  it("distanceAndBearing", () => {
    const { metres, bearing } = distanceAndBearing({ lat: -33.8, lng: 151 }, { lat: -33.79, lng: 151 });
    expect(metres).toBeCloseTo(1112, -1);
    expect(bearing).toBeCloseTo(0, 3);
  });
});
