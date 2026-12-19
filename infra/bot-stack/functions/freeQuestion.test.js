import { describe, it, expect, vi } from "vitest";
import { looksLikeSchoolQuestion, findMentionedSchools, buildSchoolContext, buildResultContext, buildSystemPrompt, answerFreeQuestion, askFreeQuestion, normalizeHistory, nextHistory, nameVariants, MAX_HISTORY_TURNS, MAX_INPUT_CHARS, MAX_REPLY_CHARS } from "./freeQuestion.js";

// 受験や学校についての、自由な質問（examination#1017。段階1）

const seijo = {
  id: "seijo",
  name: "成城学園初等学校",
  aliases: ["成城学園初等部"],
  area: "東京都世田谷区",
  basic: { establishment: "私立", coeducation: "共学", religion: null },
  philosophy: { summary: "個性尊重を柱にする", tags: [] },
  access: { stations: [{ station: "成城学園前", line: "小田急小田原線", walkMinutes: 10 }], schoolBus: { available: false } },
  progression: { internalRate: 92, attitude: "内部進学が大半" },
  admission: { year: "2026年度入学", capacity: "男女各約34名", fee: 30000, exams: ["面接", "行動観察"], parentInterview: true, schedule: "11月上旬" },
  cost: { annualTotal: 1194000, year: "2027年度入学", items: "授業料など" },
  sources: [{ type: "web", retrievedOn: "2026-12-06" }, { type: "web", retrievedOn: "2026-12-10" }],
};
const kunimoto = { id: "kunimoto", name: "国本小学校", area: "東京都世田谷区", basic: {}, access: {}, progression: {}, admission: {}, sources: [{ type: "web", retrievedOn: "2026-12-06" }] };
const teikyo = { id: "teikyo", name: "帝京大学小学校", basic: {}, access: {}, progression: {}, admission: {}, sources: [{ type: "web", retrievedOn: "2026-12-06" }] };
const schools = [seijo, kunimoto, teikyo];

describe("findMentionedSchools（質問に出た学校の特定）", () => {
  it("校名・別名・短い呼び名で見つける", () => {
    expect(findMentionedSchools("成城学園初等学校はどんな学校？", schools).map((s) => s.id)).toEqual(["seijo"]);
    expect(findMentionedSchools("成城学園初等部について", schools).map((s) => s.id)).toEqual(["seijo"]);
    expect(findMentionedSchools("成城学園は、どんな雰囲気？", schools).map((s) => s.id)).toEqual(["seijo"]);
    expect(findMentionedSchools("国本と帝京大学の違いは？", schools).map((s) => s.id).sort()).toEqual(["kunimoto", "teikyo"]);
  });

  it("出ていなければ、空。短すぎる呼び名（1文字）では、一致させない", () => {
    expect(findMentionedSchools("入試の前の日は何をする？", schools)).toEqual([]);
    expect(findMentionedSchools("国は？", [{ ...kunimoto, name: "国小学校", aliases: [] }])).toEqual([]);
  });

  it("最大3校まで", () => {
    const many = ["アルファ小学校", "ベータ小学校", "ガンマ小学校", "デルタ小学校"].map((name, i) => ({ id: `s${i}`, name }));
    expect(findMentionedSchools("アルファ小学校とベータ小学校とガンマ小学校とデルタ小学校", many)).toHaveLength(3);
  });

  it("nameVariants は、校名の末尾（小学校・初等部など）を除いた呼び名も持つ", () => {
    expect(nameVariants(seijo)).toEqual(expect.arrayContaining(["成城学園初等学校", "成城学園初等部", "成城学園"]));
  });
});

describe("buildSchoolContext（根拠データ）", () => {
  it("確認できた項目と、取得日（最新）を載せ、未確認の項目は「未確認」と明示する", () => {
    const text = buildSchoolContext(seijo);
    expect(text).toContain("成城学園初等学校（東京都世田谷区）");
    expect(text).toContain("成城学園前駅（小田急小田原線） 徒歩10分");
    expect(text).toContain("スクールバス: なし");
    expect(text).toContain("約92%");
    expect(text).toContain("面接・行動観察");
    expect(text).toContain("保護者面接 あり");
    expect(text).toContain("約1194000円");
    expect(text).toContain("データの取得日: 2026-12-10");
    const unknown = buildSchoolContext(kunimoto);
    expect(unknown).toContain("最寄駅: 未確認");
    expect(unknown).toContain("スクールバス: 未確認");
    expect(unknown).toContain("率は未確認");
    expect(unknown).toContain("年間の学費: 未確認");
  });
});

