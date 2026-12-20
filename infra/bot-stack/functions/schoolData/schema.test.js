import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateSchool, MAX_SUMMARY_LENGTH, GROUPS } from "./schema.js";
import { loadSchools } from "./index.js";

const baseSchool = () => structuredClone(loadSchools()[0]);

describe("学校データ（schools/*.json）", () => {
  const schools = loadSchools();

  it("最初の3校（成城学園初等学校・国本小学校・聖ドミニコ学園小学校）が入っている", () => {
    const names = schools.map((s) => s.name);
    for (const name of ["国本小学校", "成城学園初等学校", "聖ドミニコ学園小学校"]) expect(names).toContain(name);
  });

  it("拡充の2回目（6校）が入っている", () => {
    const names = schools.map((s) => s.name);
    for (const name of ["玉川学園小学部", "相模女子大学小学部", "桐蔭学園小学校", "桐光学園小学校", "森村学園初等部", "文教大学付属小学校"]) {
      expect(names).toContain(name);
    }
  });

  it("拡充の1回目（6校）が入っている", () => {
    const names = schools.map((s) => s.name);
    for (const name of ["東京都市大学付属小学校", "和光小学校", "帝京大学小学校", "昭和女子大学附属昭和小学校", "明星小学校", "晃華学園小学校"]) {
      expect(names).toContain(name);
    }
  });

  it("idが重複せず、ファイル名と一致する", () => {
    expect(new Set(schools.map((s) => s.id)).size).toBe(schools.length);
  });

  it("すべて、スキーマの検証を通る", () => {
    for (const s of schools) expect(validateSchool(s), s.name).toEqual([]);
  });

  it("全グループに、値があれば、裏付ける出典がある", () => {
    for (const s of schools) {
      const covered = new Set(s.sources.flatMap((x) => x.fields));
      for (const g of GROUPS) {
        if (Object.values(s[g]).some((v) => v !== null)) expect(covered.has(g), `${s.name}:${g}`).toBe(true);
      }
    }
  });

  it("方針は、短い要約で、原文の転載ではない", () => {
    for (const s of schools) expect((s.philosophy.summary ?? "").length).toBeLessThanOrEqual(MAX_SUMMARY_LENGTH);
  });

  it("家庭固有の情報（通学時間・ランク・メモ）を含めない", () => {
    const text = JSON.stringify(schools);
    for (const word of ["通学時間", "commute", "rank", "memo", "メモ", "ランク"]) expect(text).not.toContain(word);
  });

  it("3校で、性質が分かれている（宗教・内部進学・スクールバス）", () => {
    const by = Object.fromEntries(schools.map((s) => [s.name, s]));
    expect(by["聖ドミニコ学園小学校"].basic.religion).toBe("カトリック");
    expect(by["聖ドミニコ学園小学校"].access.schoolBus.available).toBe(true);
    expect(by["成城学園初等学校"].progression.internalRate).toBeGreaterThan(90);
    expect(by["国本小学校"].philosophy.tags).toContain("少人数");
  });
});

