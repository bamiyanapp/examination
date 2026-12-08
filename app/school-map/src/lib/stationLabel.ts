// 最寄駅の表示（examination#1020）。徒歩分があれば徒歩分、無ければメモ（バスなど）
export interface Station {
  station: string;
  line?: string | null;
  walkMinutes?: number | null;
  note?: string | null;
}

export function stationLabel(st: Station): string {
  const line = st.line ? `（${st.line}）` : "";
  const detail = st.walkMinutes === null || st.walkMinutes === undefined ? st.note || "" : `徒歩約${st.walkMinutes}分`;
  return `${st.station}駅${line} ${detail}`.trim();
}
