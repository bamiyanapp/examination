import { useEffect, useRef, useState } from "react";
import { loadGoogleMaps, type MapsLike, type MapsLoader, type MarkerInstance } from "../lib/googleMaps.ts";
import { stationLabel, type Station } from "../lib/stationLabel.ts";

// 学校の地図（examination#1020）。学校ごとにマーカーを置き、前回の結果（上位3校）は、順位つきの色で目立たせる。
// マーカーをタップすると、学校の概要を、地図の下に出す。地図が使えないとき（キー無し・読み込み失敗）は、学校の一覧を出す
export interface MapSchool {
  id: string;
  name: string;
  area: string | null;
  establishment: string | null;
  coeducation: string | null;
  stations: Station[];
  annualCost: number | null;
  costYear: string | null;
  mapUrl: string | null;
  sourceUrl: string | null;
  lat: number | null;
  lng: number | null;
  rank: number | null;
  // 現在の条件での、点数と、外れた理由（必須条件で外れた学校だけ、理由が入る）。条件が未設定なら、どちらも null（examination#1187）
  score?: number | null;
  excludedReasons?: string[] | null;
  // 自宅側の最寄駅からの、直線距離（km。道のりではなく、目安）。最寄駅が未設定・位置が引けないときは null（examination#1345）
  distanceKm?: number | null;
  // 候補に入れている学校（家族ごと。examination#1348）
  isCandidate?: boolean;
}

// 候補の上限（サーバーと同じ。超える前に、画面で止める）
const MAX_CANDIDATES = 10;

// 自宅側の最寄駅（駅名と位置）。保存しているのは駅名だけで、位置は、サーバーが引く
export interface HomeStation {
  station: string;
  lat: number;
  lng: number;
}

const RANK_COLORS: Record<number, string> = { 1: "#d4a017", 2: "#9aa3ab", 3: "#b87333" };
const DEFAULT_COLOR = "#1f6f66";
const HOME_COLOR = "#1c5fb0";
const CANDIDATE_BORDER = "#d63384";
const DEFAULT_CENTER = { lat: 35.68, lng: 139.55 };
const FIT_PADDING = 48;

const EXCLUDED_OPACITY = "0.35";

function isExcluded(school: MapSchool): boolean {
  return Array.isArray(school.excludedReasons) && school.excludedReasons.length > 0;
}

interface DetailProps {
  school: MapSchool;
  home: HomeStation | null;
  isCandidate: boolean;
  canToggle: boolean;
  busy: boolean;
  onToggle: () => void;
}

