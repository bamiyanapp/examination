"use strict";

// 子どもの様子（自由入力の文）と、学校の特色の結びつけ（examination#945・#1196。案A）。
// 文は、外部（AIなど）へ送らない。サーバー内のキーワード辞書で、領域（valuesQuestions の CATEGORIES）に対応づける。
// 学校が、その領域に特色を持つとき（categoryState が has）だけ、一言の材料を返す。DB・AIなしの、純粋な部品

const { CATEGORIES } = require("./valuesQuestions");
const { schoolCategories, categoryState } = require("./valuesMatch");

const LABEL_OF = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));
const MAX_WORDS = 3;

// 領域ごとの、キーワード（少なめから始める。後から足す）。1つの言葉が、複数の領域に当たってよい
const KEYWORDS = {
  stem: ["電車", "鉄道", "虫", "昆虫", "実験", "科学", "理科", "ブロック", "レゴ", "パズル", "プログラミング", "図鑑", "ロボット", "宇宙", "恐竜", "なぜ", "どうして"],
  nature: ["虫", "昆虫", "生き物", "動物", "植物", "花", "野菜", "公園", "外遊び", "川", "海", "山", "キャンプ", "散歩"],
  arts: ["絵", "お絵描き", "工作", "製作", "音楽", "歌", "ピアノ", "ダンス", "粘土", "楽器", "リズム", "折り紙"],
  sports: ["スポーツ", "運動", "水泳", "サッカー", "体操", "ボール", "縄跳び", "かけっこ", "走る"],
  english: ["英語", "英会話", "外国", "海外"],
  social: ["友達", "お友達", "年下", "世話", "仲良く", "ごっこ", "みんなで"],
  autonomy: ["自分で", "一人で", "自分から", "やりたい", "挑戦"],
  discipline: ["礼儀", "挨拶", "きちんと", "ルール", "守る", "真面目"],
  safety: ["人見知り", "慎重", "おとなしい", "マイペース", "ゆっくり", "繊細"],
  academics: ["勉強", "ひらがな", "文字", "数字", "計算", "読書", "本が好き"],
};

// 文から、当たった言葉と領域を拾う。何も当たらなければ null
function matchChildNote(note) {
  const text = typeof note === "string" ? note : "";
  if (!text.trim()) return null;
  const domains = [];
  const words = [];
  for (const [key, list] of Object.entries(KEYWORDS)) {
    const hit = list.filter((word) => text.includes(word));
    if (hit.length === 0) continue;
    domains.push(key);
    for (const word of hit) if (!words.includes(word)) words.push(word);
  }
  return domains.length === 0 ? null : { domains, words: words.slice(0, MAX_WORDS) };
}

/**
 * 1校について、子どもの様子と結びつく領域。
 * @returns {{words: string[], fits: string[]}|null} 文が無い・言葉が当たらない・学校が合う領域を持たない（または不明）なら null
 */
function childHintFor(school, childNote) {
  const matched = matchChildNote(childNote);
  if (!matched) return null;
  const known = schoolCategories(school);
  const fits = matched.domains.filter((key) => categoryState(school, key, known) === "has").map((key) => LABEL_OF[key]);
  return fits.length === 0 ? null : { words: matched.words, fits };
}

module.exports = { KEYWORDS, matchChildNote, childHintFor };
