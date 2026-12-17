import { describe, expect, it } from "vitest";
import { stationLabel } from "./stationLabel";

// 学校マップ（examination#1020）の最寄駅表示。徒歩分があれば徒歩分、無ければメモ。
describe("stationLabel", () => {
  it("路線と徒歩分を出す", () => {
    expect(stationLabel({ station: "調布", line: "京王線", walkMinutes: 8 })).toBe("調布駅（京王線） 徒歩約8分");
  });

  it("徒歩分が無ければ、メモ（バスなど）を出す", () => {
    expect(stationLabel({ station: "調布", line: "京王線", walkMinutes: null, note: "バス10分" })).toBe("調布駅（京王線） バス10分");
  });

  it("路線も詳細も無ければ、駅名だけを出す（末尾の空白を残さない）", () => {
    expect(stationLabel({ station: "調布" })).toBe("調布駅");
    expect(stationLabel({ station: "調布", line: null, walkMinutes: undefined, note: null })).toBe("調布駅");
  });

  it("徒歩0分は、メモではなく徒歩分を出す", () => {
    expect(stationLabel({ station: "調布", walkMinutes: 0, note: "バス10分" })).toBe("調布駅 徒歩約0分");
  });
});
