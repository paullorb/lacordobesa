/**
 * Reads ONE iCloud Shared Album through its public web link, with no Apple account involved.
 *
 * Apple serves a public album under one of two link formats, and this file reads both:
 *
 * - Older albums: https://www.icloud.com/sharedalbum/#<token> (14-15 characters). The page behind
 *   it loads the album from two unauthenticated "sharedstreams" endpoints.
 * - Albums shared since Apple moved them to CloudKit (iOS 26):
 *   https://photos.icloud.com/shared/album/<key> (about 25 characters, may contain - and _).
 *   `public/records/resolve` trades the key for an anonymous token, the album's partition host
 *   and its zone; `shared/records/query` on that host then lists the photos, each record carrying
 *   download links that last about an hour. See readCloudKitAlbum below.
 *
 * Either way the link is the entire credential: it opens that album, read-only, and nothing else
 * in anybody's photo library. That is the reason for doing it this way rather than signing in.
 *
 * The endpoints are not a documented API. If Apple changes them this throws, the workflow goes red
 * and files an issue, and the gallery simply stops growing until it is fixed; nothing is removed.
 */

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const base62 = (s) => [...s].reduce((n, ch) => n * 62 + BASE62.indexOf(ch), 0);

const CLOUDKIT_KEY = /^[0-9A-Za-z_-]{20,40}$/;

