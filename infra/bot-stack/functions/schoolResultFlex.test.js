import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

// フッターの、リンクのボタン（反応のボタンの行を除く）
const linksOf = (footer) => footer.contents.filter((b) => b.action?.type === "uri");

const require = createRequire(import.meta.url);
const { buildResultFlex } = require("./schoolResultFlex");

const school = (over = {}) => ({
  schoolId: "a",
  name: "A小学校",
  score: 80,
  coverage: 0.5,
  unknownMust: ["通学時間"],
  commute: { minutes: 35, status: "地図で算出" },
  image: null,
  sourceUrl: null,
  breakdown: [
    { label: "共学", kind: "want", status: "met", points: 3 },
    { label: "設置形態", kind: "must", status: "met", points: null },
    { label: "宗教", kind: "want", status: "unknown", points: null },
  ],
  ...over,
});

describe("buildResultFlex", () => {
  it("上位校が無ければ null（文字だけの返信にする）", () => {
    expect(buildResultFlex({ top3: [] })).toBeNull();
    expect(buildResultFlex(null)).toBeNull();
  });

  it("学校ごとに1枚のカードを、カルーセルで返す。代替テキストに、順位と学校名を入れる", () => {
    const flex = buildResultFlex({ top3: [school(), school({ schoolId: "b", name: "B小学校" })] });
    expect(flex.type).toBe("flex");
    expect(flex.contents.type).toBe("carousel");
    expect(flex.contents.contents).toHaveLength(2);
    expect(flex.altText).toContain("1位 A小学校");
    expect(flex.altText).toContain("2位 B小学校");
  });

  it("カードに、順位・点数・通学時間・内訳・未確認の必須を出す", () => {
    const json = JSON.stringify(buildResultFlex({ top3: [school()] }));
    for (const part of ["1位", "A小学校", "80点（確認できた希望 50%）", "通学時間 約35分（地図で算出）", "◎ 共学 3点", "？ 宗教（未確認）", "※必須のうち未確認: 通学時間"]) {
      expect(json).toContain(part);
    }
    expect(json).not.toContain("設置形態 null");
  });

  it("年間の学費を、万円と年度つきでカードに出す。分からなければ出さない", () => {
    const flat = (snapshot) => JSON.stringify(buildResultFlex(snapshot));
    const withCost = flat({ top3: [school({ cost: { annualTotal: 824000, year: "2026年度" } })] });
    expect(withCost).toContain("💴 年間の学費 約82万円（2026年度）");
    expect(flat({ top3: [school({ cost: { annualTotal: 704000, year: null } })] })).toContain("💴 年間の学費 約70万円");
    expect(flat({ top3: [school({ cost: null })] })).not.toContain("年間の学費");
    expect(flat({ top3: [school()] })).not.toContain("年間の学費");
  });

  it("最寄駅を、路線・徒歩分・メモ付きでカードに出す。無ければ出さない", () => {
    const stations = [
      { station: "つくし野", line: "東急田園都市線", walkMinutes: 5, note: null },
      { station: "青葉台", line: null, walkMinutes: null, note: "バス約17分" },
    ];
    const json = JSON.stringify(buildResultFlex({ top3: [school({ stations })] }));
    expect(json).toContain("最寄駅: つくし野駅（東急田園都市線） 徒歩約5分 / 青葉台駅 バス約17分");
    expect(JSON.stringify(buildResultFlex({ top3: [school()] }))).not.toContain("最寄駅");
  });

  it("価値観との相性（診断をしていれば）を、合う点・合わない点・要確認とともに出す。診断が無ければ出さない", () => {
    const values = { score: 80, fits: ["STEM・探究教育"], conflicts: ["規律・礼儀・人間教育"], unknown: ["体育・身体能力"] };
    const json = JSON.stringify(buildResultFlex({ top3: [school({ values })] }));
    for (const part of ["価値観との相性: 80点", "合う点: STEM・探究教育", "合わない点: 規律・礼儀・人間教育", "要確認（学校のデータが不足）: 体育・身体能力"]) expect(json).toContain(part);
    expect(JSON.stringify(buildResultFlex({ top3: [school({ values: { score: null, fits: [], conflicts: [], unknown: [] } })] }))).toContain("評価できる項目がまだありません");
    expect(JSON.stringify(buildResultFlex({ top3: [school()] }))).not.toContain("価値観との相性");
  });

  it("子どもの様子と結びつく一言（childHint）を、断定せずに出す。無ければ出さない（examination#1196）", () => {
    const json = JSON.stringify(buildResultFlex({ top3: [school({ childHint: { words: ["電車", "虫"], fits: ["STEM・探究教育"] } })] }));
    expect(json).toContain("お子さんの様子（電車・虫）から、STEM・探究教育に力を入れる学校が合うかもしれません");
    expect(JSON.stringify(buildResultFlex({ top3: [school()] }))).not.toContain("お子さんの様子");
  });

  it("画像があれば、heroに画像・出典の名前・出典のページへのボタンを付ける", () => {
    const image = { url: "https://img.example.jp/a.jpg", pageUrl: "https://a.example.jp/", credit: "A小学校公式サイト", checkedAt: "2026-12-06" };
    const bubble = buildResultFlex({ top3: [school({ image })] }).contents.contents[0];
    expect(bubble.hero.url).toBe("https://img.example.jp/a.jpg");
    expect(bubble.hero.action.uri).toBe("https://a.example.jp/");
    expect(JSON.stringify(bubble.body)).toContain("画像: A小学校公式サイト");
    expect(linksOf(bubble.footer)[0].action.uri).toBe("https://a.example.jp/");
  });

  it("画像が無い学校は、heroなし。出典のURLがあれば、ボタンだけ付ける。何も無ければ、フッターなし", () => {
    const withSource = buildResultFlex({ top3: [school({ sourceUrl: "https://src.example.jp/a" })] }).contents.contents[0];
    expect(withSource.hero).toBeUndefined();
    expect(linksOf(withSource.footer)[0].action.uri).toBe("https://src.example.jp/a");
    const none = buildResultFlex({ top3: [school()] }).contents.contents[0];
    expect(none.hero).toBeUndefined();
    // 学校のidがあるため、反応のボタンの行だけは、出る（examination#1122）
    expect(linksOf(none.footer)).toHaveLength(0);
    expect(none.footer.contents).toHaveLength(1);
  });

  it("内訳が多いときは、8行に切り詰め、残りの件数を出す", () => {
    const breakdown = Array.from({ length: 10 }, (_, i) => ({ label: `条件${i}`, kind: "want", status: "met", points: 1 }));
    const json = JSON.stringify(buildResultFlex({ top3: [school({ breakdown })] }));
    expect(json).toContain("条件7");
    expect(json).not.toContain("条件8");
    expect(json).toContain("ほか2件");
  });

  it("Googleマップの写真があれば、公式サイトの画像より優先し、作者の表示とリンクを付ける（examination#949）", () => {
    const image = { url: "https://img.example.jp/a.jpg", pageUrl: "https://a.example.jp/", credit: "A小学校公式サイト", checkedAt: "2026-12-06" };
    const photos = new Map([["a", { url: "https://lh3.googleusercontent.com/p/x", credit: "山田太郎（Google マップ）", pageUrl: "https://maps.google.com/contrib/1" }]]);
    const bubble = buildResultFlex({ top3: [school({ image })] }, photos).contents.contents[0];
    expect(bubble.hero.url).toBe("https://lh3.googleusercontent.com/p/x");
    expect(JSON.stringify(bubble.body)).toContain("画像: 山田太郎（Google マップ）");
    expect(JSON.stringify(bubble.body)).not.toContain("A小学校公式サイト");
    expect(linksOf(bubble.footer)[0].action.uri).toBe("https://maps.google.com/contrib/1");
  });

  it("写真を取れなかった学校は、公式サイトの画像のまま", () => {
    const image = { url: "https://img.example.jp/a.jpg", pageUrl: "https://a.example.jp/", credit: "A小学校公式サイト", checkedAt: "2026-12-06" };
    const bubble = buildResultFlex({ top3: [school({ image })] }, new Map()).contents.contents[0];
    expect(bubble.hero.url).toBe("https://img.example.jp/a.jpg");
  });

  it("Googleマップのリンクがあれば、カードの下部へ「Googleマップ」のボタンを、出典のボタンの前に出す", () => {
    const mapUrl = "https://www.google.com/maps/search/?api=1&query=A%E5%B0%8F%E5%AD%A6%E6%A0%A1";
    const both = buildResultFlex({ top3: [school({ mapUrl, sourceUrl: "https://src.example.jp/a" })] }).contents.contents[0];
    expect(linksOf(both.footer).map((b) => [b.action.label, b.action.uri])).toEqual([
      ["Googleマップ", mapUrl],
      ["出典を見る", "https://src.example.jp/a"],
    ]);
    const mapOnly = buildResultFlex({ top3: [school({ mapUrl })] }).contents.contents[0];
    expect(linksOf(mapOnly.footer)).toHaveLength(1);
    expect(linksOf(mapOnly.footer)[0].action.label).toBe("Googleマップ");
  });
});

