import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { buildResultSnapshot, quickReplyChoices, handleSchoolMessage, formatResults, formatSettings, computeResults, describeCondition, QUESTIONS, MENU } from "./schoolBot.js";

const { buildDiagnosis } = createRequire(import.meta.url)("./schoolData/valuesDiagnosis.js");

const GROUPS = {
  basic: { establishment: null, coeducation: null, religion: null },
  philosophy: { summary: null, tags: null },
  access: { stations: null, schoolBus: null },
  life: { afterSchool: null, lunch: null, uniform: null },
  progression: { internalRate: null, internalRateScope: null, attitude: null, juniorHighExamSupport: null, note: null },
  admission: { year: null, capacity: null, fee: null, exams: null, parentInterview: null, competition: null, schedule: null, note: null },
};
const school = (id, over = {}) => ({
  id,
  name: `${id}小学校`,
  ...Object.fromEntries(Object.entries(GROUPS).map(([g, v]) => [g, { ...v, ...(over[g] ?? {}) }])),
});
const selection = (over = {}) => ({ nearestStation: "喜多見", gender: null, conditions: [], commute: {}, updatedAt: "", ...over });
const cond = (key, params, kind = "want", weight = 3) => ({ key, kind, params, weight });
const send = (text, state, sel = selection(), schools = []) => handleSchoolMessage({ text, state, selection: sel, schools });
const idle = { step: "menu", condIndex: 0, pending: null, skipped: [] };
const atQuestion = (index, extra = {}) => ({ ...idle, step: "cond_params", condIndex: index, ...extra });
const keyIndex = (key) => QUESTIONS.findIndex((q) => q.key === key);

describe("会話の開始", () => {
  it("最寄駅が未登録なら、最寄駅を聞く", () => {
    const r = send("学校選び", null, selection({ nearestStation: "" }));
    expect(r.state.step).toBe("station");
    expect(r.reply).toContain("最寄駅");
    expect(r.patch).toBeNull();
  });

  it("最寄駅が登録済みなら、今の設定とメニューを返す", () => {
    const r = send("学校選び", null, selection({ conditions: [cond("schoolBus", { wanted: true })] }));
    expect(r.state.step).toBe("menu");
    expect(r.reply).toContain("最寄駅: 喜多見");
    expect(r.reply).toContain("希望3 スクールバス: あり");
    expect(r.reply).toContain(MENU);
  });

  it("過去に選定済みなら、最初に前回の結果（最新の1件）を出す。再計算も保存もしない（examination#925）", () => {
    const previous = { computedAt: "2026-12-06T03:05:00.000Z", top3: [{ schoolId: "a", name: "A小学校" }] };
    const older = { computedAt: "2026-12-01T00:00:00.000Z", top3: [] };
    const r = send("学校選び", null, selection({ results: [previous, older] }));
    expect(r.previous).toBe(previous);
    expect(r.reply).toContain("前回の選定結果（12/6 12:05）");
    expect(r.reply).toContain(MENU);
    expect(r.snapshot).toBeNull();
    expect(r.patch).toBeNull();
  });

  it("履歴が無ければ、前回の結果の案内は出さない", () => {
    const r = send("学校選び", null, selection({ results: [] }));
    expect(r.previous).toBeNull();
    expect(r.reply).not.toContain("前回の選定結果");
  });

  it("最寄駅が未登録なら、履歴があっても、最寄駅を聞く", () => {
    const r = send("学校選び", null, selection({ nearestStation: "", results: [{ computedAt: "2026-12-06T03:05:00.000Z", top3: [] }] }));
    expect(r.state.step).toBe("station");
    expect(r.previous).toBeNull();
  });

  it("設定: 条件が無ければ、未設定と案内する", () => {
    expect(formatSettings(selection())).toContain("条件: 未設定");
    expect(formatSettings(selection({ nearestStation: "", gender: "女子" }))).toContain("最寄駅: 未登録");
  });
});