describe("buildSystemPrompt", () => {
  it("断定しない・出典と取得日・範囲外は戻す・個人情報を聞かない、を指示する", () => {
    const prompt = buildSystemPrompt({ schools: [seijo] });
    expect(prompt).toContain("300字程度");
    expect(prompt).toContain("書かれていないことは");
    expect(prompt).toContain("取得日");
    expect(prompt).toContain("合否の見込み");
    expect(prompt).toContain("住所・氏名・子どもの個人情報は、聞かない");
    expect(prompt).toContain("成城学園初等学校");
  });

  it("学校が出ていないときは、学校の事実を答えず、案内するよう指示する", () => {
    const prompt = buildSystemPrompt({ schools: [] });
    expect(prompt).toContain("データのある学校の名前は出ていません");
    expect(prompt).not.toContain("■");
  });
});

describe("answerFreeQuestion", () => {
  const deps = (over = {}) => ({ schools, callGemini: vi.fn().mockResolvedValue("お答えです"), checkLimit: vi.fn().mockResolvedValue(true), dailyLimit: 100, ...over });

  it("学校データを根拠にして、AIへ渡し、返答を返す", async () => {
    const d = deps();
    const reply = await answerFreeQuestion({ text: "成城学園は、どんな雰囲気？", email: "a@example.com" }, d);
    expect(reply).toBe("お答えです");
    const messages = d.callGemini.mock.calls[0][0];
    expect(messages[0].role).toBe("system");
    expect(messages[0].content).toContain("成城学園初等学校");
    expect(messages[1]).toEqual({ role: "user", content: "成城学園は、どんな雰囲気？" });
    expect(d.checkLimit).toHaveBeenCalledWith("a@example.com");
  });

  it("上限に達していれば、AIを呼ばず、その旨を返す", async () => {
    const d = deps({ checkLimit: vi.fn().mockResolvedValue(false) });
    const reply = await answerFreeQuestion({ text: "質問", email: "a@example.com" }, d);
    expect(reply).toContain("上限（100回）に達しました");
    expect(d.callGemini).not.toHaveBeenCalled();
  });

  it("AIが失敗したら、失敗した旨を返す（例外にしない）", async () => {
    const d = deps({ callGemini: vi.fn().mockRejectedValue(new Error("boom")) });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const reply = await answerFreeQuestion({ text: "質問", email: "a@example.com" }, d);
    expect(reply).toContain("失敗しました");
    spy.mockRestore();
  });

  it("入力が空なら、null（AIも上限も使わない）", async () => {
    const d = deps();
    expect(await answerFreeQuestion({ text: "   ", email: "a@example.com" }, d)).toBeNull();
    expect(d.checkLimit).not.toHaveBeenCalled();
  });

  it("長い入力は、切り詰めて渡す。長い返答も、切り詰める", async () => {
    const d = deps({ callGemini: vi.fn().mockResolvedValue("あ".repeat(MAX_REPLY_CHARS + 50)) });
    const reply = await answerFreeQuestion({ text: "い".repeat(MAX_INPUT_CHARS + 100), email: "a@example.com" }, d);
    expect(d.callGemini.mock.calls[0][0][1].content).toHaveLength(MAX_INPUT_CHARS);
    expect(reply).toHaveLength(MAX_REPLY_CHARS + 1);
    expect(reply.endsWith("…")).toBe(true);
  });
});

