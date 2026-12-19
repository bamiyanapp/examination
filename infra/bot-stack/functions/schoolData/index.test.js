import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { describe, it, expect, afterEach } from "vitest";

const require = createRequire(import.meta.url);
const { loadSchools, SCHOOLS_DIR } = require("./index");

// schools/*.json の読み込み（#1229の品質強化）。壊れた学校データを
// 黙って使わせないための検証・ファイル名一致チェックを固定する。

const tempDirs = [];
function makeTempDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "schools-test-"));
  tempDirs.push(dir);
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("loadSchools (#1229)", () => {
  it("実データ全件を読み込み、idが重複せずファイル名と一致する", () => {
    const schools = loadSchools();
    const files = fs.readdirSync(SCHOOLS_DIR).filter((f) => f.endsWith(".json"));
    expect(schools).toHaveLength(files.length);
    expect(schools.length).toBeGreaterThan(0);
    const ids = schools.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(files).toContain(`${id}.json`);
  });

  it("JSON以外のファイルは無視し、空ディレクトリでは空配列を返す", () => {
    const dir = makeTempDir({ "README.md": "# schools", ".gitkeep": "" });
    expect(loadSchools(dir)).toEqual([]);
  });

  it("検証に失敗する学校データは、ファイル名付きで例外にする", () => {
    const dir = makeTempDir({ "broken.json": JSON.stringify({ id: "broken" }) });
    expect(() => loadSchools(dir)).toThrow(/^broken\.json: /);
  });

  it("idとファイル名が一致しない場合は例外にする", () => {
    const [first] = loadSchools();
    const dir = makeTempDir({ "other-name.json": JSON.stringify(first) });
    expect(() => loadSchools(dir)).toThrow("other-name.json: idとファイル名が一致しません");
  });
});
