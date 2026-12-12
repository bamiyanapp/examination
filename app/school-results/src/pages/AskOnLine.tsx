// 学校・受験についての質問は、LINE botで受け付ける（examination#1201）。Webの画面には、LINE botへのリンクだけを置く。
// LINE公式アカウントのID。app/top/のLINE_BOT_ID、app/line-link/のLINE_BOT_URLと同じ値（公開されている値。秘密ではない）
const LINE_BOT_URL = "https://line.me/R/ti/p/@206epxcr";

export default function AskOnLine() {
  return (
    <section className="mt-5" aria-labelledby="ask-on-line-title">
      <h2 id="ask-on-line-title" className="h5 fw-bold">
        💬 学校について質問する
      </h2>
      <p className="small text-muted mb-2">
        学校や受験についての質問は、LINE botで受け付けています。LINEで「学校について質問する」を選ぶか、学校名や知りたいことを書いて送ってください。
        学校のデータ（出典つき）を根拠に答えます。
      </p>
      <a className="btn btn-outline-success" href={LINE_BOT_URL} target="_blank" rel="noopener noreferrer">
        LINE botを開く
      </a>
    </section>
  );
}
