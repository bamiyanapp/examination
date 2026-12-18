import { useEffect, useRef, useState } from "react";
import ShareButton from "./ShareButton.jsx";

interface User {
  email: string;
  name?: string;
  picture?: string;
}

// ログイン中のユーザー名・アイコン（Googleアカウントのプロフィール画像）を表示し、
// ログアウトへの導線を提供する（examination#150）。未ログイン時はログイン画面（/_login）
// への導線を表示する（examination#437、サイトワイド認証ゲート廃止に伴い自動的には
// ログイン画面へ遷移しなくなったため）。id_tokenクッキーはHttpOnlyで
// JSから読めないため、同一オリジンの/_meAPI（checkAuth.js）経由でユーザー情報を取得する。
//
// app/配下の各アプリはpreserveSymlinks:trueなVite設定（ShareButton.jsx等と同様）
// のもとapp-shared/ui/からsymlinkで共有する（examination#447）。以前は各アプリへ
// ファイルコピーで複製しておりjscpdの重複率を大きく押し上げていた
//
// ページのURLをQRコードで共有する機能（examination#127）もこのメニューへ追加する。
// スマートフォンオンリーの利用環境（家族間の画面共有）では、既存のこの
// 右上ユーティリティメニューへ載せる方が、新規の重複コンポーネントを増やすより
// シンプルなため。QRコード共有部分自体はプロダクト固有の値を持たないため、
// 共有コンポーネント（ShareButton.jsx、dev-standards#163）に切り出している
//
// Bootstrap本体のJS（data-bs-toggleによるドロップダウン開閉）は導入していないため、
// 元のdaisyUI実装と同じくCSSの:focus-within（.user-menu:focus-within .user-menu-dropdown、
// index.css参照）だけで開閉を表現する。メニュー内容は常にDOMへ存在し、表示・非表示は
// CSSのみが担う（examination#310）
//
// iOS Safariはネイティブの<button>をタップしただけではフォーカスしない（キーボード操作時
// のみフォーカスする既知の挙動）ため、上記:focus-withinが発火せずメニューが開かなかった。
// onClickでevent.currentTarget.focus()を明示的に呼び、タップ時にも確実にフォーカスさせる
// （examination#349）
export default function UserMenu() {
  const [user, setUser] = useState<User | null>(null);
  // メニューの開閉は、フォーカスに頼らず、タップで切り替える（examination#1047）。
  // iOS Safariはボタンをタップしてもフォーカスが移らず、:focus-withinだけでは、共有ボタンを押した後に
  // メニューが閉じ、メニュー内の共有モーダルも一緒に隠れていた。CSSの:focus-within（キーボード操作）は、そのまま残す
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // メニューの外側をタップしたら、閉じる
  useEffect(() => {
    if (!open) return undefined;
    const close = (event: Event) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  useEffect(() => {
    let cancelled = false;
    fetch("/_me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setUser(data);
      })
      .catch(() => {
        // 取得失敗時も未ログイン扱いとしログインリンクを表示する（致命的ではないため無視する）
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!user) {
    return (
      <nav aria-label="ユーザーメニュー"
        className="position-fixed top-0 end-0 d-flex gap-2"
        style={{
          zIndex: 1040,
          // セーフエリア（ノッチ等）に重ならないよう、余白へenv()を足す（examination#993）。
          // Bootstrapのmt-2・me-2は!importantのため、インラインstyleで置き換える
          marginTop: "calc(0.5rem + env(safe-area-inset-top))",
          marginRight: "calc(0.5rem + env(safe-area-inset-right))",
        }}
      >
        {/* 未ログインでも、共有できる（examination#1047） */}
        <ShareButton label="共有" className="btn btn-light btn-sm border" />
        <a
          href={`/_login?redirect=${encodeURIComponent(window.location.pathname)}`}
          className="btn btn-primary btn-sm"
        >
          ログイン
        </a>
      </nav>
    );
  }

  const displayName = user.name || user.email;

  return (
    <nav aria-label="ユーザーメニュー"
      ref={menuRef}
      className="user-menu position-fixed top-0 end-0"
      style={{
        zIndex: 1040,
        marginTop: "calc(0.5rem + env(safe-area-inset-top))",
        marginRight: "calc(0.5rem + env(safe-area-inset-right))",
      }}
    >
      <button
        type="button"
        className="btn btn-light btn-sm rounded-circle p-0 d-flex align-items-center justify-content-center border"
        style={{ width: "2.5rem", height: "2.5rem" }}
        aria-expanded={open}
        onClick={(event) => {
          event.currentTarget.focus();
          setOpen((current) => !current);
        }}
      >
        {user.picture ? (
          <img
            src={user.picture}
            alt={displayName}
            referrerPolicy="no-referrer"
            className="rounded-circle"
            style={{ width: "2rem", height: "2rem", objectFit: "cover" }}
          />
        ) : (
          <span
            className="rounded-circle bg-secondary text-white d-flex align-items-center justify-content-center"
            style={{ width: "2rem", height: "2rem" }}
          >
            {displayName.slice(0, 1).toUpperCase()}
          </span>
        )}
      </button>
      <ul className="user-menu-dropdown list-unstyled position-absolute end-0 mt-2 bg-body rounded shadow p-2" style={{ minWidth: "13rem", display: open ? "block" : undefined }}>
        <li className="px-2 py-1 fw-bold small text-truncate">{displayName}</li>
        <li>
          <ShareButton className="btn btn-sm btn-light w-100 text-start" />
        </li>
        <li>
          <a href="/_logout" className="d-block px-2 py-1 text-decoration-none">
            ログアウト
          </a>
        </li>
      </ul>
    </nav>
  );
}