describe("最寄駅・性別", () => {
  it("駅名を登録し、性別を聞く（保存する変更を返す）", () => {
    const r = send("成城学園前", { ...idle, step: "station" });
    expect(r.patch).toEqual({ nearestStation: "成城学園前" });
    expect(r.state.step).toBe("gender");
    expect(r.reply).toContain("性別");
  });

  it("住所のような入力は、保存せず、理由を返して、同じ質問を続ける", () => {
    const r = send("世田谷区祖師谷1-2-3", { ...idle, step: "station" });
    expect(r.patch).toBeNull();
    expect(r.state.step).toBe("station");
    expect(r.reply).toContain("住所は保存しません");
  });

  it("全角の数字も、住所として拒否する（NFKCで正規化）", () => {
    expect(send("祖師谷３丁目", { ...idle, step: "station" }).patch).toBeNull();
  });

  it("性別を登録すると、最初の条件の質問へ進む", () => {
    const r = send("女子", { ...idle, step: "gender" });
    expect(r.patch).toEqual({ gender: "女子" });
    expect(r.reply).toContain("【1/11】");
    expect(r.state.step).toBe("cond_params");
  });

  it("性別は、スキップできる。不正な入力は、聞き直す", () => {
    const skipped = send("スキップ", { ...idle, step: "gender" });
    expect(skipped.patch).toBeNull();
    expect(skipped.reply).toContain("【1/11】");
    const invalid = send("どちらでもない", { ...idle, step: "gender" });
    expect(invalid.state.step).toBe("gender");
    expect(invalid.reply).toContain("「女子」「男子」");
  });
});

