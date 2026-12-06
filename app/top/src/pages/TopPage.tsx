import { useEffect, useState } from "react";

// bot-stack（examination-bot-prod）のHTTP APIエンドポイント。デプロイでURLが
// 変わった場合は他のページ（app/profile-edit/等）とあわせてここも更新する
const FAMILY_PROFILE_API_URL = "https://0yqos9utye.execute-api.us-east-1.amazonaws.com/family-profile";

async function issueVoiceToken(): Promise<string | null> {
  const res = await fetch("/_voice-token", { method: "POST" });
  if (!res.ok) return null;
  const data = await res.json();
  return data.token;
}

// 新トップページ（examination#82）。画面遷移の再設計として、MkDocs Materialの
// サイドバーナビゲーションに代わる、カテゴリ別のリンク一覧をReactで提供する。
// 段階移行中のため、既存ページ（React化済み・MkDocs双方）へのリンクをそのまま束ねる形とし、
// 各ページ自体の実装（React/Markdown）には手を入れない。/top/でのプレビュー確認の結果、
// サイトの正式なトップページ（/）として採用した。保育園・旅行・住まい・車・AI活用の各章は
// 不要と判断され、knowledge/配下のページごと削除した。家族プロフィールページ（唯一の
// 「家族」カテゴリ配下ページだった）もexamination#102で不要と判断され削除したため、
// カテゴリ自体を廃止した
// LINE公式アカウントのID（examination#229）。app/line-link/のLINE_BOT_URLと同じ値。
// アプリは独立ビルドのため共有できない。変更時は両方を更新する
const LINE_BOT_ID = "@206epxcr";
// 「学校選び」を入力済みにしたトークを開く（小学校選びサポート。examination#825）
const SCHOOL_SELECTION_KEYWORD = "学校選び";

const SECTIONS = [
  {
    title: "教育",
    links: [
      { label: "概要", href: "/education/" },
      { label: "想定問答", href: "/education/interview-questions/" },
      { label: "模擬面接記録", href: "/education/mock-interviews/" },
      { label: "音声で面接練習", href: "/education/voice-practice/" },
    ],
  },
  {
    // 小学校選びサポート（examination#825）。条件を決め、前回選んだ候補（おすすめの学校）を見る
    title: "学校選び",
    links: [
      { label: "学校情報一覧", href: "/education/school-list/" },
      { label: "条件設定", href: "/settings/school-conditions/" },
      { label: "前回選んだ候補（おすすめの学校）", href: "/education/school-results/" },
    ],
  },
  {
    title: "LINE",
    links: [
      { label: "LINE botを開く", href: `https://line.me/R/ti/p/${LINE_BOT_ID}` },
      {
        label: "小学校選びをLINEで始める",
        href: `https://line.me/R/oaMessage/${LINE_BOT_ID}/?${encodeURIComponent(SCHOOL_SELECTION_KEYWORD)}`,
      },
    ],
  },
  {
    title: "設定",
    links: [
      { label: "閲覧許可メールアドレス管理", href: "/settings/allowed-emails/" },
      { label: "LINE連携", href: "/settings/line-link/" },
      { label: "プロフィール編集", href: "/settings/profile-edit/" },
    ],
  },
];

// デプロイ（cd.yml）は全アプリを同一コミットから一括ビルドするため、トップページの
// ビルド情報をサイト全体のバージョン表示として扱う（examination#131）。VITE_BUILD_VERSION
// はConventional Commitsからsemantic-releaseが算出したセマンティックバージョン
// （examination#137）。docs/chore等バージョンが上がらないコミットではデプロイの
// たびには変わらないため、実際に最新がデプロイされたかどうかの確認にはビルドSHA・
// 日時（VITE_BUILD_SHA/VITE_BUILD_TIME）をあわせて表示する。ビルド時にこれらが
// 未設定の場合（ローカル開発時等）はフォールバック表示にする
function formatBuildInfo() {
  const version = import.meta.env.VITE_BUILD_VERSION;
  const sha = import.meta.env.VITE_BUILD_SHA;
  const time = import.meta.env.VITE_BUILD_TIME;
  if (!version || !sha || !time) {
    return "開発版";
  }
  const formattedTime = new Date(time).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${version}（${sha}, ${formattedTime}更新）`;
}

const DEFAULT_TITLE = "おうち受験ラボ";

export default function TopPage() {
  const [title, setTitle] = useState(DEFAULT_TITLE);

  // ログイン中の家族が設定しているシチュエーション（examination#125・#135、
  // /settings/profile-edit/で編集）を使って見出しを「{シチュエーション}の対策」に
  // する（examination#305、以前の家族名とシチュエーションを統合した）。取得
  // できない場合（読み込み中・失敗時）は既定の見出しのまま表示する
  // （UserMenu.jsxと同じく、失敗を握りつぶす方針）
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await issueVoiceToken();
        if (!token) return;
        const res = await fetch(FAMILY_PROFILE_API_URL, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.situation) {
          const situationTitle = `${data.situation}の対策`;
          setTitle(situationTitle);
          document.title = situationTitle;
        }
      } catch {
        // 取得失敗時は既定の見出しのまま表示する（致命的ではないため無視する）
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="container py-5" style={{ maxWidth: "42rem" }}>
      <div className="mb-5 text-center">
        <img src="/favicon.png" alt="" className="mx-auto d-block" style={{ width: "10rem" }} />
        <h1 className="fw-bold">{title}</h1>
        <p className="mt-2 text-muted">家族向けナレッジベースです。カテゴリからページを選んでください。</p>
      </div>
      <div className="d-flex flex-column gap-4">
        {SECTIONS.map((section) => (
          <section key={section.title}>
            <h2 className="h5 fw-semibold mb-3">{section.title}</h2>
            <ul className="list-unstyled d-flex flex-column gap-2">
              {section.links.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="card text-decoration-none text-body">
                    <div className="card-body d-flex flex-row align-items-center justify-content-between px-3 py-2">
                      <span>{link.label}</span>
                      <span className="text-muted">→</span>
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-5 text-center small text-muted">バージョン: {formatBuildInfo()}</p>
    </main>
  );
}
