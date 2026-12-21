// Google Maps JavaScript API の読み込み（examination#1020）。キー（ブラウザ用。HTTPリファラー制限つき）は、ログイン済みの
// 利用者だけが取れるAPIから渡される。同じキーでは、1回だけ読み込む。読み込みに失敗したら、例外にして、呼び出し側が、一覧へ切り替える
export interface MapsLike {
  Map: new (el: HTMLElement, options: Record<string, unknown>) => MapInstance;
  LatLngBounds: new () => BoundsInstance;
  marker: {
    AdvancedMarkerElement: new (options: Record<string, unknown>) => MarkerInstance;
    PinElement: new (options: Record<string, unknown>) => { element: HTMLElement };
  };
}
export interface MapInstance {
  fitBounds(bounds: BoundsInstance, padding?: number): void;
  setCenter(position: { lat: number; lng: number }): void;
  setZoom(zoom: number): void;
}
export interface BoundsInstance {
  extend(position: { lat: number; lng: number }): void;
}
export interface MarkerInstance {
  addListener(event: string, handler: () => void): void;
  map: unknown;
  // 印の見た目。候補に入れたとき、地図を作り直さずに、差し替える（examination#1348）
  content?: unknown;
}
export type MapsLoader = (apiKey: string) => Promise<MapsLike>;

const CALLBACK_NAME = "__initGoogleMaps";
let loading: { key: string; promise: Promise<MapsLike> } | null = null;

declare global {
  interface Window {
    google?: { maps?: MapsLike };
    [CALLBACK_NAME]?: () => void;
  }
}

export const loadGoogleMaps: MapsLoader = (apiKey) => {
  if (loading?.key === apiKey) return loading.promise;
  const promise = new Promise<MapsLike>((resolve, reject) => {
    window[CALLBACK_NAME] = () => {
      const maps = window.google?.maps;
      if (maps) resolve(maps);
      else reject(new Error("Googleマップを読み込めませんでした"));
    };
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&libraries=marker&language=ja&region=JP&callback=${CALLBACK_NAME}`;
    script.async = true;
    script.onerror = () => reject(new Error("Googleマップを読み込めませんでした"));
    document.head.appendChild(script);
  });
  loading = { key: apiKey, promise };
  // 失敗したら、次の呼び出しで、読み込み直せるようにする
  promise.catch(() => {
    if (loading?.promise === promise) loading = null;
  });
  return promise;
};

// テスト用: 読み込みの記憶を消す
export function resetGoogleMapsLoader(): void {
  loading = null;
}
