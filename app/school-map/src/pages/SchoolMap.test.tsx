import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import SchoolMap, { type MapSchool } from "./SchoolMap.tsx";
import { stationLabel } from "../lib/stationLabel.ts";
import type { MapsLike } from "../lib/googleMaps.ts";

const school = (id: string, over: Partial<MapSchool> = {}): MapSchool => ({
  id,
  name: `${id}小学校`,
  area: "東京都世田谷区",
  establishment: "私立",
  coeducation: "共学",
  stations: [{ station: "成城学園前", line: "小田急線", walkMinutes: 5, note: null }],
  annualCost: 970000,
  costYear: "2027年度入学（予定額）",
  mapUrl: "https://www.google.com/maps/search/?api=1&query=x",
  sourceUrl: "https://a.example.jp/",
  lat: 35.64,
  lng: 139.58,
  rank: null,
  ...over,
});

// Googleマップの代わり。作られたマーカーと、クリックの登録を記録する
function fakeMaps() {
  const markers: { options: Record<string, unknown>; listeners: Record<string, () => void>; map: unknown }[] = [];
  const bounds: { extended: unknown[] } = { extended: [] };
  const fitBounds = vi.fn();
  const maps = {
    Map: class {
      fitBounds = fitBounds;
      setCenter = vi.fn();
      setZoom = vi.fn();
    },
    LatLngBounds: class {
      extend(position: unknown) {
        bounds.extended.push(position);
      }
    },
    marker: {
      AdvancedMarkerElement: class {
        listeners: Record<string, () => void> = {};
        map: unknown;
        options: Record<string, unknown>;
        constructor(options: Record<string, unknown>) {
          this.options = options;
          this.map = options.map;
          markers.push(this as never);
        }
        addListener(event: string, handler: () => void) {
          this.listeners[event] = handler;
        }
      },
      PinElement: class {
        element = document.createElement("div");
      },
    },
  } as unknown as MapsLike;
  return { maps, markers, bounds, fitBounds };
}

describe("SchoolMap", () => {
  it("学校ごとにマーカーを置き、全校が収まる範囲へ寄せる。位置の無い学校は、地図に置かず、名前を出す", async () => {
    const fake = fakeMaps();
    const schools = [school("a"), school("b", { lat: null, lng: null })];
    render(<SchoolMap schools={schools} mapsApiKey="k" loader={async () => fake.maps} />);
    await waitFor(() => expect(fake.markers).toHaveLength(1));
    expect(fake.bounds.extended).toHaveLength(1);
    expect(fake.fitBounds).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/位置を取れなかった学校（地図にはありません）: b小学校/)).toBeInTheDocument();
  });

  it("前回の結果の上位校は、順位つきの色で目立たせる", async () => {
    const fake = fakeMaps();
    render(<SchoolMap schools={[school("a", { rank: 1 }), school("b")]} mapsApiKey="k" loader={async () => fake.maps} />);
    await waitFor(() => expect(fake.markers).toHaveLength(2));
    expect(fake.markers[0].options.zIndex).toBeGreaterThan(fake.markers[1].options.zIndex as number);
  });

  it("必須条件で外れた学校は、薄い印にし、手前に出さない。凡例を添える（examination#1187）", async () => {
    const fake = fakeMaps();
    const schools = [school("a"), school("b", { excludedReasons: ["設置形態"] }), school("c", { rank: 1 })];
    render(<SchoolMap schools={schools} mapsApiKey="k" loader={async () => fake.maps} />);
    await waitFor(() => expect(fake.markers).toHaveLength(3));
    const [a, b, c] = fake.markers;
    expect((b.options.content as HTMLElement).style.opacity).toBe("0.35");
    expect((a.options.content as HTMLElement).style.opacity).toBe("");
    expect(b.options.zIndex).toBe(0);
    expect(a.options.zIndex).toBe(1);
    expect(c.options.zIndex).toBe(10);
    expect(await screen.findByText(/薄い印は、必須条件を満たさない学校です/)).toBeInTheDocument();
  });

  it("条件が未設定（excludedReasons が null・未指定）なら、薄くせず、凡例も出さない", async () => {
    const fake = fakeMaps();
    render(<SchoolMap schools={[school("a", { excludedReasons: null }), school("b")]} mapsApiKey="k" loader={async () => fake.maps} />);
    await waitFor(() => expect(fake.markers).toHaveLength(2));
    expect((fake.markers[0].options.content as HTMLElement).style.opacity).toBe("");
    expect(screen.queryByText(/薄い印は/)).not.toBeInTheDocument();
  });

  it("外れた学校をタップすると、「条件外」と、外れた理由を出す", async () => {
    const fake = fakeMaps();
    render(<SchoolMap schools={[school("a", { excludedReasons: ["設置形態", "通学時間"] })]} mapsApiKey="k" loader={async () => fake.maps} />);
    await waitFor(() => expect(fake.markers).toHaveLength(1));
    fake.markers[0].listeners.click();
    expect(await screen.findByText("条件外")).toBeInTheDocument();
    expect(screen.getByText(/必須条件を満たしません: 設置形態 \/ 通学時間/)).toBeInTheDocument();
  });

  it("地図が使えないときの一覧にも、「（条件外）」を付ける", () => {
    render(<SchoolMap schools={[school("a"), school("b", { excludedReasons: ["設置形態"] })]} mapsApiKey={null} />);
    expect(screen.getByRole("button", { name: "b小学校（条件外）" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "a小学校" })).toBeInTheDocument();
  });

  it("マーカーをタップすると、学校の概要（順位・最寄駅・学費・リンク）を出す", async () => {
    const fake = fakeMaps();
    render(<SchoolMap schools={[school("a", { rank: 2 })]} mapsApiKey="k" loader={async () => fake.maps} />);
    await waitFor(() => expect(fake.markers).toHaveLength(1));
    fake.markers[0].listeners.click();
    expect(await screen.findByText("前回の結果 2位")).toBeInTheDocument();
    expect(screen.getByText(/最寄駅: 成城学園前駅（小田急線） 徒歩約5分/)).toBeInTheDocument();
    expect(screen.getByText(/年間の学費 約97万円（2027年度入学（予定額））/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Googleマップで開く" })).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=x");
    expect(screen.getByRole("link", { name: "出典を見る" })).toHaveAttribute("href", "https://a.example.jp/");
  });

  it("キーが無いときは、地図の代わりに、学校の一覧を出す。選ぶと、概要が出る", async () => {
    render(<SchoolMap schools={[school("a", { rank: 1 }), school("b")]} mapsApiKey={null} />);
    expect(screen.getByText(/地図のキーが未設定です/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1位 a小学校" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "b小学校" }));
    expect(await screen.findByText(/東京都世田谷区 \/ 私立 \/ 共学/)).toBeInTheDocument();
  });

  it("読み込みに失敗したときも、学校の一覧を出す", async () => {
    render(<SchoolMap schools={[school("a")]} mapsApiKey="k" loader={async () => { throw new Error("x"); }} />);
    expect(await screen.findByText(/Googleマップを読み込めませんでした/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "a小学校" })).toBeInTheDocument();
  });

  it("閉じるとき、マーカーを外す", async () => {
    const fake = fakeMaps();
    const { unmount } = render(<SchoolMap schools={[school("a")]} mapsApiKey="k" loader={async () => fake.maps} />);
    await waitFor(() => expect(fake.markers).toHaveLength(1));
    unmount();
    expect(fake.markers[0].map).toBeNull();
  });
});