describe("条件を聞く", () => {
  it("条件を聞き始める。既に保存した条件は、聞かない", () => {
    const sel = selection({ conditions: [cond("commuteTime", { maxMinutes: 60 }), cond("schoolBus", { wanted: true })] });
    const r = send("条件", idle, sel);
    expect(r.reply).toContain("【3/11】");
    expect(r.state.condIndex).toBe(2);
  });

  it("答えを受けて、必須か希望かを聞き、答えたら保存する変更を返し、次の条件へ進む", () => {
    const asked = send("60", atQuestion(0));
    expect(asked.state.step).toBe("cond_level");
    expect(asked.reply).toContain("60分以内");
    expect(asked.patch).toBeNull();
    const saved = send("必須", asked.state);
    expect(saved.patch.conditions).toEqual([cond("commuteTime", { maxMinutes: 60 }, "must", 3)]);
    expect(saved.reply).toContain("【2/11】");
    expect(saved.state.step).toBe("cond_params");
  });

  it("全角数字も受け付ける。希望は重みを付けられ、省略すると3", () => {
    const asked = send("６０", atQuestion(0));
    expect(send("希望4", asked.state).patch.conditions[0]).toMatchObject({ kind: "want", weight: 4 });
    expect(send("希望", asked.state).patch.conditions[0]).toMatchObject({ kind: "want", weight: 3 });
    expect(send("希望 5", asked.state).patch.conditions[0].weight).toBe(5);
  });

  it("必須・希望の答えが不正なら、聞き直す", () => {
    const asked = send("60", atQuestion(0));
    for (const text of ["多分", "希望6", "希望0"]) {
      const r = send(text, asked.state);
      expect(r.patch).toBeNull();
      expect(r.state.step).toBe("cond_level");
      expect(r.reply).toContain("「必須」か「希望」");
    }
  });

  it("不正な答えは、保存せず、理由を返して、同じ質問を続ける", () => {
    expect(send("たくさん", atQuestion(0)).reply).toContain("1〜300");
    expect(send("0", atQuestion(0)).state.step).toBe("cond_params");
    expect(send("301", atQuestion(0)).state.step).toBe("cond_params");
    expect(send("いいえ", atQuestion(keyIndex("schoolBus"))).reply).toContain("「はい」");
    expect(send("いいえ", atQuestion(keyIndex("lunch"))).reply).toContain("「はい」");
    expect(send("たくさん", atQuestion(keyIndex("annualCost"))).reply).toContain("万円");
    expect(send("100", atQuestion(keyIndex("annualCost"))).state.step).toBe("cond_level");
  });

  it("スキップすると、その条件は使わない。保存済みの条件があれば、外す変更を返す", () => {
    const sel = selection({ conditions: [cond("commuteTime", { maxMinutes: 60 }), cond("internalRate", { minPercent: 80 })] });
    const removed = send("スキップ", atQuestion(0), sel);
    expect(removed.patch).toEqual({ conditions: [cond("internalRate", { minPercent: 80 })] });
    expect(removed.state.skipped).toContain("commuteTime");
    const none = send("スキップ", atQuestion(0), selection());
    expect(none.patch).toBeNull();
    expect(none.reply).toContain("使いません");
  });

  it("「どちらでもよい」で、その条件を使わない（以前の「スキップ」も受け付ける）", () => {
    expect(send("どちらでもよい", atQuestion(0)).state.skipped).toContain("commuteTime");
    expect(send("スキップ", atQuestion(0)).state.skipped).toContain("commuteTime");
    expect(send("どちらでもよい", atQuestion(keyIndex("schoolBus"))).state.skipped).toContain("schoolBus");
    expect(send("どちらでもよい", atQuestion(keyIndex("lunch"))).state.skipped).toContain("lunch");
    expect(send("どちらでもよい", { ...idle, step: "gender" }).patch).toBeNull();
  });

  it("スクールバスと親子面接は、「なし」を答えとして使う（スキップは「スキップ」）", () => {
    const r = send("ない", atQuestion(keyIndex("parentInterview")));
    expect(r.state.pending).toEqual({ key: "parentInterview", params: { wanted: false } });
    expect(send("スキップ", atQuestion(keyIndex("parentInterview"))).state.skipped).toContain("parentInterview");
  });

  it("各条件の答えを、条件へ変える", () => {
    const params = (key, text) => send(text, atQuestion(keyIndex(key))).state.pending.params;
    expect(params("establishment", "私立と国立")).toEqual({ anyOf: ["国立", "私立"] });
    expect(params("coeducation", "共学")).toEqual({ anyOf: ["共学"] });
    expect(params("coeducation", "別学")).toEqual({ anyOf: ["男子校", "女子校"] });
    expect(params("philosophyTags", "1,3")).toEqual({ anyOf: ["個性尊重", "探究・科学"] });
    expect(params("philosophyTags", "1、1 3")).toEqual({ anyOf: ["個性尊重", "探究・科学"] });
    expect(params("internalRate", "80")).toEqual({ minPercent: 80 });
    expect(params("juniorHighExamSupport", "はい")).toEqual({ wanted: true });
    expect(params("examsExclude", "1,2")).toEqual({ exams: ["面接", "ペーパー"] });
    expect(params("parentInterview", "ある")).toEqual({ wanted: true });
  });

  it("番号の指定が範囲外・不正なら、聞き直す", () => {
    expect(send("99", atQuestion(keyIndex("philosophyTags"))).state.step).toBe("cond_params");
    expect(send("a,b", atQuestion(keyIndex("examsExclude"))).state.step).toBe("cond_params");
    expect(send("どれでもない", atQuestion(keyIndex("establishment"))).state.step).toBe("cond_params");
    expect(send("どちらでも", atQuestion(keyIndex("coeducation"))).state.step).toBe("cond_params");
  });

  it("最後の条件まで終えると、結果を案内して、メニューへ戻る", () => {
    const last = QUESTIONS.length - 1;
    const asked = send("ある", atQuestion(last));
    const done = send("希望2", asked.state);
    expect(done.reply).toContain("条件がそろいました");
    expect(done.state.step).toBe("menu");
    expect(done.patch.conditions[0]).toMatchObject({ key: "parentInterview", weight: 2 });
  });
});

