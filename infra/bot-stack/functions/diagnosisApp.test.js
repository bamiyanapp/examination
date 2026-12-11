import { describe, it, expect } from "vitest";
import { currentStep, applyAnswer, toState } from "./diagnosisApp.js";
import { buildDiagnosis } from "./schoolData/valuesDiagnosis.js";

const answered = (saved, body) => buildDiagnosis(applyAnswer(saved, body).input);

describe("currentStep", () => {
  it("診断が無ければ、最初の場面の質問を返す。重み（weights）は、返さない", () => {
    const step = currentStep(null);
    expect(step.kind).toBe("scenario");
    expect(step.scenario.options.length).toBeGreaterThan(1);
    expect(JSON.stringify(step)).not.toContain("weights");
    expect(step.progress).toEqual({ answered: 0, reacted: 0 });
  });

  it("答えたあとは、保存した診断から、次の質問に進む（同じ質問を繰り返さない）", () => {
    const first = currentStep(null).scenario;
    const saved = answered(null, { kind: "scenario", id: first.id, value: first.options[0].id });
    const next = currentStep(saved);
    expect(next.progress.answered).toBe(1);
    if (next.kind === "scenario") expect(next.scenario.id).not.toBe(first.id);
  });

  it("「わからない」は、場面を変えて、1回だけ聞き直す（聞き直しの文言・rephrase: true）", () => {
    const first = currentStep(null).scenario;
    const saved = answered(null, { kind: "scenario", id: first.id, value: "unknown" });
    const step = currentStep(saved);
    expect(step.kind).toBe("scenario");
    expect(step.scenario.id).toBe(first.id);
    expect(step.scenario.rephrase).toBe(true);
  });

  it("質問を出し尽くす、または、確信が足りれば、終了と、プロフィールを返す", () => {
    let saved = null;
    for (let i = 0; i < 40; i += 1) {
      const step = currentStep(saved);
      if (step.kind === "done") {
        expect(step.profile.importance).toBeDefined();
        return;
      }
      const body = step.kind === "scenario"
        ? { kind: "scenario", id: step.scenario.id, value: step.scenario.options[0].id, rephrase: step.scenario.rephrase }
        : { kind: "card", id: step.card.id, value: "love" };
      saved = answered(saved, body);
    }
    throw new Error("診断が終わらなかった");
  });
});

describe("applyAnswer", () => {
  it("学校像カードへの反応を記録する。保存する入力に、既存の回答を保つ", () => {
    const first = currentStep(null).scenario;
    const saved = answered(null, { kind: "scenario", id: first.id, value: first.options[0].id });
    const { input } = applyAnswer(saved, { kind: "card", id: "c-inquiry", value: "love" });
    expect(input.reactions).toEqual({ "c-inquiry": "love" });
    expect(input.answers[first.id]).toBe(first.options[0].id);
  });

  it("不正な入力は、DiagnosisError（未知の質問・選択肢・反応・kind・オブジェクトでない）", () => {
    expect(() => applyAnswer(null, { kind: "scenario", id: "ghost", value: "a" })).toThrow("未知の質問");
    const first = currentStep(null).scenario;
    expect(() => applyAnswer(null, { kind: "scenario", id: first.id, value: "zzz" })).toThrow("選択肢が不正");
    expect(() => applyAnswer(null, { kind: "card", id: "c-inquiry", value: "meh" })).toThrow("反応が不正");
    expect(() => applyAnswer(null, { kind: "card", id: "ghost", value: "love" })).toThrow("未知の学校像");
    expect(() => applyAnswer(null, { kind: "other", id: "x", value: "y" })).toThrow("kind");
    expect(() => applyAnswer(null, { kind: "levels", levels: { ghost: "want" } })).toThrow("未知の領域");
    expect(() => applyAnswer(null, { kind: "levels", levels: { stem: "maybe" } })).toThrow("must / want / avoid");
    expect(() => applyAnswer(null, { kind: "levels", levels: { stem: "must" } })).toThrow("確信度が高い領域だけ");
    expect(() => applyAnswer(null, [])).toThrow("JSONオブジェクト");
  });

  it("確定した扱い（Want）を記録できる。Must・Avoidは、確信度が高い領域だけ", () => {
    const { input } = applyAnswer(null, { kind: "levels", levels: { stem: "want", sports: "want" } });
    expect(input.levels).toEqual({ stem: "want", sports: "want" });
  });

  it("子どもの様子を記録できる（空にすると消える）。空文字・長すぎる文は、エラー", () => {
    const { input } = applyAnswer(null, { kind: "childNote", value: "  電車が大好き  " });
    expect(input.childNote).toBe("電車が大好き");
    expect(applyAnswer(input, { kind: "childNote", value: null }).input.childNote).toBeNull();
    expect(() => applyAnswer(null, { kind: "childNote", value: "   " })).toThrow("子どもの様子");
    expect(() => applyAnswer(null, { kind: "childNote", value: "あ".repeat(301) })).toThrow("子どもの様子");
  });

  it("toState は、保存が無くても、空の診断から始める", () => {
    expect(toState(null).order).toEqual([]);
  });
});