describe("stationLabel", () => {
  it("徒歩分が無ければ、メモを出す", () => {
    expect(stationLabel({ station: "青葉台", line: null, walkMinutes: null, note: "バス約17分" })).toBe("青葉台駅 バス約17分");
    expect(stationLabel({ station: "吉祥寺" })).toBe("吉祥寺駅");
  });

  it("自宅側の最寄駅があれば、駅のピンを置き、地図の範囲に含める。学校の概要に、直線距離の目安を出す（examination#1345）", async () => {
    const fake = fakeMaps();
    const home = { station: "調布", lat: 35.65, lng: 139.54 };
    render(<SchoolMap schools={[school("a", { distanceKm: 3.4 })]} mapsApiKey="k" home={home} loader={async () => fake.maps} />);
    await waitFor(() => expect(fake.markers).toHaveLength(2));
    const homeMarker = fake.markers[1];
    expect(homeMarker.options.title).toBe("自宅側の最寄駅: 調布駅");
    expect(homeMarker.options.position).toEqual({ lat: 35.65, lng: 139.54 });
    expect(fake.bounds.extended).toHaveLength(2);
    expect(await screen.findByText(/青い「駅」の印は、自宅側の最寄駅（調布駅）です/)).toBeInTheDocument();
    fake.markers[0].listeners.click();
    expect(await screen.findByText("調布駅から 約3.4km（直線距離の目安）")).toBeInTheDocument();
  });

  it("最寄駅が無い（home が null）・距離が無い学校は、駅のピンも距離も出さない（これまでどおり）", async () => {
    const fake = fakeMaps();
    render(<SchoolMap schools={[school("a", { distanceKm: null })]} mapsApiKey="k" home={null} loader={async () => fake.maps} />);
    await waitFor(() => expect(fake.markers).toHaveLength(1));
    fake.markers[0].listeners.click();
    expect(await screen.findByText("a小学校")).toBeInTheDocument();
    expect(screen.queryByText(/直線距離の目安/)).not.toBeInTheDocument();
    expect(screen.queryByText(/青い「駅」の印/)).not.toBeInTheDocument();
  });

  it("地図が使えないときの一覧でも、学校の概要に、距離の目安を出す", () => {
    render(<SchoolMap schools={[school("a", { distanceKm: 12.1 })]} mapsApiKey={null} home={{ station: "三鷹", lat: 35.7, lng: 139.56 }} />);
    fireEvent.click(screen.getByRole("button", { name: "a小学校" }));
    expect(screen.getByText("三鷹駅から 約12.1km（直線距離の目安）")).toBeInTheDocument();
  });
});
