"use strict";

// 価値観診断（examination#939・#940）の、領域と質問の定義。DB・AIなしの、データだけの部品。
// 各選択肢の weights は、「その回答が、どの領域の重視度を、どれだけ上げるか」（1〜3点）。値は、運用しながら調整できる。
// 質問は、STEP 1（価値観・理想像）→ STEP 2（教育内容・校風）→ STEP 3（優先順位）の順に、段階的に出す

const CATEGORIES = [
  { key: "stem", label: "STEM・探究教育" },
  { key: "english", label: "英語・国際教育" },
  { key: "academics", label: "学力・進学実績" },
  { key: "arts", label: "芸術・表現教育" },
  { key: "nature", label: "自然・体験教育" },
  { key: "social", label: "社会性・協働教育" },
  { key: "autonomy", label: "自主性・主体性" },
  { key: "discipline", label: "規律・礼儀・人間教育" },
  { key: "sports", label: "体育・身体能力" },
  { key: "safety", label: "心理的安全性・個性尊重" },
];
const CATEGORY_KEYS = CATEGORIES.map((c) => c.key);

const option = (id, label, weights) => ({ id, label, weights });
// 対立軸（二択＋「どちらも同程度」）の1組。a / b は、それぞれの側の文言・重み・学校像の文
const pair = (id, a, b) => ({ id, a, b });
const side = (label, weights, { want, avoid }) => ({ label, weights, want, avoid });

