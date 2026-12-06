"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { validateSchool } = require("./schema");

const SCHOOLS_DIR = path.join(__dirname, "schools");

// schools/*.json を読み込む。検証に失敗したら、どの学校のどの項目かを示して例外にする
// （壊れたデータを、黙って使わせない）
function loadSchools(dir = SCHOOLS_DIR) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  return files.map((file) => {
    const school = JSON.parse(fs.readFileSync(path.join(dir, file), "utf-8"));
    const errors = validateSchool(school);
    if (errors.length > 0) throw new Error(`${file}: ${errors.join(" / ")}`);
    if (`${school.id}.json` !== file) throw new Error(`${file}: idとファイル名が一致しません`);
    return school;
  });
}

module.exports = { loadSchools, SCHOOLS_DIR };