describe("validateSchool", () => {
  it("正常なデータは、エラーが無い", () => {
    expect(validateSchool(baseSchool())).toEqual([]);
  });

  it("不明な項目は、nullでよい（未確認）", () => {
    const s = baseSchool();
    s.admission.competition = null;
    s.access.stations = null;
    expect(validateSchool(s)).toEqual([]);
  });

  it("項目が欠けている（nullでもない）と、失敗する", () => {
    const s = baseSchool();
    delete s.life.uniform;
    expect(validateSchool(s).join()).toContain("life.uniform");
  });

  it("未知の項目は、失敗する", () => {
    const s = baseSchool();
    s.basic.unknownField = "x";
    expect(validateSchool(s).join()).toContain("basic.unknownField");
  });

  it("列挙外の値は、失敗する", () => {
    const s = baseSchool();
    s.basic.establishment = "株式会社立";
    s.philosophy.tags = ["未定義のタグ"];
    s.admission.exams = ["筆記"];
    const text = validateSchool(s).join();
    expect(text).toContain("basic.establishment");
    expect(text).toContain("philosophy.tags");
    expect(text).toContain("admission.exams");
  });

  it("方針の要約が長すぎる（原文の転載の疑い）と、失敗する", () => {
    const s = baseSchool();
    s.philosophy.summary = "あ".repeat(MAX_SUMMARY_LENGTH + 1);
    expect(validateSchool(s).join()).toContain("philosophy.summary");
  });

  it("内部進学率が0〜100の範囲外だと、失敗する", () => {
    const s = baseSchool();
    s.progression.internalRate = 120;
    expect(validateSchool(s).join()).toContain("progression.internalRate");
  });

  it("徒歩分・給食日数・検定料が負数や小数だと、失敗する（examination#1229）", () => {
    const s = baseSchool();
    s.access.stations = [{ station: "調布", line: "京王線", walkMinutes: -5, note: null }];
    expect(validateSchool(s).join()).toContain("access.stations");
    s.access.stations = [{ station: "  ", line: null, walkMinutes: 8.5, note: null }];
    expect(validateSchool(s).join()).toContain("access.stations");
    s.access.stations = [{ station: "調布", line: "京王線", walkMinutes: 8, note: null }];
    s.life.lunch = { type: "給食", daysPerWeek: 8 };
    expect(validateSchool(s).join()).toContain("life.lunch");
    s.life.lunch = { type: "給食", daysPerWeek: 5 };
    expect(validateSchool(s).join()).not.toContain("life.lunch");
    s.life.lunch = null;
    s.admission.fee = -1000;
    expect(validateSchool(s).join()).toContain("admission.fee");
    s.admission.fee = 20000;
    expect(validateSchool(s)).toEqual([]);
  });

  it("出典が無いと、失敗する", () => {
    const s = baseSchool();
    s.sources = [];
    expect(validateSchool(s).join()).toContain("sources");
  });

  it("値があるグループに、裏付ける出典が無いと、失敗する", () => {
    const s = baseSchool();
    s.sources = s.sources.map((x) => ({ ...x, fields: x.fields.filter((f) => f !== "admission") }));
    expect(validateSchool(s).join()).toContain("admission: 値があるのに");
  });

  it("webの出典は、URLと取得日が必須", () => {
    const s = baseSchool();
    s.sources = [{ type: "web", status: "二次情報で確認", fields: ["basic"] }];
    const text = validateSchool(s).join();
    expect(text).toContain("url");
    expect(text).toContain("retrievedOn");
  });

  it("聞き取りの出典は、出所の名前が必須", () => {
    const s = baseSchool();
    s.sources = [{ type: "briefing", status: "聞き取り", fields: ["basic"] }];
    expect(validateSchool(s).join()).toContain("label");
  });

  it("出典の確認状況が、列挙外だと、失敗する", () => {
    const s = baseSchool();
    s.sources[0].status = "たぶん確認済";
    expect(validateSchool(s).join()).toContain("status");
  });

  it("家庭固有のキー（通学時間・住所など）は、深い階層でも失敗する", () => {
    const s = baseSchool();
    s.life.afterSchool = { available: true, 住所: "x" };
    expect(validateSchool(s).join()).toContain("住所");
    const t = baseSchool();
    t.commute = 30;
    expect(validateSchool(t).join()).toContain("commute");
  });

  it("オブジェクトでない入力は、失敗する", () => {
    expect(validateSchool(null)).toHaveLength(1);
  });
});

describe("loadSchools", () => {
  const withDir = (files) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "schools-"));
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), JSON.stringify(content));
    return dir;
  };

  it("idとファイル名が違うと、例外にする", () => {
    const dir = withDir({ "other.json": baseSchool() });
    expect(() => loadSchools(dir)).toThrow("idとファイル名が一致しません");
  });

  it("検証に失敗するデータは、ファイル名つきの例外にする", () => {
    const bad = { ...baseSchool(), sources: [] };
    const dir = withDir({ [`${bad.id}.json`]: bad });
    expect(() => loadSchools(dir)).toThrow(`${bad.id}.json`);
  });

  it("json以外のファイルは、読み込まない", () => {
    const dir = withDir({});
    fs.writeFileSync(path.join(dir, "README.md"), "x");
    expect(loadSchools(dir)).toEqual([]);
  });
});