const QUESTIONS = [
  {
    id: "q1",
    step: 1,
    type: "multi",
    maxPicks: 3,
    prompt: "子どもに、将来どのような力を身につけてほしいですか？（最大3つ）",
    options: [
      option("q1-solve", "自分で課題を発見し、解決する力", { stem: 3, autonomy: 2 }),
      option("q1-logic", "高い学力と論理的思考力", { academics: 3, stem: 1 }),
      option("q1-english", "英語や異文化に対応できる力", { english: 3 }),
      option("q1-create", "新しいものを生み出す創造力", { arts: 3, stem: 1 }),
      option("q1-team", "他者と協力し、社会で活躍する力", { social: 3 }),
      option("q1-voice", "自分の意見を持ち、発信する力", { autonomy: 3 }),
      option("q1-manners", "礼儀や責任感、豊かな人間性", { discipline: 3 }),
      option("q1-grit", "困難に挑戦し、やり抜く力", { autonomy: 2, sports: 1 }),
      option("q1-happy", "自分らしく幸せに生きる力", { safety: 3, autonomy: 1 }),
    ],
  },
  {
    id: "q4",
    step: 1,
    type: "pairs",
    prompt: "学校の教育方針として、どちらに魅力を感じますか？",
    pairs: [
      pair("q4-grade", side("学力・成績を重視", { academics: 3 }, { want: "学力を高める教育に力を入れている", avoid: "学力・成績に偏った校風" }), side("個性・主体性を重視", { safety: 2, autonomy: 2 }, { want: "個性と主体性を大切にしている", avoid: "個性や主体性を後回しにする校風" })),
      pair("q4-compete", side("競争による成長", { academics: 2 }, { want: "切磋琢磨できる環境がある", avoid: "競争の少ない環境" }), side("協力による成長", { social: 3 }, { want: "協力して学ぶ場面が多い", avoid: "過度に競争的な校風" })),
      pair("q4-rule", side("規律やルールを重視", { discipline: 3 }, { want: "規律と礼儀を大切にしている", avoid: "規律の緩い校風" }), side("自由や自主性を重視", { autonomy: 3 }, { want: "自由と自主性を尊重している", avoid: "過度に管理的な校風" })),
      pair("q4-breadth", side("知識を幅広く習得", { academics: 2 }, { want: "幅広い知識を身につけられる", avoid: "学習内容が限られる環境" }), side("興味を深く掘り下げる", { stem: 2, autonomy: 1 }, { want: "興味を深く掘り下げる学習ができる", avoid: "広く浅い学習に偏る環境" })),
      pair("q4-risk", side("失敗しない確実性", { academics: 1, discipline: 1 }, { want: "着実に進められる確実な教育", avoid: "試行錯誤が多すぎる環境" }), side("失敗を恐れない挑戦", { autonomy: 3 }, { want: "失敗を恐れず挑戦できる", avoid: "失敗を許さない環境" })),
      pair("q4-individual", side("均質な教育", { discipline: 1 }, { want: "全員に同じ質の教育を行う", avoid: "児童ごとにばらつきが大きい教育" }), side("一人ひとりに合わせた教育", { safety: 3 }, { want: "一人ひとりに合わせた教育を行う", avoid: "画一的な教育" })),
    ],
  },
  {
    id: "q2",
    step: 2,
    type: "multi",
    maxPicks: 3,
    prompt: "学校で、特に力を入れてほしい教育は何ですか？（最大3つ）",
    options: [
      option("q2-stem", "STEM・プログラミング・科学教育", { stem: 3 }),
      option("q2-english", "英語・国際教育", { english: 3 }),
      option("q2-basic", "算数・国語などの基礎学力", { academics: 2 }),
      option("q2-exam", "中学受験を見据えた学力教育", { academics: 3 }),
      option("q2-inquiry", "探究学習・プロジェクト型学習", { stem: 2, autonomy: 2 }),
      option("q2-arts", "芸術・音楽・表現教育", { arts: 3 }),
      option("q2-sports", "体育・スポーツ", { sports: 3 }),
      option("q2-nature", "自然体験・野外活動", { nature: 3 }),
      option("q2-moral", "道徳・人間教育", { discipline: 3 }),
      option("q2-ict", "ICT・デジタル教育", { stem: 2 }),
    ],
  },
  {
    id: "q3",
    step: 2,
    type: "single",
    prompt: "どのような授業スタイルが、理想ですか？",
    options: [
      option("q3-teach", "先生が丁寧に教え、基礎を着実に身につける", { academics: 2, discipline: 1 }),
      option("q3-goal", "高い目標を設定し、学力を伸ばしていく", { academics: 3 }),
      option("q3-think", "子ども自身が考え、調べ、答えを導く", { stem: 2, autonomy: 2 }),
      option("q3-group", "グループで協力しながら課題を解決する", { social: 3 }),
      option("q3-free", "自由な発想や個人の興味を大切にする", { autonomy: 2, safety: 2, arts: 1 }),
      option("q3-hands", "実験や体験を通して学ぶ", { nature: 2, stem: 2 }),
    ],
  },
  {
    id: "q5",
    step: 2,
    type: "single",
    prompt: "学校の進学実績を、どの程度重視しますか？",
    options: [
      option("q5-very", "非常に重視する（難関中学・大学への進学を意識したい）", { academics: 3 }),
      option("q5-some", "ある程度重視する（学力の高い環境が望ましい）", { academics: 2 }),
      option("q5-fit", "進学実績よりも、本人の適性や成長を重視する", { safety: 1 }),
      option("q5-options", "進学先よりも、将来の選択肢を広げる教育を重視する", { autonomy: 1 }),
      option("q5-none", "特にこだわらない", {}),
    ],
  },
  {
    id: "q6",
    step: 2,
    type: "multi",
    maxPicks: 2,
    prompt: "どのような学校の雰囲気が、理想ですか？（最大2つ）",
    options: [
      option("q6-calm", "落ち着いていて、規律正しい", { discipline: 3 }),
      option("q6-lively", "活発で、子どもたちがのびのびしている", { sports: 2, autonomy: 1 }),
      option("q6-curious", "知的好奇心が高く、学習意欲にあふれている", { stem: 2, academics: 2 }),
      option("q6-free", "自由で、個性や多様性を尊重する", { safety: 2, autonomy: 2 }),
      option("q6-tradition", "礼儀や伝統を大切にする", { discipline: 3 }),
      option("q6-diverse", "多様な価値観や文化に触れられる", { english: 2, social: 1 }),
    ],
  },
  {
    id: "q7",
    step: 2,
    type: "single",
    prompt: "子どもが学校生活で困難に直面したとき、どのような対応を期待しますか？",
    options: [
      option("q7-strict", "厳しく指導し、自分で乗り越える力を育ててほしい", { discipline: 2, autonomy: 1 }),
      option("q7-close", "先生が丁寧に寄り添い、サポートしてほしい", { safety: 3 }),
      option("q7-peers", "子ども同士で解決する機会を大切にしてほしい", { social: 3 }),
      option("q7-flexible", "個々の状況に応じて柔軟に対応してほしい", { safety: 2 }),
    ],
  },
  {
    id: "q8",
    step: 2,
    type: "multi",
    maxPicks: 3,
    prompt: "学校生活で、どのような経験を特にさせたいですか？（最大3つ）",
    options: [
      option("q8-abroad", "海外研修や国際交流", { english: 3 }),
      option("q8-robot", "プログラミングやロボット制作", { stem: 3 }),
      option("q8-present", "研究発表やプレゼンテーション", { stem: 2, autonomy: 1 }),
      option("q8-camp", "自然体験やキャンプ", { nature: 3 }),
      option("q8-arts", "音楽・演劇・芸術活動", { arts: 3 }),
      option("q8-sports", "スポーツや大会への挑戦", { sports: 3 }),
      option("q8-community", "地域活動や社会貢献", { social: 3 }),
      option("q8-startup", "起業・商品開発など実社会に触れる経験", { autonomy: 2, stem: 1, social: 1 }),
    ],
  },
  {
    id: "q9",
    step: 3,
    type: "pairs",
    prompt: "学校選びで優先順位をつけるとしたら、どちらですか？",
    pairs: [
      pair("q9-study", side("高い学力・学習環境", { academics: 3 }, { want: "高い学力を目指せる環境", avoid: "学習環境が整っていない学校" }), side("主体性・探究心の育成", { autonomy: 2, stem: 1 }, { want: "主体性と探究心を育てる", avoid: "主体性を育てる機会が少ない学校" })),
      pair("q9-language", side("英語力・国際感覚", { english: 3 }, { want: "英語力と国際感覚を育てる", avoid: "国際的な経験が乏しい学校" }), side("日本語力・日本文化の理解", { discipline: 2 }, { want: "日本語力と日本文化の理解を大切にする", avoid: "日本語・日本文化の教育が手薄な学校" })),
      pair("q9-challenge", side("競争・高い目標への挑戦", { academics: 1, sports: 1 }, { want: "高い目標に挑戦できる", avoid: "挑戦の機会が少ない学校" }), side("協調性・他者との共生", { social: 3 }, { want: "協調性と共生を育てる", avoid: "過度に競争的な学校" })),
      pair("q9-depth", side("幅広い知識の習得", { academics: 2 }, { want: "幅広い知識を習得できる", avoid: "学習範囲が狭い学校" }), side("特定分野への深い探究", { stem: 3 }, { want: "特定分野を深く探究できる", avoid: "探究の機会が少ない学校" })),
      pair("q9-tradition", side("伝統・規律・礼儀", { discipline: 3 }, { want: "伝統・規律・礼儀を大切にする", avoid: "規律や伝統が薄い学校" }), side("自由・個性・自主性", { autonomy: 2, safety: 1 }, { want: "自由と個性を尊重する", avoid: "過度に管理的な学校" })),
      pair("q9-future", side("進学実績・将来の選択肢", { academics: 3 }, { want: "進学実績が高い", avoid: "進学実績が見えない学校" }), side("小学校時代の充実・幸福感", { safety: 2, nature: 1 }, { want: "小学校時代の充実を重視する", avoid: "受験準備に偏る学校" })),
    ],
  },
];

// 領域ごとの重視度（0〜100）の分母。回答しうる最大の点（複数選択は、上位の選択肢を、最大選択数だけ足す）。
// 段階的に聞くため、答えた質問（questionIds）だけで数える。省略すると、全質問
function maxPointsPerCategory(questionIds) {
  const caps = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0]));
  for (const q of QUESTIONS.filter((x) => !questionIds || questionIds.includes(x.id))) {
    for (const key of CATEGORY_KEYS) {
      if (q.type === "pairs") {
        caps[key] += q.pairs.reduce((sum, p) => sum + Math.max(p.a.weights[key] ?? 0, p.b.weights[key] ?? 0), 0);
        continue;
      }
      const points = q.options.map((o) => o.weights[key] ?? 0).sort((x, y) => y - x);
      caps[key] += points.slice(0, q.type === "multi" ? q.maxPicks : 1).reduce((a, b) => a + b, 0);
    }
  }
  return caps;
}

module.exports = { CATEGORIES, CATEGORY_KEYS, QUESTIONS, maxPointsPerCategory };