describe("コマンド", () => {
  it("「終了」で、状態を消す", () => {
    const r = send("終了", atQuestion(0));
    expect(r).toMatchObject({ state: null, action: "exit" });
  });

  it("途中の質問の最中でも、コマンドが使える", () => {
    expect(send("メニュー", atQuestion(3)).reply).toBe(MENU);
    expect(send("設定", { ...idle, step: "cond_level", pending: { key: "commuteTime", params: {} } }).reply).toContain("最寄駅: 喜多見");
  });

  it("「最寄駅」で、最寄駅を聞き直す", () => {
    expect(send("最寄駅", idle).state.step).toBe("station");
  });

  it("「概算」: 最寄駅があれば、概算を行う動作を返す。無ければ、最寄駅を聞く", () => {
    expect(send("概算", idle).action).toBe("estimate");
    const none = send("概算", idle, selection({ nearestStation: "" }));
    expect(none.action).toBeNull();
    expect(none.state.step).toBe("station");
  });

  it("想定外のステップは、メニューを返す", () => {
    expect(send("こんにちは", { ...idle, step: "menu" }).reply).toBe(MENU);
  });

  it("「結果」: 条件が無ければ、条件の設定を案内する", () => {
    expect(send("結果", idle).reply).toContain("条件が未設定");
  });

  it("「結果」: 条件に合う上位の学校を、点数と内訳つきで返す", () => {
    const schools = [
      school("A", { access: { schoolBus: { available: true, stations: [] } }, basic: { establishment: "私立" } }),
      school("B", { access: { schoolBus: { available: false, stations: [] } }, basic: { establishment: "私立" } }),
    ];
    const sel = selection({ conditions: [cond("establishment", { anyOf: ["私立"] }, "must"), cond("schoolBus", { wanted: true }, "want", 5)] });
    const r = send("結果", idle, sel, schools);
    // 上位校は、カード（別のメッセージ）で出すため、文面は補足だけ。内訳は、保存する結果（snapshot）に入る
    expect(r.reply).toContain("【上位2校は、上のカードです】");
    expect(r.snapshot.top3.map((e) => e.name)).toEqual(["A小学校", "B小学校"]);
    expect(r.snapshot.top3[0].score).toBe(100);
    expect(r.snapshot.top3[0].breakdown.some((b) => b.label === "スクールバス" && b.points === 100)).toBe(true);
    // カードを使わない文面（アプリ以外の表示）は、従来どおり、点数と内訳を文字で出す
    const verbose = formatResults({ result: computeResults({ selection: sel, schools }), selection: sel });
    expect(verbose).toContain("【条件に合う上位2校】");
    expect(verbose).toContain("1位 A小学校（100点）");
    expect(verbose).toContain("◎ スクールバス 100点");
    expect(verbose).toContain("確認できた希望: 100%");
  });

  it("「結果」: 学校データの画像と出典のURLを、保存する結果へ含める（examination#922）", () => {
    const image = { url: "https://img.example.jp/a.jpg", pageUrl: "https://a.example.jp/", credit: "A小学校公式サイト", checkedAt: "2026-12-06" };
    const schools = [{ ...school("A", { basic: { establishment: "私立" } }), image, sources: [{ type: "web", url: "https://src.example.jp/a" }] }, school("B", { basic: { establishment: "私立" } })];
    const sel = selection({ conditions: [cond("establishment", { anyOf: ["私立"] }, "must")] });
    const { top3 } = send("結果", idle, sel, schools).snapshot;
    expect(top3[0].image).toEqual(image);
    expect(top3[0].placeId).toBeNull();
    expect(top3[0].mapUrl).toBeNull();
    expect(top3[0].sourceUrl).toBe("https://src.example.jp/a");
    expect(top3[1].image).toBeNull();
    expect(top3[1].sourceUrl).toBeNull();
  });
});