describe("validateSchool: 画像（examination#922）", () => {
  const image = { url: "https://img.example.jp/a.jpg", pageUrl: "https://a.example.jp/", credit: "A小学校公式サイト", checkedAt: "2026-12-06" };

  it("画像は任意。無い・nullでも、正常", () => {
    expect(validateSchool(baseSchool())).toEqual([]);
    expect(validateSchool({ ...baseSchool(), image: null })).toEqual([]);
  });

  it("出典つきのhttpsの画像は、正常", () => {
    expect(validateSchool({ ...baseSchool(), image })).toEqual([]);
  });

  it("httpのURL・出典の欠け・取得日の欠けは、エラー", () => {
    expect(validateSchool({ ...baseSchool(), image: { ...image, url: `${"http"}://img.example.jp/a.jpg` } })).toContain("image.url: httpsのURLが必要です");
    expect(validateSchool({ ...baseSchool(), image: { ...image, pageUrl: "" } })).toContain("image.pageUrl: 出典のページ（https）が必要です");
    expect(validateSchool({ ...baseSchool(), image: { ...image, credit: "" } })).toContain("image.credit: 出典の名前が必要です");
    expect(validateSchool({ ...baseSchool(), image: { ...image, checkedAt: "昨日" } })).toContain("image.checkedAt: 取得日（YYYY-MM-DD）が必要です");
  });
});

describe("validateSchool: 校章（examination#1041）", () => {
  const emblem = { url: "https://a.example.jp/favicon.ico", pageUrl: "https://a.example.jp/", credit: "A小学校公式サイト", checkedAt: "2026-12-09" };

  it("校章は任意。出典つきのhttpsなら、正常", () => {
    expect(validateSchool({ ...baseSchool(), emblem: null })).toEqual([]);
    expect(validateSchool({ ...baseSchool(), emblem })).toEqual([]);
  });

  it("httpのURL・出典の欠けは、emblem.* のエラー", () => {
    expect(validateSchool({ ...baseSchool(), emblem: { ...emblem, url: `${"http"}://a.example.jp/e.png` } })).toContain("emblem.url: httpsのURLが必要です");
    expect(validateSchool({ ...baseSchool(), emblem: { ...emblem, credit: "" } })).toContain("emblem.credit: 出典の名前が必要です");
  });
});

describe("validateSchool: Googleマップのplace_id（examination#949）", () => {
  it("placeIdは任意。形式が正しければ正常、不正ならエラー", () => {
    expect(validateSchool({ ...baseSchool(), placeId: "ChIJabcdefghijklmnop" })).toEqual([]);
    expect(validateSchool({ ...baseSchool(), placeId: null })).toEqual([]);
    expect(validateSchool({ ...baseSchool(), placeId: "短い" }).join()).toContain("placeId");
    expect(validateSchool({ ...baseSchool(), placeId: "../../etc/passwd/xxxxxx" }).join()).toContain("placeId");
    expect(validateSchool({ ...baseSchool(), placeId: 123 }).join()).toContain("placeId");
  });
});

describe("validateSchool: GoogleマップのURL（mapUrl）", () => {
  it("mapUrlは任意。Maps URL（https://www.google.com/maps/）なら正常、それ以外はエラー", () => {
    const ok = "https://www.google.com/maps/search/?api=1&query=%E5%AD%A6%E6%A0%A1";
    expect(validateSchool({ ...baseSchool(), mapUrl: ok })).toEqual([]);
    expect(validateSchool({ ...baseSchool(), mapUrl: null })).toEqual([]);
    for (const bad of [`${"http"}://www.google.com/maps/x`, "https://evil.example.com/maps/", "https://www.google.com/search?q=x", "https://www.google.com/maps/ x", 123]) {
      expect(validateSchool({ ...baseSchool(), mapUrl: bad }).join(), String(bad)).toContain("mapUrl");
    }
  });

  it("実データの全校に、mapUrlがある", () => {
    for (const s of loadSchools()) expect(s.mapUrl, s.id).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
  });
});