function SchoolDetail({ school, home, isCandidate, canToggle, busy, onToggle }: DetailProps) {
  return (
    <div className="card mt-3" aria-live="polite">
      <div className="card-body py-2">
        <div className="fw-bold">
          {school.name}
          {school.rank !== null && <span className="ms-2 badge text-bg-warning">前回の結果 {school.rank}位</span>}
          {isExcluded(school) && <span className="ms-2 badge text-bg-secondary">条件外</span>}
          {isCandidate && <span className="ms-2 badge text-bg-primary">★候補</span>}
        </div>
        {isExcluded(school) && <div className="small text-muted">必須条件を満たしません: {school.excludedReasons?.join(" / ")}</div>}
        <div className="small text-muted">{[school.area, school.establishment, school.coeducation].filter(Boolean).join(" / ")}</div>
        {school.stations.length > 0 && <div className="small mt-1">最寄駅: {school.stations.map(stationLabel).join(" / ")}</div>}
        {home && typeof school.distanceKm === "number" && (
          <div className="small">
            {home.station}駅から 約{school.distanceKm}km（直線距離の目安）
          </div>
        )}
        {typeof school.annualCost === "number" && (
          <div className="small">
            年間の学費 約{Math.round(school.annualCost / 10000)}万円（{school.costYear}）
          </div>
        )}
        {canToggle && (
          <button type="button" className={`btn btn-sm mt-2 ${isCandidate ? "btn-outline-secondary" : "btn-primary"}`} onClick={onToggle} disabled={busy}>
            {isCandidate ? "候補から外す" : "候補に入れる"}
          </button>
        )}
        <div className="small mt-1 d-flex gap-3">
          {school.mapUrl && (
            <a href={school.mapUrl} target="_blank" rel="noreferrer">
              Googleマップで開く
            </a>
          )}
          {school.sourceUrl && (
            <a href={school.sourceUrl} target="_blank" rel="noreferrer">
              出典を見る
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function pinFor(maps: MapsLike, rank: number | null, excluded: boolean, candidate: boolean): HTMLElement {
  const color = rank === null ? DEFAULT_COLOR : RANK_COLORS[rank] ?? DEFAULT_COLOR;
  // 順位が無い候補は「★」、順位がある候補は、順位の数字に、候補の縁取りを付ける
  const glyph = rank === null ? (candidate ? "★" : "") : String(rank);
  const pin = new maps.marker.PinElement({ background: color, borderColor: candidate ? CANDIDATE_BORDER : "#ffffff", glyphColor: "#ffffff", glyph, scale: rank === null && !candidate ? 1 : 1.3 });
  // 必須条件で外れた学校は、薄く出す
  if (excluded) pin.element.style.opacity = EXCLUDED_OPACITY;
  return pin.element;
}

function homePin(maps: MapsLike): HTMLElement {
  const pin = new maps.marker.PinElement({ background: HOME_COLOR, borderColor: "#ffffff", glyphColor: "#ffffff", glyph: "駅" });
  return pin.element;
}

function plot(maps: MapsLike, el: HTMLElement, schools: MapSchool[], home: HomeStation | null, candidateIds: Set<string>, byId: Map<string, MarkerInstance>, onSelect: (id: string) => void): MarkerInstance[] {
  const map = new maps.Map(el, { center: DEFAULT_CENTER, zoom: 10, mapId: "DEMO_MAP_ID", gestureHandling: "greedy", mapTypeControl: false, streetViewControl: false });
  const bounds = new maps.LatLngBounds();
  const placed = schools.filter((s) => s.lat !== null && s.lng !== null);
  const markers = placed.map((school) => {
    const position = { lat: school.lat as number, lng: school.lng as number };
    bounds.extend(position);
    const marker = new maps.marker.AdvancedMarkerElement({ map, position, title: school.name, content: pinFor(maps, school.rank, isExcluded(school), candidateIds.has(school.id)), zIndex: school.rank !== null ? 10 : isExcluded(school) ? 0 : 1 });
    marker.addListener("click", () => onSelect(school.id));
    byId.set(school.id, marker);
    return marker;
  });
  if (home) {
    const position = { lat: home.lat, lng: home.lng };
    bounds.extend(position);
    markers.push(new maps.marker.AdvancedMarkerElement({ map, position, title: `自宅側の最寄駅: ${home.station}駅`, content: homePin(maps), zIndex: 0 }));
  }
  if (placed.length > 0) map.fitBounds(bounds, FIT_PADDING);
  return markers;
}

function FallbackList({ schools, candidateIds, onSelect }: { schools: MapSchool[]; candidateIds: Set<string>; onSelect: (id: string) => void }) {
  return (
    <ul className="list-group">
      {schools.map((s) => (
        <li key={s.id} className="list-group-item">
          <button type="button" className="btn btn-link p-0 text-start" onClick={() => onSelect(s.id)}>
            {candidateIds.has(s.id) ? "★" : ""}
            {s.rank !== null ? `${s.rank}位 ` : ""}
            {s.name}
            {isExcluded(s) ? "（条件外）" : ""}
          </button>
        </li>
      ))}
    </ul>
  );
}

interface Props {
  schools: MapSchool[];
  mapsApiKey: string | null;
  home?: HomeStation | null;
  // 候補の一覧を保存する（家族ごと。examination#1348）。渡されなければ、候補の操作は出さない。失敗したら、投げる
  onSaveCandidates?: (ids: string[]) => Promise<void>;
  loader?: MapsLoader;
}

export default function SchoolMap({ schools, mapsApiKey, home = null, onSaveCandidates, loader = loadGoogleMaps }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapsRef = useRef<MapsLike | null>(null);
  const markerById = useRef<Map<string, MarkerInstance>>(new Map());
  const [candidateIds, setCandidateIds] = useState<Set<string>>(() => new Set(schools.filter((s) => s.isCandidate).map((s) => s.id)));
  const candidateRef = useRef(candidateIds);
  const [saving, setSaving] = useState(false);
  const [candidateError, setCandidateError] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "unavailable">(mapsApiKey ? "loading" : "unavailable");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!mapsApiKey) return undefined;
    let cancelled = false;
    let markers: MarkerInstance[] = [];
    loader(mapsApiKey)
      .then((maps) => {
        if (cancelled || !containerRef.current) return;
        mapsRef.current = maps;
        markerById.current = new Map();
        markers = plot(maps, containerRef.current, schools, home, candidateRef.current, markerById.current, setSelectedId);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("unavailable");
      });
    return () => {
      cancelled = true;
      for (const marker of markers) marker.map = null;
    };
  }, [mapsApiKey, schools, home, loader]);

  // 候補の印は、地図を作り直さず、その場で差し替える（拡大・位置を保つ）
  useEffect(() => {
    candidateRef.current = candidateIds;
    const maps = mapsRef.current;
    if (!maps) return;
    for (const school of schools) {
      const marker = markerById.current.get(school.id);
      if (marker) marker.content = pinFor(maps, school.rank, isExcluded(school), candidateIds.has(school.id));
    }
  }, [candidateIds, schools]);

  async function toggleCandidate(id: string) {
    const next = new Set(candidateRef.current);
    if (next.has(id)) next.delete(id);
    else if (next.size >= MAX_CANDIDATES) {
      setCandidateError(`候補は、${MAX_CANDIDATES}校までです。ほかの学校を外してから、入れてください。`);
      return;
    } else next.add(id);
    const previous = candidateRef.current;
    setCandidateError("");
    setCandidateIds(next);
    setSaving(true);
    try {
      await onSaveCandidates?.([...next]);
    } catch (e) {
      setCandidateIds(previous);
      setCandidateError(e instanceof Error ? e.message : "候補を保存できませんでした");
    } finally {
      setSaving(false);
    }
  }

  const selected = schools.find((s) => s.id === selectedId) ?? null;
  const unplaced = schools.filter((s) => s.lat === null || s.lng === null);

  return (
    <div>
      {state === "unavailable" && (
        <div className="alert alert-warning small">
          地図を表示できません（{mapsApiKey ? "Googleマップを読み込めませんでした" : "地図のキーが未設定です"}）。学校の一覧から選んでください。
        </div>
      )}
      {state === "unavailable" ? (
        <FallbackList schools={schools} candidateIds={candidateIds} onSelect={setSelectedId} />
      ) : (
        <div ref={containerRef} role="region" aria-label="学校の地図" style={{ width: "100%", height: "60vh", minHeight: "20rem", borderRadius: "0.5rem", background: "#e2f0ee" }} />
      )}
      {state === "loading" && <p className="small text-muted mt-2">地図を読み込み中...</p>}
      {state === "ready" && schools.some(isExcluded) && <p className="small text-muted mt-2">薄い印は、必須条件を満たさない学校です（タップで、理由が見られます）。</p>}
      {state === "ready" && home && <p className="small text-muted mt-2">青い「駅」の印は、自宅側の最寄駅（{home.station}駅）です。距離は、直線距離の目安です。</p>}
      {state === "ready" && candidateIds.size > 0 && <p className="small text-muted mt-2">★の印は、候補に入れた学校です（{candidateIds.size}校）。学校情報一覧と、LINEの結果にも、印が出ます。</p>}
      {candidateError && (
        <div role="alert" className="alert alert-danger small mt-2">
          {candidateError}
        </div>
      )}
      {selected && (
        <SchoolDetail school={selected} home={home} isCandidate={candidateIds.has(selected.id)} canToggle={Boolean(onSaveCandidates)} busy={saving} onToggle={() => toggleCandidate(selected.id)} />
      )}
      {state === "ready" && unplaced.length > 0 && <p className="small text-muted mt-2">位置を取れなかった学校（地図にはありません）: {unplaced.map((s) => s.name).join("・")}</p>}
    </div>
  );
}