describe("askFreeQuestion（直近の往復の文脈。examination#1175）", () => {
  const deps = (over = {}) => ({ schools, callGemini: vi.fn().mockResolvedValue("お答えです"), checkLimit: vi.fn().mockResolvedValue(true), dailyLimit: 100, ...over });

  it("直近の往復を、system の後ろ、新しい質問の前に、AIへ渡す。答えを足した往復を返す", async () => {
    const d = deps();
    const history = [{ q: "国本小学校は、どんな学校？", a: "データによると…" }];
    const result = await askFreeQuestion({ text: "そこは、スクールバスはある？", email: "a@example.com", history }, d);
    const messages = d.callGemini.mock.calls[0][0];
    expect(messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(messages[1].content).toBe("国本小学校は、どんな学校？");
    expect(messages[3].content).toBe("そこは、スクールバスはある？");
    expect(result.ok).toBe(true);
    expect(result.history).toEqual([...history, { q: "そこは、スクールバスはある？", a: "お答えです" }]);
  });

  it("直前の話題の学校も、根拠のデータに含める（今の質問に、学校名が無くても）", async () => {
    const d = deps();
    await askFreeQuestion({ text: "そこは、どう？", email: "a@example.com", history: [{ q: "国本小学校について", a: "…" }] }, d);
    expect(d.callGemini.mock.calls[0][0][0].content).toContain("国本小学校");
  });

  it("往復は、最大3つ。古いものから捨てる。壊れた形は、無視する", () => {
    const four = [1, 2, 3, 4].map((n) => ({ q: `q${n}`, a: `a${n}` }));
    expect(normalizeHistory(four).map((t) => t.q)).toEqual(["q2", "q3", "q4"]);
    expect(nextHistory(four, "q5", "a5").map((t) => t.q)).toEqual(["q3", "q4", "q5"]);
    expect(normalizeHistory([{ q: 1 }, null, "x", { q: "ok", a: "ok" }])).toEqual([{ q: "ok", a: "ok" }]);
    expect(normalizeHistory(undefined)).toEqual([]);
    expect(MAX_HISTORY_TURNS).toBe(3);
  });

  it("上限・エラーでは、ok: false。文脈（直近の往復）は、そのまま返す（足さない）", async () => {
    const history = [{ q: "前の質問", a: "前の答え" }];
    const limited = await askFreeQuestion({ text: "質問", email: "a@example.com", history }, deps({ checkLimit: vi.fn().mockResolvedValue(false) }));
    expect(limited).toMatchObject({ ok: false, history });
    expect(limited.text).toContain("上限（100回）");
    const failed = await askFreeQuestion({ text: "質問", email: "a@example.com", history }, deps({ callGemini: vi.fn().mockRejectedValue(new Error("boom")) }));
    expect(failed).toMatchObject({ ok: false, history });
    expect(failed.text).toContain("回答の生成に失敗しました");
  });

  it("入力が空なら null。文脈なしの answerFreeQuestion は、従来どおり、文だけを返す", async () => {
    expect(await askFreeQuestion({ text: "  ", email: "a@example.com" }, deps())).toBeNull();
    expect(await answerFreeQuestion({ text: "質問", email: "a@example.com" }, deps())).toBe("お答えです");
  });
});


describe("looksLikeSchoolQuestion（examination#1201）", () => {
  it("学校名・受験の話題のことばを含む発言は、学校についての質問とみなす", () => {
    expect(looksLikeSchoolQuestion("成城学園の雰囲気は？", [seijo])).toBe(true);
    expect(looksLikeSchoolQuestion("小学校受験の面接で聞かれることは？", [seijo])).toBe(true);
    expect(looksLikeSchoolQuestion("学費はどのくらい？", [])).toBe(true);
  });
  it("あいさつ・独り言など、したいことが読み取れない発言は、質問とみなさない", () => {
    for (const text of ["こんにちは", "ありがとう", "うーん", "今日は雨ですね", "", "  ", null, undefined]) {
      expect(looksLikeSchoolQuestion(text, [seijo])).toBe(false);
    }
  });
});


describe("学校名の別の呼び名（examination#1201）", () => {
  const school = (name, aliases = []) => ({ ...teikyo, id: name, name, aliases });
  const ids = (text, list) => findMentionedSchools(text, list).map((x) => x.id);

  it("帝京大学小学校は、「帝京」「帝京小学校」「帝京大学」でも見つかる", () => {
    const list = [school("帝京大学小学校")];
    for (const text of ["帝京について教えて", "帝京小学校の入試は？", "帝京大学の雰囲気は？", "帝京大学小学校の学費は？"]) {
      expect(ids(text, list)).toEqual(["帝京大学小学校"]);
    }
  });
  it("大学・学園・学院・付属などを、順に除いた呼び名を持つ", () => {
    expect(nameVariants(school("文教大学付属小学校"))).toEqual(expect.arrayContaining(["文教大学付属", "文教大学", "文教", "文教小学校"]));
    expect(nameVariants(school("立教女学院小学校"))).toEqual(expect.arrayContaining(["立教女学院", "立教", "立教小学校"]));
    expect(nameVariants(school("成城学園初等学校"))).toEqual(expect.arrayContaining(["成城学園", "成城", "成城小学校", "成城学園小学校"]));
  });
  it("「学部」まで除いて、中途半端な呼び名（玉川学園小）にしない", () => {
    const variants = nameVariants(school("玉川学園小学部"));
    expect(variants).toEqual(expect.arrayContaining(["玉川学園", "玉川"]));
    expect(variants).not.toContain("玉川学園小");
  });
  it("一般的すぎることば（国立・私立など）は、呼び名にしない。国立と私立の違いを聞いても、国立学園を拾わない", () => {
    const list = [school("国立学園小学校")];
    expect(nameVariants(list[0])).not.toContain("国立");
    expect(ids("国立と私立の違いは？", list)).toEqual([]);
    expect(ids("国立学園について教えて", list)).toEqual(["国立学園小学校"]);
  });
  it("短い呼び名が、複数の学校に当てはまるときは、どれも拾う（最大3校）", () => {
    const list = [school("明星学園小学校"), school("明星小学校")];
    expect(ids("明星の違いは？", list).sort()).toEqual(["明星学園小学校", "明星小学校"]);
  });
  it("別の学校の正式な校名と同じ呼び名は、その学校のものにしない。正式な校名で聞けば、その学校だけを拾う", () => {
    const list = [school("明星学園小学校"), school("明星小学校"), school("立教女学院小学校"), school("立教小学校")];
    expect(ids("明星小学校の学費は？", list)).toEqual(["明星小学校"]);
    expect(ids("明星学園小学校の学費は？", list)).toEqual(["明星学園小学校"]);
    expect(ids("立教女学院小学校の入試は？", list)).toEqual(["立教女学院小学校"]);
    expect(ids("立教小学校の入試は？", list)).toEqual(["立教小学校"]);
  });
  it("両方の名前を挙げたときは、両方を拾う（立教と立教女学院）", () => {
    const list = [school("立教女学院小学校"), school("立教小学校")];
    expect(ids("立教と立教女学院の違いは？", list).sort()).toEqual(["立教女学院小学校", "立教小学校"]);
  });
  it("学校名を含む質問は、学校の話題として、質問とみなす（帝京）", () => {
    expect(looksLikeSchoolQuestion("帝京ってどんな感じ？", [school("帝京大学小学校")])).toBe(true);
  });
});


describe("直近の学校選びの結果を、答えの根拠にする（examination#1318。#834の残り）", () => {
  const latestResult = {
    top3: [
      { schoolId: "seijo", name: "成城学園初等学校", score: 82, breakdown: [{ label: "共学", kind: "must", status: "met" }, { label: "最寄駅から近い", kind: "want", status: "partial", points: 6 }, { label: "スクールバス", kind: "want", status: "unknown", points: null }] },
      { schoolId: "kunimoto", name: "国本小学校", score: 70, breakdown: [{ label: "共学", kind: "must", status: "unmet" }] },
    ],
  };
  const deps = (reply = "答えです") => {
    const callGemini = vi.fn(async () => reply);
    return { callGemini, deps: { schools, callGemini, checkLimit: async () => true, dailyLimit: 20 } };
  };
  const systemOf = (callGemini) => callGemini.mock.calls[0][0][0].content;

  it("条件ごとの照合（満たす・一部・未確認と、点数）を、文にする", () => {
    const text = buildResultContext(latestResult.top3[0]);
    expect(text).toContain("82点");
    expect(text).toContain("共学（必須）: 満たす");
    expect(text).toContain("最寄駅から近い（希望）: 一部満たす 6点");
    expect(text).toContain("スクールバス（希望）: 未確認");
  });

  it("学校名が無くても、「この学校」「弱み」のように結果を指せば、上位3校のデータと照合を渡す", async () => {
    const { callGemini, deps: d } = deps();
    await askFreeQuestion({ text: "この学校の弱みは？", email: "a@example.com", latestResult }, d);
    const system = systemOf(callGemini);
    expect(system).toContain("成城学園初等学校");
    expect(system).toContain("国本小学校");
    expect(system).not.toContain("帝京大学小学校");
    expect(system).toContain("条件との照合（直近の学校選びの結果。82点）");
  });

  it("学校名があれば、その学校だけを対象にし、上位校に入っていれば、照合も渡す", async () => {
    const { callGemini, deps: d } = deps();
    await askFreeQuestion({ text: "成城学園初等学校の通学は？", email: "a@example.com", latestResult }, d);
    const system = systemOf(callGemini);
    expect(system).toContain("条件との照合（直近の学校選びの結果。82点）");
    expect(system).not.toContain("国本小学校");
  });

  it("結果を指すことばも、学校名も無ければ、結果は渡さない", async () => {
    const { callGemini, deps: d } = deps();
    await askFreeQuestion({ text: "面接の前日は、どう過ごす？", email: "a@example.com", latestResult }, d);
    const system = systemOf(callGemini);
    expect(system).not.toContain("条件との照合（直近の学校選びの結果");
    expect(system).toContain("データのある学校の名前は出ていません");
  });

  it("直近の結果が無い・形が壊れていても、これまでどおり答える", async () => {
    for (const bad of [null, undefined, {}, { top3: "x" }, { top3: [null, {}] }]) {
      const { callGemini, deps: d } = deps();
      const result = await askFreeQuestion({ text: "この学校の弱みは？", email: "a@example.com", latestResult: bad }, d);
      expect(result.ok).toBe(true);
      expect(systemOf(callGemini)).not.toContain("条件との照合（直近");
    }
  });
});