describe("反応のボタン（examination#1122）", () => {
  it("カードに、◎いい・×違う・?わからないの3つのボタンを、postbackで付ける。学校のidが無ければ、出さない", () => {
    const bubble = buildResultFlex({ top3: [school({ schoolId: "seijo" })] }).contents.contents[0];
    const row = bubble.footer.contents[0];
    expect(row.contents.map((b) => [b.action.type, b.action.label, b.action.data])).toEqual([
      ["postback", "◎いい", "school-reaction:love:seijo"],
      ["postback", "×違う", "school-reaction:no:seijo"],
      ["postback", "?わからない", "school-reaction:unknown:seijo"],
    ]);
    // displayText を付けると、トークに発言として表示され、自由な質問として扱われてしまう
    expect(row.contents.every((b) => b.action.displayText === undefined)).toBe(true);
    const noId = buildResultFlex({ top3: [school({ schoolId: undefined })] }).contents.contents[0];
    expect(noId.footer).toBeUndefined();
  });
});

describe("候補の印（examination#1348）", () => {
  const rankTexts = (flex) => flex.contents.contents.map((bubble) => bubble.body.contents[0].text);

  it("候補の学校には「★候補」を付ける。候補が未指定なら、これまでどおり", () => {
    const snapshot = { top3: [school(), school({ schoolId: "b", name: "B小学校" })] };
    expect(rankTexts(buildResultFlex(snapshot))).toEqual(["1位", "2位"]);
    expect(rankTexts(buildResultFlex(snapshot, new Map(), ["b"]))).toEqual(["1位", "2位 ★候補"]);
    expect(rankTexts(buildResultFlex(snapshot, new Map(), []))).toEqual(["1位", "2位"]);
  });
});
