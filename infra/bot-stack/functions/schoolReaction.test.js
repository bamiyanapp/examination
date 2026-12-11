import { describe, it, expect, vi } from "vitest";
import { applySchoolReaction, parseReactionPostback, postbackData, weightsOf, REACTION_BUTTONS } from "./schoolReaction.js";
import { buildDiagnosis, recordSchoolReaction, emptyDiagnosis } from "./schoolData/valuesDiagnosis.js";

// 結果カードの反応ボタン（examination#1122。段階3b-1）

const tagged = { id: "inq", name: "探究の学校", philosophy: { tags: ["探究・科学", "自然・体験"] } };
const untagged = { id: "none", name: "データの少ない学校", philosophy: null };
const schools = [tagged, untagged];

// 本物の検証（buildDiagnosis）を通す、簡易のapplyChanges
const applyChanges = (selection, patch) => ({ ...selection, values: { ...selection.values, diagnosis: buildDiagnosis(patch.values.diagnosis) } });

function deps(selection = { values: { parent: null, child: null } }) {
  const saved = [];
  return {
    saved,
    schools,
    getSelection: vi.fn().mockResolvedValue(selection),
    applyChanges,
    saveSelection: vi.fn(async (fields) => saved.push(fields)),
  };
}

describe("parseReactionPostback / postbackData", () => {
  it("往復できる。形式が違えば null", () => {
    for (const { value } of REACTION_BUTTONS) expect(parseReactionPostback(postbackData(value, "inq"))).toEqual({ value, schoolId: "inq" });
    expect(parseReactionPostback("other:data")).toBeNull();
    expect(parseReactionPostback("school-reaction:bogus:inq")).toBeNull();
    expect(parseReactionPostback(undefined)).toBeNull();
  });
});

describe("weightsOf", () => {
  it("学校の特色の領域だけ。タグが無い学校は、空", () => {
    expect(weightsOf(tagged)).toEqual({ stem: 2, nature: 2 });
    expect(weightsOf(untagged)).toEqual({});
  });
});