describe("validateSchool: 年間の学費（cost。examination#986）", () => {
  // 金額があるときは、cost を裏付ける出典が要る。その出典を足した学校
  const withCost = (cost) => {
    const school = baseSchool();
    const source = { type: "web", url: "https://example.jp/", retrievedOn: "2026-12-07", status: "公式で確認", fields: ["cost"] };
    return { ...school, cost, sources: [...school.sources, source] };
  };

  it("costは任意。円の整数と年度があれば正常", () => {
    expect(validateSchool({ ...baseSchool(), cost: null })).toEqual([]);
    expect(validateSchool({ ...baseSchool(), cost: { annualTotal: null } })).toEqual([]);
    expect(validateSchool(withCost({ annualTotal: 1200000, year: "2026年度", items: "授業料・施設費", note: "給食費は別" }))).toEqual([]);
  });

  it("金額が不正・年度なしは、エラー", () => {
    expect(validateSchool(withCost({ annualTotal: 12.5, year: "2026年度" }))).toEqual(["cost.annualTotal: 0〜1000万の整数（円）またはnull"]);
    expect(validateSchool(withCost({ annualTotal: -1, year: "2026年度" }))).toHaveLength(1);
    expect(validateSchool(withCost({ annualTotal: 1200000 }))).toEqual(["cost.year: 金額の対象の年度が必要です"]);
    expect(validateSchool({ ...baseSchool(), cost: [] })).toEqual(["cost: オブジェクトまたはnull"]);
  });
});

describe("validateSchool: 年間の学費の出典（examination#986）", () => {
  it("金額があるのに、cost を裏付ける出典が無ければ、エラー。出典のfieldsに cost を書ける", () => {
    const school = baseSchool();
    const withCost = { ...school, cost: { annualTotal: 970000, year: "2027年度入学（予定額）" } };
    expect(validateSchool(withCost)).toEqual(["cost: 金額があるのに、裏付ける出典（sources[].fields に cost）がありません"]);
    const covered = { ...withCost, sources: [...school.sources, { type: "web", url: "https://example.jp/", retrievedOn: "2026-12-07", status: "公式で確認", fields: ["cost"] }] };
    expect(validateSchool(covered)).toEqual([]);
  });
});

describe("validateSchool: 教育内容（education。examination#1121）", () => {
  const withEducation = (education, extraSource = true) => {
    const school = baseSchool();
    // 実データに、教育内容と、その出典が入っていても、このテストは、それに依らない
    school.sources = school.sources.map((source) => ({ ...source, fields: source.fields.filter((field) => field !== "education") })).filter((source) => source.fields.length > 0);
    school.education = education;
    if (extraSource) school.sources.push({ type: "web", url: "https://example.jp/e", retrievedOn: "2026-12-10", status: "公式で確認", fields: ["education"] });
    return school;
  };

  it("無くてもよい（任意）。全て null でもよい", () => {
    expect(validateSchool(baseSchool())).toEqual([]);
    expect(validateSchool(withEducation({ stem: null, sports: null }, false))).toEqual([]);
  });

  it("領域ごとに、level と、確認できた内容（evidence）を持てる。出典が要る", () => {
    const ok = withEducation({ stem: { level: "strong", evidence: "理科の実験が週3時間ある" }, sports: { level: "none", evidence: "体育の特色は、確認できない" }, nature: null });
    expect(validateSchool(ok)).toEqual([]);
    const noSource = withEducation({ stem: { level: "strong", evidence: "理科の実験が週3時間ある" } }, false);
    expect(validateSchool(noSource).join("\n")).toContain("education: 値があるのに、裏付ける出典");
  });

  it("未知の領域・不正な level・evidence の欠落・長すぎる evidence は、エラー", () => {
    expect(validateSchool(withEducation({ ghost: null })).join("\n")).toContain("education.ghost: 未知の領域です");
    expect(validateSchool(withEducation({ stem: { level: "huge", evidence: "x" } })).join("\n")).toContain("education.stem.level");
    expect(validateSchool(withEducation({ stem: { level: "strong" } })).join("\n")).toContain("education.stem.evidence: level があるときは");
    expect(validateSchool(withEducation({ stem: { level: "strong", evidence: "あ".repeat(81) } })).join("\n")).toContain("education.stem.evidence");
    expect(validateSchool(withEducation([])).join("\n")).toContain("education: オブジェクトまたはnull");
  });
});