describe("formatResults", () => {
  const run = (schools, conditions, extra = {}) => {
    const sel = selection({ conditions, ...extra });
    return formatResults({ result: computeResults({ selection: sel, schools }), selection: sel });
  };

  it("必須を満たす学校が無ければ、そう伝え、外れた学校と理由を示す", () => {
    const text = run([school("A", { basic: { establishment: "公立" } })], [cond("establishment", { anyOf: ["私立"] }, "must")]);
    expect(text).toContain("見つかりませんでした");
    expect(text).toContain("A小学校（設置形態）");
  });

  it("外れた学校が多いと、5校までを示し、残りを「ほか」にまとめる", () => {
    const schools = Array.from({ length: 7 }, (_, i) => school(`S${i}`, { basic: { establishment: "公立" } }));
    expect(run(schools, [cond("establishment", { anyOf: ["私立"] }, "must")])).toContain("ほか2校");
  });

  it("未確認の項目は、「？」と「未確認」で示す。必須で未確認なら、注意を添える", () => {
    const text = run([school("A")], [cond("schoolBus", { wanted: true }), cond("juniorHighExamSupport", { wanted: true }, "must")]);
    expect(text).toContain("？ スクールバス（未確認）");
    expect(text).toContain("点数なし");
    expect(text).toContain("必須のうち未確認: 中学受験サポート");
  });

  it("通学時間の条件があり、通学時間が未登録なら、概算を案内する。概算を含むなら、目安と伝える", () => {
    const conditions = [cond("commuteTime", { maxMinutes: 60 })];
    expect(run([school("A")], conditions)).toContain("「概算」と送ると");
    const estimated = run([school("A")], conditions, { commute: { A: { minutes: 30, route: "", status: "概算" } } });
    expect(estimated).toContain("AIの概算を含みます");
    const confirmed = run([school("A")], conditions, { commute: { A: { minutes: 30, route: "", status: "確認済" } } });
    expect(confirmed).not.toContain("AIの概算を含みます");
  });

  it("凡例と、データの確認を促す注意を添える", () => {
    expect(run([school("A")], [cond("schoolBus", { wanted: true })])).toContain("◎満たす △一部 ×満たさない ？未確認");
  });
});

describe("describeCondition", () => {
  it("すべての条件を、読める文にできる", () => {
    const samples = [
      cond("commuteTime", { maxMinutes: 45 }, "must"),
      cond("schoolBus", { wanted: true }),
      cond("establishment", { anyOf: ["国立", "私立"] }),
      cond("coeducation", { anyOf: ["共学"] }),
      cond("coeducation", { anyOf: ["男子校", "女子校"] }),
      cond("philosophyTags", { anyOf: ["少人数"] }),
      cond("internalRate", { minPercent: 80 }),
      cond("juniorHighExamSupport", { wanted: true }),
      cond("examsExclude", { exams: ["ペーパー"] }),
      cond("parentInterview", { wanted: false }),
      cond("religion", { anyOf: ["なし"] }),
    ];
    const texts = samples.map(describeCondition);
    expect(texts[0]).toBe("必須 通学時間: 45分以内");
    expect(texts[4]).toContain("別学");
    expect(texts[9]).toContain("ない");
    expect(texts.every((t) => !t.includes("undefined"))).toBe(true);
  });
});

