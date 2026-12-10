import { useCallback, useRef } from "react";
import SchoolSelectionSection from "./SchoolSelectionSection.tsx";
import ValuesDiagnosisSection from "./ValuesDiagnosisSection.tsx";

// 「学校選びの条件」の画面（examination#965）。最寄駅・子どもの性別・条件を、編集・保存する。
// プロフィール（志望先の特色・氏名など）とは別のため、独立した画面にしている。LINE botと同じ /school-selection API を読み書きする
async function issueVoiceToken(): Promise<string> {
  const res = await fetch("/_voice-token", { method: "POST" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `トークンの発行に失敗しました（${res.status}）`);
  return data.token;
}

export default function SchoolConditionsPage() {
  const tokenRef = useRef<string | null>(null);
  const getToken = useCallback(async () => {
    tokenRef.current = tokenRef.current || (await issueVoiceToken());
    return tokenRef.current;
  }, []);

  return (
    <main className="container py-5" style={{ maxWidth: "42rem" }}>
      <h1 className="h3 fw-bold">小学校選びの条件</h1>
      <p className="mt-2 mb-1 text-muted">最寄駅・子どもの性別・条件を保存します。</p>
      <details className="small text-muted">
        <summary>補足</summary>
        <ul className="mt-1 mb-0 ps-3">
          <li>LINE botの「学校選び」と共通で、変更はbotの次の結果に反映されます。</li>
          <li>住所は保存しません（駅名だけ）。</li>
          <li>
            志望先の特色や氏名は、<a href="/settings/profile-edit/">プロフィール編集</a>で変えられます。
          </li>
        </ul>
      </details>
      <SchoolSelectionSection getToken={getToken} />
      <ValuesDiagnosisSection getToken={getToken} />
    </main>
  );
}
