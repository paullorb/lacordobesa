/**
 * The shared-album import: the album reader, the caption rules and the endpoint's token check.
 *
 * The reader talks to an undocumented Apple endpoint, so what it does with a response is pinned
 * here against a stubbed `fetch`; nothing leaves the machine and no album is needed. The branding
 * test runs sharp for real on one of the staged photos, because "the location is gone and the
 * venue's name is in" is the whole promise of that step.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { parseAlbumCaption, syncAuthorized, isSourceId, isJpeg } from "@/lib/album-sync";
import { albumToken, albumHost, bestDerivative, normalisePhotos, readAlbum, photoUrls, cloudKitKey, decodeCaption, normaliseCloudKitRecords } from "../../scripts/lib/icloud-album.mjs";
import { brandPhoto } from "../../scripts/lib/brand-photo.mjs";

const TOKEN = "B0z5qAGN1JIFd3y";

describe("album link", () => {
  test("the token is taken from the share link, or accepted bare", () => {
    assert.equal(albumToken(`https://www.icloud.com/sharedalbum/#${TOKEN}`), TOKEN);
    assert.equal(albumToken(`https://www.icloud.com/sharedalbum/de-de/#${TOKEN}`), TOKEN);
    assert.equal(albumToken(TOKEN), TOKEN);
    assert.throws(() => albumToken("https://www.icloud.com/photos/"));
    assert.throws(() => albumToken(""));
  });

  test("the host shard is read out of the token", () => {
    // "0z" in base 62 is 61; an "A" token carries a one-character shard.
    assert.equal(albumHost(TOKEN), "p61-sharedstreams.icloud.com");
    assert.equal(albumHost("A5abcdefghijkl"), "p05-sharedstreams.icloud.com");
  });
});

const stream = {
  streamName: "La Cordobesa Web",
  photos: [
    { photoGuid: "NEW", caption: " Torta Rogel #comida ", dateCreated: "2026-11-20T10:00:00Z", derivatives: { "342": { checksum: "small", width: "342", height: "256", fileSize: "30000" }, "2049": { checksum: "big", width: "2049", height: "1536", fileSize: "900000" } } },
    { photoGuid: "OLD", dateCreated: "2026-11-01T10:00:00Z", derivatives: { "2049": { checksum: "old", width: "2049", height: "1536", fileSize: "1" } } },
    { photoGuid: "VID", mediaAssetType: "video", dateCreated: "2026-11-02T10:00:00Z", derivatives: { PosterFrame: { checksum: "poster", width: "1280", height: "720", fileSize: "1" }, "720p": { checksum: "v", width: "1280", height: "720", fileSize: "1" } } },
  ],
};

describe("album contents", () => {
  test("stills only, oldest first, each with its largest derivative", () => {
    const photos = normalisePhotos(stream);
    assert.deepEqual(photos.map((p: { id: string }) => p.id), ["OLD", "NEW"]);
    assert.equal(photos[1].best.checksum, "big");
    assert.equal(photos[1].caption, "Torta Rogel #comida");
    assert.equal(bestDerivative({ derivatives: { PosterFrame: { checksum: "x" } } }), undefined);
  });

  test("follows Apple's 330 to the right shard, and only to an Apple host", async () => {
    const calls: string[] = [];
    const fetchStub = async (url: unknown) => {
      calls.push(String(url));
      if (calls.length === 1) return new Response(JSON.stringify({ "X-Apple-MMe-Host": "p123-sharedstreams.icloud.com" }), { status: 330 });
      return Response.json(stream);
    };
    const album = await readAlbum(TOKEN, fetchStub);
    assert.equal(album.host, "p123-sharedstreams.icloud.com");
    assert.match(calls[1], /^https:\/\/p123-sharedstreams\.icloud\.com\/B0z5qAGN1JIFd3y\/sharedstreams\/webstream$/);
    assert.equal(album.photos.length, 2);

    const evil = async () => new Response(JSON.stringify({ "X-Apple-MMe-Host": "evil.example" }), { status: 330 });
    await assert.rejects(readAlbum(TOKEN, evil), /unexpected host/);
  });

  test("a switched-off album and a changed format are errors, not an empty album", async () => {
    await assert.rejects(readAlbum(TOKEN, async () => new Response(null, { status: 404 })), /Public Website/);
    await assert.rejects(readAlbum(TOKEN, async () => Response.json({ something: "else" })), /format/);
  });

  test("download links are matched by checksum and refused off Apple's hosts", async () => {
    const album = { host: "p61-sharedstreams.icloud.com", token: TOKEN };
    const photos = normalisePhotos(stream);
    const items = {
      big: { url_location: "cvws.icloud-content.com", url_path: "/S/abc?o=1" },
      old: { url_location: "attacker.example", url_path: "/x" },
    };
    const urls = await photoUrls(album, photos, async () => Response.json({ items }));
    assert.equal(urls.get("NEW"), "https://cvws.icloud-content.com/S/abc?o=1");
    assert.equal(urls.has("OLD"), false);
  });
});

const KEY = "0TestAlbumKey_ForUnitTest";
const ZONE = { zoneName: "SharedCollection-X", ownerRecordName: "_owner", zoneType: "REGULAR_CUSTOM_ZONE" };
const res = (url: string, size = 1) => ({ value: { downloadURL: url, size } });
// Shaped like the records the real album returned on 2026-12-08: a HEIC original beside JPEG renditions.
const ckRecords = [
  { recordName: "M1", recordType: "CPLMaster", fields: {
    itemType: { value: "public.heic" },
    resOriginalRes: res("https://cvws.icloud-content.com/B/orig/${f}?o=1"), resOriginalFileType: { value: "public.heic" }, resOriginalWidth: { value: 5712 }, resOriginalHeight: { value: 4284 },
    resJPEGMedRes: res("https://cvws.icloud-content.com/B/med/${f}?o=1"), resJPEGMedFileType: { value: "public.jpeg" }, resJPEGMedWidth: { value: 2048 }, resJPEGMedHeight: { value: 1536 },
    resJPEGThumbRes: res("https://cvws.icloud-content.com/B/thumb/${f}?o=1"), resJPEGThumbFileType: { value: "public.jpeg" }, resJPEGThumbWidth: { value: 480 }, resJPEGThumbHeight: { value: 360 },
  } },
  { recordName: "A-NEW", recordType: "CPLAsset", fields: { masterRef: { value: { recordName: "M1" } }, assetDate: { value: Date.parse("2026-11-14T10:00:00Z") }, captionEnc: { value: Buffer.from("Torta Rogel #comida").toString("base64") } } },
  { recordName: "M2", recordType: "CPLMaster", fields: {
    itemType: { value: "public.jpeg" },
    resOriginalRes: res("https://cvws.icloud-content.com/B/orig2/${f}?o=1"), resOriginalFileType: { value: "public.jpeg" }, resOriginalWidth: { value: 1200 }, resOriginalHeight: { value: 1600 },
    resJPEGThumbRes: res("https://attacker.example/x"), resJPEGThumbFileType: { value: "public.jpeg" }, resJPEGThumbWidth: { value: 9000 }, resJPEGThumbHeight: { value: 9000 },
  } },
  { recordName: "A-OLD", recordType: "CPLAsset", fields: { masterRef: { value: { recordName: "M2" } }, assetDate: { value: Date.parse("2026-09-20T10:00:00Z") } } },
  { recordName: "M3", recordType: "CPLMaster", fields: { itemType: { value: "com.apple.quicktime-movie" }, resJPEGMedRes: res("https://cvws.icloud-content.com/B/p/${f}"), resJPEGMedFileType: { value: "public.jpeg" } } },
  { recordName: "A-VID", recordType: "CPLAsset", fields: { masterRef: { value: { recordName: "M3" } }, assetDate: { value: Date.parse("2026-10-01T10:00:00Z") } } },
];

describe("CloudKit album (photos.icloud.com/shared/album)", () => {
  test("the key is taken from the new link, and old links are left to the old reader", () => {
    assert.equal(cloudKitKey(`https://photos.icloud.com/shared/album/${KEY}`), KEY);
    assert.equal(cloudKitKey(`https://photos.icloud.com/shared/album/${KEY}/`), KEY);
    assert.equal(cloudKitKey(KEY), KEY);
    assert.equal(cloudKitKey(`https://www.icloud.com/sharedalbum/#${TOKEN}`), null);
    assert.equal(cloudKitKey(TOKEN), null);
    assert.equal(cloudKitKey("https://evil.example/shared/album/" + KEY), null);
  });

  test("stills only, oldest first, each with its largest JPEG on an Apple host", () => {
    const photos = normaliseCloudKitRecords(ckRecords);
    assert.deepEqual(photos.map((p: { id: string }) => p.id), ["A-OLD", "A-NEW"]);
    // The HEIC original is passed over for the JPEG rendition; the off-Apple "thumbnail" is refused.
    assert.equal(photos[1].best.url, "https://cvws.icloud-content.com/B/med/photo.jpg?o=1");
    assert.equal(photos[0].best.url, "https://cvws.icloud-content.com/B/orig2/photo.jpg?o=1");
    assert.equal(photos[1].caption, "Torta Rogel #comida");
    assert.equal(photos[0].caption, "");
    assert.equal(photos[1].created, "2026-11-14T10:00:00.000Z");
  });

  test("captions: text or base64 of it; a binary plist is no caption", () => {
    assert.equal(decodeCaption(Buffer.from(" Empanadas ").toString("base64")), "Empanadas");
    assert.equal(decodeCaption(Buffer.from("bplist00\u0000\u0001").toString("base64")), "");
    assert.equal(decodeCaption(undefined), "");
  });

  test("resolve, then page through the query on the partition it names", async () => {
    const calls: { url: string; body: { query?: { filterBy: { fieldValue: { value: unknown } }[] } } }[] = [];
    const fetchStub = async (url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      calls.push({ url: String(url), body });
      if (calls.length === 1) {
        return Response.json({ results: [{ zoneID: ZONE, share: { fields: { "cloudkit.title": { value: "La cordobesa" } } }, anonymousPublicAccess: { token: "TOK", databasePartition: "https://p124-ckdatabasews.icloud.com:443" } }] });
      }
      return Response.json({ records: calls.length === 2 ? ckRecords : [] });
    };
    const album = await readAlbum(`https://photos.icloud.com/shared/album/${KEY}`, fetchStub);
    assert.equal(album.kind, "cloudkit");
    assert.equal(album.name, "La cordobesa");
    assert.equal(album.photos.length, 2);
    assert.match(calls[0].url, /^https:\/\/ckdatabasews\.icloud\.com\/database\/1\/com\.apple\.photos\.cloud\/production\/public\/records\/resolve\?remapEnums=true&sharing_url_key=0TestAlbumKey_ForUnitTest$/);
    assert.match(calls[1].url, /^https:\/\/p124-ckdatabasews\.icloud\.com\/.*\/shared\/records\/query\?remapEnums=true&sharing_url_key=.*&publicAccessAuthToken=TOK$/);
    // Second page starts after the three assets of the first, and an empty page ends it.
    assert.equal(calls[2].body.query?.filterBy[0].fieldValue.value, 3);
    assert.equal(calls.length, 3);

    const urls = await photoUrls(album, album.photos);
    assert.equal(urls.get("A-NEW"), "https://cvws.icloud-content.com/B/med/photo.jpg?o=1");
  });

  test("an unshared album, a foreign partition and a changed format are errors", async () => {
    await assert.rejects(readAlbum(KEY, async () => new Response(null, { status: 404 })), /still public/);
    await assert.rejects(readAlbum(KEY, async () => Response.json({ results: [{}] })), /no public access/);
    const evil = async () => Response.json({ results: [{ zoneID: ZONE, anonymousPublicAccess: { token: "T", databasePartition: "https://evil.example" } }] });
    await assert.rejects(readAlbum(KEY, evil), /unexpected host/);
    let n = 0;
    const odd = async () => (n++ === 0 ? Response.json({ results: [{ zoneID: ZONE, anonymousPublicAccess: { token: "T", databasePartition: "https://p1-ckdatabasews.icloud.com" } }] }) : Response.json({ nope: 1 }));
    await assert.rejects(readAlbum(KEY, odd), /format/);
  });
});

describe("captions", () => {
  test("a known hashtag files the photo and is removed from the caption", () => {
    assert.deepEqual(parseAlbumCaption("Torta Rogel #comida"), { caption: "Torta Rogel", category: "food" });
    assert.deepEqual(parseAlbumCaption("#Lokal Unser Tresen"), { caption: "Unser Tresen", category: "venue" });
    assert.deepEqual(parseAlbumCaption("Cumple de Sofi #evento #comida"), { caption: "Cumple de Sofi", category: "events" });
  });

  test("no tag means food; an unknown tag is the owners' text and stays", () => {
    assert.deepEqual(parseAlbumCaption("Medialunas #recienhorneadas"), { caption: "Medialunas #recienhorneadas", category: "food" });
    assert.deepEqual(parseAlbumCaption(""), { caption: null, category: "food" });
    assert.deepEqual(parseAlbumCaption(undefined), { caption: null, category: "food" });
    assert.equal(parseAlbumCaption("x".repeat(400)).caption?.length, 160);
  });
});

describe("endpoint guards", () => {
  const token = "t".repeat(40);
  test("only the exact bearer token, and never when the token is unset or short", () => {
    assert.equal(syncAuthorized(`Bearer ${token}`, token), true);
    assert.equal(syncAuthorized(`Bearer ${token}x`, token), false);
    assert.equal(syncAuthorized(token, token), false);
    assert.equal(syncAuthorized(null, token), false);
    assert.equal(syncAuthorized("Bearer ", ""), false);
    assert.equal(syncAuthorized("Bearer undefined", undefined), false);
    assert.equal(syncAuthorized("Bearer short", "short"), false);
  });

  test("source ids and the JPEG sniff", () => {
    assert.equal(isSourceId("0A1B2C3D-0000-4000-8000-ABCDEF012345"), true);
    assert.equal(isSourceId("../etc"), false);
    assert.equal(isSourceId(""), false);
    assert.equal(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), true);
    assert.equal(isJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), false);
  });
});

describe("branding", () => {
  test("the output carries the venue's name and none of the camera's metadata", async () => {
    // A source with GPS and a device name in it, as a phone would write.
    // Generated rather than read from disk: the repo holds no stock photos to borrow.
    const source = await sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 230, g: 200, b: 160 } } })
      .withExif({ IFD0: { Make: "Apple", Model: "iPhone 17" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "50/1 8/1 0/1" } })
      .jpeg()
      .toBuffer();
    assert.match(source.toString("latin1"), /iPhone 17/);

    const out: Buffer = await brandPhoto(source, { siteUrl: "https://lacordobesa.vercel.app", caption: "Tarta <casera> & mate", year: 2026 });
    const meta = await sharp(out).metadata();
    assert.equal(meta.format, "jpeg");
    assert.equal(meta.width, 900);
    const raw = out.toString("latin1");
    assert.doesNotMatch(raw, /iPhone 17/);
    assert.doesNotMatch(raw, /GPSLatitude/);
    assert.match(raw, /© 2026 La Cordobesa|© 2026 La Cordobesa|2026 La Cordobesa/);
    const xmp = meta.xmp?.toString("utf8") ?? "";
    assert.match(xmp, /<rdf:li>La Cordobesa<\/rdf:li>/);
    assert.match(xmp, /xmpRights:WebStatement="https:\/\/lacordobesa\.vercel\.app"/);
    // The caption is escaped, so a "<" in it cannot break the packet.
    assert.match(xmp, /Tarta &#60;casera&#62; &#38; mate/);
  });
});
