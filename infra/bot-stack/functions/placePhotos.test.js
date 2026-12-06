import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { fetchPlacePhoto, resolvePlacePhotos } = require("./placePhotos");

const PLACE_ID = "ChIJabcdefghijklmnop";
const PHOTO_NAME = `places/${PLACE_ID}/photos/AUc7tXyz_123`;

// get(host, path, headers) の、呼び出しごとの応答を、順に返す
const fakeGet = (...responses) => {
  const get = vi.fn();
  for (const r of responses) get.mockImplementationOnce(() => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r)));
  return get;
};

describe("fetchPlacePhoto", () => {
  it("place_idから、写真の名前を取り、写真のURLと、作者の表示を返す", async () => {
    const get = fakeGet(
      { photos: [{ name: PHOTO_NAME, authorAttributions: [{ displayName: "山田太郎", uri: "https://maps.google.com/contrib/1" }] }] },
      { photoUri: "https://lh3.googleusercontent.com/p/abc" },
    );
    const photo = await fetchPlacePhoto({ placeId: PLACE_ID, apiKey: "KEY", get });
    expect(photo).toEqual({ url: "https://lh3.googleusercontent.com/p/abc", credit: "山田太郎（Google マップ）", pageUrl: "https://maps.google.com/contrib/1" });
    const [host1, path1, headers1] = get.mock.calls[0];
    expect([host1, path1]).toEqual(["places.googleapis.com", `/v1/places/${PLACE_ID}`]);
    expect(headers1).toMatchObject({ "X-Goog-Api-Key": "KEY", "X-Goog-FieldMask": "photos" });
    expect(get.mock.calls[1][1]).toBe(`/v1/${PHOTO_NAME}/media?maxHeightPx=800&maxWidthPx=1200&skipHttpRedirect=true`);
  });

  it("作者の名前が無ければ「Google マップ」。リンクは、httpsだけ", async () => {
    const get = fakeGet({ photos: [{ name: PHOTO_NAME, authorAttributions: [{ uri: "http://insecure.example/x" }] }] }, { photoUri: "https://lh3.googleusercontent.com/p/abc" });
    expect(await fetchPlacePhoto({ placeId: PLACE_ID, apiKey: "KEY", get })).toMatchObject({ credit: "Google マップ", pageUrl: null });
  });

  it("写真が無い・名前の形式が不正・URLがhttpsでない場合は、null。不正なplace_idでは、APIを呼ばない", async () => {
    expect(await fetchPlacePhoto({ placeId: PLACE_ID, apiKey: "K", get: fakeGet({}) })).toBeNull();
    expect(await fetchPlacePhoto({ placeId: PLACE_ID, apiKey: "K", get: fakeGet({ photos: [{ name: "places/x/../../y" }] }) })).toBeNull();
    expect(await fetchPlacePhoto({ placeId: PLACE_ID, apiKey: "K", get: fakeGet({ photos: [{ name: PHOTO_NAME }] }, { photoUri: "http://insecure.example/p" }) })).toBeNull();
    const get = fakeGet();
    expect(await fetchPlacePhoto({ placeId: "../etc", apiKey: "K", get })).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });
});

describe("resolvePlacePhotos", () => {
  it("place_idを持つ学校だけ、写真を取る。失敗した学校は、含めず、例外にしない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const get = vi.fn(async (_host, path) => {
      if (path.includes("/media")) return { photoUri: "https://lh3.googleusercontent.com/p/ok" };
      if (path.includes("BADPLACEID0000")) throw new Error("403");
      return { photos: [{ name: PHOTO_NAME }] };
    });
    const photos = await resolvePlacePhotos({
      schools: [{ id: "a", placeId: PLACE_ID }, { id: "b", placeId: null }, { id: "c", placeId: "BADPLACEID0000" }],
      apiKey: "KEY",
      get,
    });
    expect([...photos.keys()]).toEqual(["a"]);
    expect(photos.get("a").url).toBe("https://lh3.googleusercontent.com/p/ok");
  });

  it("APIキーが無ければ、APIを呼ばず、空を返す", async () => {
    const get = fakeGet();
    expect((await resolvePlacePhotos({ schools: [{ id: "a", placeId: PLACE_ID }], apiKey: "", get })).size).toBe(0);
    expect(get).not.toHaveBeenCalled();
  });
});