describe("applySchoolReaction", () => {
  it("◎で、学校の特色の領域の重視度が上がり、傾向を返す。診断が無くても、押せる", async () => {
    const d = deps();
    const reply = await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "love" }, d);
    expect(reply).toContain("「探究の学校」への反応を、◎（いい）として記録しました。");
    expect(reply).toContain("いまの傾向: STEM・探究教育・自然・体験教育を、大切にしたいようです。");
    const diagnosis = d.saved[0].values.diagnosis;
    expect(diagnosis.schoolReactions.inq).toEqual({ value: "love", weights: { stem: 2, nature: 2 } });
    expect(diagnosis.profile.importance.stem).toBeGreaterThan(65);
    expect(d.saved[0]).toMatchObject({ familySlug: "f", email: "a@example.com", updatedBy: "a@example.com" });
  });

  it("×で、重視度が下がる。同じ学校への反応は、置き換える", async () => {
    const first = deps();
    await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "love" }, first);
    const second = deps({ values: { parent: null, child: null, diagnosis: first.saved[0].values.diagnosis } });
    await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "no" }, second);
    const diagnosis = second.saved[0].values.diagnosis;
    expect(Object.keys(diagnosis.schoolReactions)).toEqual(["inq"]);
    expect(diagnosis.schoolReactions.inq.value).toBe("no");
    expect(diagnosis.profile.importance.stem).toBeLessThan(50);
  });

  it("×を重ねて、この学校の特色の領域が、はっきり弱くなったら、Avoid（避けたい）に設定できる旨を案内する", async () => {
    const schoolsMany = [
      { id: "s1", name: "探究の学校1", philosophy: { tags: ["探究・科学"] } },
      { id: "s2", name: "探究の学校2", philosophy: { tags: ["探究・科学"] } },
      { id: "s3", name: "探究の学校3", philosophy: { tags: ["探究・科学"] } },
      { id: "s4", name: "探究の学校4", philosophy: { tags: ["探究・科学"] } },
    ];
    let selection = { values: { parent: null, child: null } };
    let reply = "";
    for (const id of ["s1", "s2", "s3", "s4"]) {
      const d = { ...deps(selection), schools: schoolsMany };
      reply = await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: id, value: "no" }, d);
      selection = { ...selection, values: d.saved[0].values };
    }
    expect(reply).toContain("避けたい傾向がはっきりしてきました");
    expect(reply).toContain("Avoid（避けたい）に設定できます");
  });

  it("◎や?では、Avoidの案内は出さない。確信度が足りない（×が少ない）ときも、出さない", async () => {
    expect(await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "love" }, deps())).not.toContain("Avoid");
    expect(await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "no" }, deps())).not.toContain("Avoid");
  });

  it("?わからないは、傾向を動かさない（反応は、保存する）", async () => {
    const d = deps();
    const reply = await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "unknown" }, d);
    expect(reply).toContain("?（わからない）");
    expect(reply).toContain("まだ、はっきりしません");
    expect(reply).toContain("「診断」と送ると、別の質問で、傾向を確かめられます");
    expect(d.saved[0].values.diagnosis.schoolReactions.inq).toEqual({ value: "unknown", weights: {} });
    expect(d.saved[0].results).toBeUndefined();
  });

  describe("傾向が変わったら、結果を更新して、履歴に残す", () => {
    const full = (id, name, tags) => ({
      id,
      name,
      basic: { establishment: "私立", coeducation: null, religion: null },
      philosophy: { summary: null, tags },
      access: { stations: null, schoolBus: null },
      life: { afterSchool: null, lunch: null, uniform: null },
      progression: { internalRate: null, internalRateScope: null, attitude: null, juniorHighExamSupport: null, note: null },
      admission: { year: null, capacity: null, fee: null, exams: null, parentInterview: null, competition: null, schedule: null, note: null },
    });
    const pool = [full("inq", "探究の学校", ["探究・科学", "自然・体験"]), full("other", "別の学校", null)];
    const withConditions = { values: { parent: null, child: null }, conditions: [{ key: "establishment", kind: "want", weight: 3, params: { anyOf: ["私立"] } }], commute: {}, results: [{ computedAt: "old", top3: [] }] };

    it("◎で傾向が変わり、条件があれば、結果を計算し直して、履歴の先頭に足す。上位校を案内する", async () => {
      const d = { ...deps(withConditions), schools: pool };
      const reply = await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "love" }, d);
      expect(reply).toContain("傾向が変わったため、結果を更新しました（");
      expect(reply).toContain("探究の学校");
      expect(reply).toContain("「結果」と送ると、最新のカードを見られます");
      const { results } = d.saved[0];
      expect(results).toHaveLength(2);
      expect(results[1].computedAt).toBe("old");
      expect(results[0].top3.map((e) => e.name)).toContain("探究の学校");
    });

    it("条件が未設定なら、結果は更新しない（反応と傾向だけ保存する）", async () => {
      const d = { ...deps({ values: { parent: null, child: null } }), schools: pool };
      const reply = await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "love" }, d);
      expect(reply).not.toContain("結果を更新しました");
      expect(d.saved[0].results).toBeUndefined();
    });

    it("教育内容のデータが少ない学校への反応は、傾向が動かないため、結果は更新しない", async () => {
      const d = { ...deps(withConditions), schools: pool };
      const reply = await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "other", value: "love" }, d);
      expect(reply).not.toContain("結果を更新しました");
      expect(d.saved[0].results).toHaveLength(1);
    });
  });

  it("教育内容のデータが少ない学校は、その旨を添える", async () => {
    const reply = await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "none", value: "love" }, deps());
    expect(reply).toContain("傾向には、あまり反映されません");
  });

  it("知らない学校は、保存せず、案内する", async () => {
    const d = deps();
    const reply = await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "ghost", value: "love" }, d);
    expect(reply).toContain("見つかりませんでした");
    expect(d.saveSelection).not.toHaveBeenCalled();
  });

  it("既存の診断（回答・学校像カードへの反応・子どもの様子）を、保ったまま、足す", async () => {
    const base = buildDiagnosis({ childNote: "電車が好き", answers: { "s-science": "a" }, order: ["s-science"], reactions: { "c-arts": "love" }, reactionOrder: ["c-arts"] });
    const d = deps({ values: { parent: null, child: null, diagnosis: base } });
    await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "love" }, d);
    const diagnosis = d.saved[0].values.diagnosis;
    expect(diagnosis.childNote).toBe("電車が好き");
    expect(diagnosis.answers).toEqual({ "s-science": "a" });
    expect(diagnosis.reactions).toEqual({ "c-arts": "love" });
    expect(diagnosis.schoolReactions.inq.value).toBe("love");
  });

  it("反応で確信度が下がり、確定済みのMust・Avoidが成り立たなくなったら、確定済みの値を外して保存する", async () => {
    const calls = [];
    const failingOnce = (selection, patch) => {
      calls.push(Object.keys(patch.values.diagnosis.levels ?? {}).length);
      if (Object.keys(patch.values.diagnosis.levels ?? {}).length > 0) throw new Error("stem: 確信度が高い領域だけ、Must・Avoidにできます");
      return applyChanges(selection, patch);
    };
    const d = { ...deps({ values: { parent: null, child: null, diagnosis: { levels: { stem: "must" } } } }), applyChanges: failingOnce };
    await applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "no" }, d);
    expect(calls).toEqual([1, 0]);
    expect(d.saveSelection).toHaveBeenCalledTimes(1);
  });

  it("他の保存のエラーは、そのまま投げる", async () => {
    const d = { ...deps(), applyChanges: () => { throw new Error("想定外"); } };
    await expect(applySchoolReaction({ familySlug: "f", email: "a@example.com", schoolId: "inq", value: "love" }, d)).rejects.toThrow("想定外");
  });
});

describe("recordSchoolReaction（診断の状態）", () => {
  it("検証する: 反応・領域・重み・学校の数", () => {
    const s = emptyDiagnosis();
    expect(() => recordSchoolReaction(s, "x", "bogus")).toThrow("反応が不正です");
    expect(() => recordSchoolReaction(s, "x", "love", { ghost: 1 })).toThrow("未知の領域");
    expect(() => recordSchoolReaction(s, "x", "love", { stem: 9 })).toThrow("0〜3");
    expect(() => recordSchoolReaction(s, "", "love")).toThrow("学校のid");
    let many = s;
    for (let i = 0; i < 60; i += 1) many = recordSchoolReaction(many, `s${i}`, "love", { stem: 1 });
    expect(() => recordSchoolReaction(many, "s60", "love")).toThrow("60校まで");
    expect(recordSchoolReaction(many, "s0", "no").schoolReactions.s0.value).toBe("no");
  });

  it("buildDiagnosis は、保存した学校への反応を、そのまま保つ（LINEの診断が、保存し直しても、消えない）", () => {
    const d = buildDiagnosis({ schoolReactions: { inq: { value: "love", weights: { stem: 2 } } } });
    expect(buildDiagnosis({ ...d }).schoolReactions).toEqual({ inq: { value: "love", weights: { stem: 2 } } });
  });
});