/** The key of a photos.icloud.com/shared/album/<key> link (or a bare key that long), else null. */
export function cloudKitKey(linkOrToken) {
  const text = String(linkOrToken ?? "").trim();
  const match = text.match(/^https:\/\/(?:www\.)?photos\.icloud\.com\/shared\/album\/([^/?#]+)/);
  const key = match ? match[1] : /^[^/:#]+$/.test(text) ? text : "";
  return CLOUDKIT_KEY.test(key) ? key : null;
}

/** The token from a share link, or the token itself if that is what was given. */
export function albumToken(linkOrToken) {
  const token = String(linkOrToken ?? "").trim().split("#").pop().split("/").pop();
  if (!/^[0-9A-Za-z]{10,40}$/.test(token)) throw new Error("ICLOUD_ALBUM_URL is not a shared album link (expected https://photos.icloud.com/shared/album/... or https://www.icloud.com/sharedalbum/#...)");
  return token;
}

/** Apple shards albums over hosts; the shard number is written into the token itself. */
export function albumHost(token) {
  const partition = token[0] === "A" ? base62(token[1]) : base62(token.slice(1, 3));
  return `p${String(partition).padStart(2, "0")}-sharedstreams.icloud.com`;
}

async function post(host, token, endpoint, body, fetchImpl) {
  const response = await fetchImpl(`https://${host}/${token}/sharedstreams/${endpoint}`, {
    method: "POST",
    headers: { "content-type": "text/plain", origin: "https://www.icloud.com" },
    body: JSON.stringify(body),
    redirect: "manual",
  });
  return response;
}

/** The largest still Apple offers for a photo. Keys are pixel sizes; a video's poster frame is not one. */
export function bestDerivative(photo) {
  return Object.entries(photo.derivatives ?? {})
    .filter(([key, d]) => /^\d+$/.test(key) && d?.checksum)
    .map(([, d]) => ({ checksum: d.checksum, width: Number(d.width) || 0, height: Number(d.height) || 0, bytes: Number(d.fileSize) || 0 }))
    .sort((a, b) => b.width * b.height - a.width * a.height || b.bytes - a.bytes)[0];
}

/** What the sync needs from the album's raw photo list: still photos only, oldest first. */
export function normalisePhotos(stream) {
  return (stream.photos ?? [])
    .filter((p) => p.photoGuid && p.mediaAssetType !== "video")
    .map((p) => ({ id: p.photoGuid, caption: (p.caption ?? "").trim(), created: p.dateCreated ?? p.batchDateCreated ?? "", best: bestDerivative(p) }))
    .filter((p) => p.best)
    .sort((a, b) => a.created.localeCompare(b.created));
}

/** The album's photos: `{ name, photos: [{ id, caption, created, best }] }`, from either link format. */
export async function readAlbum(linkOrToken, fetchImpl = fetch) {
  const key = cloudKitKey(linkOrToken);
  if (key) return readCloudKitAlbum(key, fetchImpl);
  const token = albumToken(linkOrToken);
  let host = albumHost(token);
  let response = await post(host, token, "webstream", { streamCtag: null }, fetchImpl);
  // 330 is Apple's "wrong shard": the body names the right host.
  if (response.status === 330) {
    host = (await response.json())["X-Apple-MMe-Host"];
    if (!/^p\d+-sharedstreams\.icloud\.com$/.test(host ?? "")) throw new Error("iCloud redirected the album to an unexpected host");
    response = await post(host, token, "webstream", { streamCtag: null }, fetchImpl);
  }
  if (response.status === 404) throw new Error("iCloud does not know this album: is \"Public Website\" still switched on for it?");
  if (!response.ok) throw new Error(`iCloud webstream answered ${response.status}`);
  const stream = await response.json();
  if (!Array.isArray(stream.photos)) throw new Error("iCloud webstream has no photo list: the format may have changed");
  return { kind: "sharedstreams", name: stream.streamName ?? "", host, token, photos: normalisePhotos(stream) };
}

/** Short-lived download links for the given photos, keyed by photo id. Asked for per run: they expire. */
export async function photoUrls(album, photos, fetchImpl = fetch) {
  const urls = new Map();
  // A CloudKit album hands out its links with the listing, so there is nothing more to ask for.
  if (album.kind === "cloudkit") {
    for (const photo of photos) if (photo.best?.url) urls.set(photo.id, photo.best.url);
    return urls;
  }
  for (let i = 0; i < photos.length; i += 25) {
    const batch = photos.slice(i, i + 25);
    const response = await post(album.host, album.token, "webasseturls", { photoGuids: batch.map((p) => p.id) }, fetchImpl);
    if (!response.ok) throw new Error(`iCloud webasseturls answered ${response.status}`);
    const { items = {} } = await response.json();
    for (const photo of batch) {
      const item = items[photo.best.checksum];
      // Only ever Apple's own content hosts: the address comes out of a response, so it is checked.
      if (item && /^[a-z0-9.-]+\.(icloud-content\.com|icloud\.com)$/.test(item.url_location ?? "")) {
        urls.set(photo.id, `https://${item.url_location}${item.url_path}`);
      }
    }
  }
  return urls;
}

/* ---------------------------------------------------------------------------------------------
 * CloudKit albums (photos.icloud.com/shared/album/<key>)
 *
 * The same calls the iCloud web page makes for a visitor who is not signed in. Every photo is two
 * records: a CPLAsset (date, caption, edits) pointing at a CPLMaster (the original and its
 * renditions). Each `res...Res` field holds a `downloadURL` with a `${f}` placeholder for a file
 * name. Comments on a photo are separate records that iCloud only shows to signed-in members, so
 * they are not read here; the caption is the photo's own caption field.
 * ------------------------------------------------------------------------------------------- */

const CK_DATABASE = "database/1/com.apple.photos.cloud/production";
const CK_QUERY = "CPLAssetAndMasterByAssetDateWithoutHiddenOrDeleted";
const CK_PAGE = 100;
const VIDEO_TYPES = new Set(["com.apple.quicktime-movie", "public.mpeg-4", "public.movie", "com.apple.m4v-video"]);
// Only Apple's own hosts: these addresses come out of responses, so they are checked.
const APPLE_HOST = /^[a-z0-9.-]+\.(icloud-content\.com|icloud\.com)$/;

async function ckPost(url, body, fetchImpl, what) {
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "text/plain", origin: "https://www.icloud.com" },
    body: JSON.stringify(body),
    redirect: "manual",
  });
  if (response.status === 404 || response.status === 401 || response.status === 403) {
    throw new Error(`iCloud refused the album (${what} answered ${response.status}): is the link still public?`);
  }
  if (!response.ok) throw new Error(`iCloud ${what} answered ${response.status}`);
  return response.json();
}

const field = (record, name) => record?.fields?.[name]?.value;

/** A caption stored as text, or as base64 of it (CloudKit's "Enc" fields). Anything else is no caption. */
export function decodeCaption(value) {
  if (typeof value !== "string" || !value) return "";
  const text = Buffer.from(value, "base64").toString("utf8");
  if (text.startsWith("bplist") || /[\u0000-\u0008�]/.test(text)) return "";
  return text.trim();
}

/**
 * The largest JPEG the album offers for a photo: the asset's own renditions (an edited photo keeps
 * them there) or the master's, the original included when it is a JPEG. HEIC originals are passed
 * over, because sharp cannot read them; Apple always adds JPEG renditions beside them.
 */
export function bestCloudKitJpeg(asset, master) {
  const candidates = [];
  for (const record of [asset, master]) {
    for (const name of Object.keys(record?.fields ?? {})) {
      const res = name.match(/^res(.+)Res$/);
      if (!res) continue;
      const stem = res[1];
      const resource = field(record, name);
      const type = field(record, `res${stem}FileType`);
      if (typeof resource?.downloadURL !== "string" || type !== "public.jpeg") continue;
      let url;
      try {
        url = new URL(resource.downloadURL.replace("${f}", "photo.jpg"));
      } catch {
        continue;
      }
      if (url.protocol !== "https:" || !APPLE_HOST.test(url.hostname)) continue;
      const width = Number(field(record, `res${stem}Width`)) || 0;
      const height = Number(field(record, `res${stem}Height`)) || 0;
      candidates.push({ url: url.href, width, height, bytes: Number(resource.size ?? field(record, `res${stem}FileSize`)) || 0 });
    }
  }
  return candidates.sort((a, b) => b.width * b.height - a.width * a.height || b.bytes - a.bytes)[0];
}

/** What the sync needs from CloudKit's records: still photos only, oldest first. */
export function normaliseCloudKitRecords(records) {
  const masters = new Map(records.filter((r) => r.recordType === "CPLMaster").map((r) => [r.recordName, r]));
  return records
    .filter((r) => r.recordType === "CPLAsset")
    .map((asset) => {
      const master = masters.get(field(asset, "masterRef")?.recordName);
      if (!master || VIDEO_TYPES.has(field(master, "itemType"))) return null;
      const date = Number(field(asset, "assetDate") ?? field(master, "originalCreationDate"));
      return {
        id: asset.recordName,
        caption: decodeCaption(field(asset, "captionEnc")),
        created: Number.isFinite(date) && date > 0 ? new Date(date).toISOString() : "",
        best: bestCloudKitJpeg(asset, master),
      };
    })
    .filter((p) => p?.best)
    .sort((a, b) => a.created.localeCompare(b.created));
}

/** A CloudKit album, in the same shape readAlbum gives for an old one, plus `kind: "cloudkit"`. */
export async function readCloudKitAlbum(key, fetchImpl = fetch) {
  const resolved = await ckPost(
    `https://ckdatabasews.icloud.com/${CK_DATABASE}/public/records/resolve?remapEnums=true&sharing_url_key=${encodeURIComponent(key)}`,
    { shortGUIDs: [{ value: key }] },
    fetchImpl,
    "resolve",
  );
  const result = resolved?.results?.[0];
  const access = result?.anonymousPublicAccess;
  if (!access?.token || !access?.databasePartition || !result?.zoneID) {
    throw new Error("iCloud gave no public access for this album: is it still shared as a public link?");
  }
  const partition = new URL(access.databasePartition);
  if (partition.protocol !== "https:" || !APPLE_HOST.test(partition.hostname)) throw new Error("iCloud sent the album to an unexpected host");
  // Without remapEnums=true CloudKit rejects the zone type in the query body ("Unexpected input").
  const queryUrl = `https://${partition.hostname}/${CK_DATABASE}/shared/records/query?remapEnums=true&sharing_url_key=${encodeURIComponent(key)}&publicAccessAuthToken=${encodeURIComponent(access.token)}`;

  const records = [];
  for (let startRank = 0, page = 0; page < 100; page++) {
    const data = await ckPost(
      queryUrl,
      {
        query: {
          recordType: CK_QUERY,
          filterBy: [
            { fieldName: "startRank", comparator: "EQUALS", fieldValue: { type: "INT64", value: startRank } },
            { fieldName: "direction", comparator: "EQUALS", fieldValue: { type: "STRING", value: "ASCENDING" } },
          ],
        },
        resultsLimit: CK_PAGE,
        zoneID: result.zoneID,
      },
      fetchImpl,
      "query",
    );
    if (!Array.isArray(data?.records)) throw new Error("iCloud's album query has no record list: the format may have changed");
    records.push(...data.records);
    const assets = data.records.filter((r) => r.recordType === "CPLAsset").length;
    if (!assets) break;
    startRank += assets;
  }

  const title = result.share?.fields?.["cloudkit.title"]?.value;
  return { kind: "cloudkit", name: typeof title === "string" ? title : "", host: partition.hostname, token: key, photos: normaliseCloudKitRecords(records) };
}