describe("quickReplyChoices（クイックリプライの選択肢）", () => {
  it("会話がないときは、選択肢なし", () => {
    expect(quickReplyChoices(null)).toEqual([]);
  });

  it("メニューでは、各コマンドを出す", () => {
    expect(quickReplyChoices({ step: "menu" })).toEqual(["診断", "条件", "結果", "パートナー", "概算", "最寄駅", "設定", "終了"]);
  });

  it("最寄駅の入力（自由入力）では、選択肢なし", () => {
    expect(quickReplyChoices({ step: "station" })).toEqual([]);
  });

  it("性別では、女子・男子・スキップ", () => {
    expect(quickReplyChoices({ step: "gender" })).toEqual(["女子", "男子", "どちらでもよい"]);
  });

  it("重み付けでは、必須と希望1〜5", () => {
    expect(quickReplyChoices({ step: "cond_level" })).toEqual(["必須", "希望1", "希望2", "希望3", "希望4", "希望5", "メニュー"]);
  });

  it("条件の質問ごとに、その質問の選択肢とスキップを出す", () => {
    const index = (key) => QUESTIONS.findIndex((q) => q.key === key);
    expect(quickReplyChoices({ step: "cond_params", condIndex: index("commuteTime") })).toEqual(["30", "45", "60", "90", "どちらでもよい", "メニュー"]);
    expect(quickReplyChoices({ step: "cond_params", condIndex: index("establishment") })).toEqual(["国立", "私立", "公立", "どちらでもよい", "メニュー"]);
    expect(quickReplyChoices({ step: "cond_params", condIndex: index("parentInterview") })).toEqual(["ある", "ない", "どちらでもよい", "メニュー"]);
  });

  it("どの状態でも、LINEの上限（13個）以内で、各ボタンの言葉は、その質問の入力として受け付けられる", () => {
    for (let condIndex = 0; condIndex < QUESTIONS.length; condIndex += 1) {
      const choices = quickReplyChoices({ step: "cond_params", condIndex });
      expect(choices.length).toBeLessThanOrEqual(13);
      for (const text of choices) {
        if (["どちらでもよい", "メニュー"].includes(text)) continue;
        expect(QUESTIONS[condIndex].parse(text).error).toBeUndefined();
      }
    }
  });
});

describe("価値観診断（examination#941）", () => {
  it("最寄駅が無くても、「診断」で始められる。前提を伝え、子どもの様子を聞く", () => {
    const r = send("診断", null, selection({ nearestStation: "" }));
    expect(r.state.step).toBe("diag");
    expect(r.reply).toContain("答えは、決まっていなくて大丈夫");
    expect(quickReplyChoices(r.state)).toContain("スキップ");
  });

  it("会話中は、診断の返信と選択肢を返す。回答は、values.diagnosis として保存する変更になる", () => {
    const started = send("診断", null, selection());
    const noted = send("電車が好き", started.state);
    expect(noted.patch.values.diagnosis.childNote).toBe("電車が好き");
    expect(noted.state.step).toBe("diag");
    expect(quickReplyChoices(noted.state)).toContain("わからない");
    expect(noted.reply).toContain("1. ");
  });

  it("メニューから「診断」でも始められる。診断の途中で「メニュー」を送ると、メニューへ戻る（保存済みの回答は、残る）", () => {
    const menu = send("メニュー", send("診断", null, selection()).state);
    expect(menu.state.step).toBe("menu");
    const again = send("診断", menu.state, selection());
    expect(again.state.step).toBe("diag");
  });

  it("診断を終えると、メニューへ戻る（exit）", () => {
    const state = { step: "diag", condIndex: 0, pending: null, skipped: [], diag: { phase: "suggest", pending: null, choices: ["はい", "あとで"] } };
    const r = send("あとで", state);
    expect(r.state.step).toBe("menu");
    expect(r.reply).toContain("保存しました");
  });

  it("メニューの案内に「診断」がある", () => {
    expect(MENU).toContain("「診断」");
  });
});

describe("結果に、価値観との相性を載せる（examination#944）", () => {
  const diag = { answers: { "s-class-style": "b", "s-science": "a", "s-home": "a" } };
  it("診断をしていれば、上位校に values（相性）が付く。診断が無ければ null", () => {
    const sel = selection({ conditions: [cond("establishment", { anyOf: ["私立"] })] });
    const withDiag = { ...sel, values: { parent: null, child: null, diagnosis: buildDiagnosis(diag) } };
    const schools = [school("A", { basic: { establishment: "私立" }, philosophy: { summary: null, tags: ["探究・科学"] } })];
    const make = (selection) => buildResultSnapshot({ result: computeResults({ selection, schools }), selection, schools });
    expect(make(withDiag).top3[0].values).toMatchObject({ score: 100, fits: ["STEM・探究教育"] });
    expect(make(sel).top3[0].values).toBeNull();
  });
});

describe("結果に、子どもの様子と学校の特色の結びつけを載せる（examination#1196）", () => {
  const sel = selection({ conditions: [cond("establishment", { anyOf: ["私立"] })] });
  const schools = [school("A", { basic: { establishment: "私立" }, philosophy: { summary: null, tags: ["探究・科学"] } })];
  const make = (selection) => buildResultSnapshot({ result: computeResults({ selection, schools }), selection, schools }).top3[0];
  it("子どもの様子に、学校の特色と結びつく言葉があれば、childHint（言葉と領域）が付く。文の全体は、残さない", () => {
    const diagnosis = buildDiagnosis({ answers: { "s-class-style": "b", "s-science": "a", "s-home": "a" }, childNote: "電車が大好きで、毎日図鑑を見ています" });
    const entry = make({ ...sel, values: { parent: null, child: null, diagnosis } });
    expect(entry.childHint).toEqual({ words: ["電車", "図鑑"], fits: ["STEM・探究教育"] });
    expect(JSON.stringify(entry)).not.toContain("毎日図鑑を見ています");
  });
  it("子どもの様子が無い・言葉が当たらない・診断が無いときは null", () => {
    expect(make(sel).childHint).toBeNull();
    const noMatch = buildDiagnosis({ answers: { "s-science": "a" }, childNote: "よく笑う子です" });
    expect(make({ ...sel, values: { parent: null, child: null, diagnosis: noMatch } }).childHint).toBeNull();
  });
});

describe("結果に、年間の学費を載せる（examination#986）", () => {
  it("上位校に cost（年額・年度）が付く。分からない学校は null", () => {
    const sel = selection({ conditions: [cond("establishment", { anyOf: ["私立"] })] });
    const schools = [
      { ...school("A", { basic: { establishment: "私立" } }), cost: { annualTotal: 824000, year: "2026年度" } },
      school("B", { basic: { establishment: "私立" } }),
    ];
    const snapshot = buildResultSnapshot({ result: computeResults({ selection: sel, schools }), selection: sel, schools });
    const byId = Object.fromEntries(snapshot.top3.map((e) => [e.schoolId, e]));
    expect(byId.A.cost).toEqual({ annualTotal: 824000, year: "2026年度" });
    expect(byId.B.cost).toBeNull();
  });
});


describe("1つの項目の見直し（examination#1204）", () => {
  it("「条件を見直す:項目名」で、その項目だけを聞き直す。いまの設定も添える", () => {
    const sel = selection({ conditions: [cond("establishment", { anyOf: ["国立"] }, "must")] });
    const r = send("条件を見直す:設置形態", null, sel);
    expect(r.state).toMatchObject({ step: "cond_params", condIndex: keyIndex("establishment"), single: true });
    expect(r.reply).toContain("【見直し】");
    expect(r.reply).toContain("いまの設定:");
    expect(r.patch).toBeNull();
  });
  it("条件に無い項目は、「いまは、この項目を条件にしていません」と添える。全角のコロンでも、受け付ける", () => {
    const r = send("条件を見直す：スクールバス", null, selection({ conditions: [cond("establishment", { anyOf: ["私立"] })] }));
    expect(r.reply).toContain("いまは、この項目を条件にしていません");
    expect(r.state.condIndex).toBe(keyIndex("schoolBus"));
  });
  it("知らない項目名は、聞き直さず、案内を返す", () => {
    const r = send("条件を見直す:存在しない項目", null);
    expect(r.reply).toContain("見つかりませんでした");
    expect(r.state.step).toBe("menu");
  });
  it("答えて、必須か希望かを選ぶと、保存して終える。続きの質問へは進まない", () => {
    const first = send("条件を見直す:スクールバス", null, selection());
    const params = send("はい", first.state, selection());
    expect(params.state.step).toBe("cond_level");
    const done = send("必須", params.state, selection());
    expect(done.patch.conditions).toEqual([expect.objectContaining({ key: "schoolBus", kind: "must" })]);
    expect(done.state).toMatchObject({ step: "menu", single: false });
    expect(done.reply).toContain("保存しました");
    expect(done.reply).not.toContain("【");
  });
  it("「どちらでもよい」と答えると、その条件を外して終える", () => {
    const sel = selection({ conditions: [cond("schoolBus", { wanted: true })] });
    const first = send("条件を見直す:スクールバス", null, sel);
    const done = send("どちらでもよい", first.state, sel);
    expect(done.patch.conditions).toEqual([]);
    expect(done.state).toMatchObject({ step: "menu", single: false });
    expect(done.reply).toContain("使わないことにしました");
  });
  it("見直しの質問にも、選択肢（クイックリプライ）が付く", () => {
    const first = send("条件を見直す:スクールバス", null, selection());
    expect(quickReplyChoices(first.state)).toContain("どちらでもよい");
  });
});


describe("診断の志向の、1つの領域の見直し（examination#1210）", () => {
  const diagnosis = buildDiagnosis({ answers: { "s-exam": "b", "s-homework": "b", "s-class-style": "b" }, levels: { academics: "avoid" } });
  const sel = selection({ values: { parent: null, child: null, diagnosis } });

  it("「志向を見直す:領域名」で、その領域の、いまの扱いを示し、選択肢を出す。確信度が高い領域は、必須・避けたいも選べる", () => {
    const r = send("志向を見直す:学力・進学実績", null, sel);
    expect(r.reply).toContain("いまは「避けたい」");
    expect(r.state).toMatchObject({ step: "value_level", valueKey: "academics" });
    expect(quickReplyChoices(r.state)).toEqual(expect.arrayContaining(["必須", "希望", "避けたい", "指定しない"]));
  });
  it("確信度が高くない領域は、必須・避けたいを出さない（診断の規則と同じ）", () => {
    const r = send("志向を見直す:英語・国際教育", null, sel);
    expect(r.state.valueChoices).toEqual(["希望", "指定しない"]);
  });
  it("選ぶと、その領域だけを変えて保存する（ほかの領域・回答は、そのまま）", () => {
    const first = send("志向を見直す:学力・進学実績", null, sel);
    const done = send("希望", first.state, sel);
    expect(done.patch.values.diagnosis.levels).toEqual({ academics: "want" });
    expect(done.patch.values.diagnosis.answers).toEqual(diagnosis.answers);
    expect(done.state).toMatchObject({ step: "menu", valueKey: null });
    expect(done.reply).toContain("保存しました");
  });
  it("「指定しない」で、その領域の指定を外す", () => {
    const first = send("志向を見直す:学力・進学実績", null, sel);
    const done = send("指定しない", first.state, sel);
    expect(done.patch.values.diagnosis.levels).toEqual({});
  });
  it("選択肢にないことばは、保存せず、聞き直す", () => {
    const first = send("志向を見直す:学力・進学実績", null, sel);
    const again = send("たぶん", first.state, sel);
    expect(again.patch).toBeNull();
    expect(again.state.step).toBe("value_level");
    expect(again.reply).toContain("次から選んでください");
  });
  it("診断が無い・知らない領域のときは、案内を返す", () => {
    expect(send("志向を見直す:学力・進学実績", null, selection()).reply).toContain("価値観診断が、まだありません");
    expect(send("志向を見直す:存在しない", null, sel).reply).toContain("見つかりませんでした");
  });
});
