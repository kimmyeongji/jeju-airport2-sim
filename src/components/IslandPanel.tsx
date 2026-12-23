import { JEJU_ISLAND } from '../data/site';

interface Props {
  selectedId: string;
  onSelect: (id: string) => void;
  onOpenMethod: () => void;
  onEnterDetail: () => void;
  /** 모바일 바텀 시트 닫기 (데스크톱에서는 숨김) */
  onClose?: () => void;
}

const GROUPS: { title: string; ids: string[] }[] = [
  { title: '공항', ids: ['jeju-airport', 'airport2'] },
  { title: '주변 지형 · 철새 서식지', ids: ['seongsan', 'udo', 'hado', 'ojo', 'hallasan'] },
  { title: '도시', ids: ['jeju-city', 'seogwipo'] },
];

export function IslandPanel({ selectedId, onSelect, onOpenMethod, onEnterDetail, onClose }: Props) {
  const selected = JEJU_ISLAND.sites.find((s) => s.id === selectedId) ?? JEJU_ISLAND.sites[1];
  const haversine = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
    const R = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLon = ((b.lon - a.lon) * Math.PI) / 180;
    const la = (a.lat * Math.PI) / 180;
    const lb = (b.lat * Math.PI) / 180;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  const jejuAirport = JEJU_ISLAND.sites[0];
  const site = JEJU_ISLAND.sites[1];
  const dist = haversine(jejuAirport, site);

  return (
    <aside className="panel panel-left island-panel">
      <div className="sheet-head">
        <b>장소 안내</b>
        <button className="sheet-close" onClick={onClose} aria-label="장소 안내 닫기">
          ✕ 닫기
        </button>
      </div>
      <section className="panel-section">
        <div className="section-head">
          <h2>제주 전도 (Jeju Overview)</h2>
          <span className="section-tag">실측 SRTM 지형</span>
        </div>
        <p className="island-intro">
          실제 높이 자료(위성 고도 SRTM 30m)로 만든 제주도 모형 위에 <b>제주국제공항</b>과 <b>제2공항 예정지</b>, 그리고 성산일출봉·우도·하도종달
          철새도래지·오조리 철새도래지·한라산을 실제 좌표에 표시했습니다. 장소를 클릭하면 화면이 그곳으로 이동합니다.
        </p>
        {GROUPS.map((g) => (
          <div key={g.title} className="site-group">
            <div className="site-group-title">{g.title}</div>
            {g.ids.map((id) => {
              const s = JEJU_ISLAND.sites.find((x) => x.id === id)!;
              return (
                <button key={id} className={`site-row ${selectedId === id ? 'active' : ''}`} onClick={() => onSelect(id)}>
                  <span className="site-dot" style={{ background: s.color, boxShadow: `0 0 10px ${s.color}88` }} />
                  <span className="site-text">
                    <span className="site-name">{s.name}</span>
                    <span className="site-sub">{s.sub}</span>
                  </span>
                  {id === 'airport2' && <span className="mini-tag">예정지</span>}
                </button>
              );
            })}
          </div>
        ))}
      </section>

      <section className="panel-section">
        <div className="detail-card site-detail" style={{ borderLeftColor: selected.color }}>
          <div className="detail-head">
            <div>
              <h3>{selected.name}</h3>
              <span className="detail-source">
                {selected.lat.toFixed(4)}°N, {selected.lon.toFixed(4)}°E · {selected.sub}
              </span>
            </div>
          </div>
          <p className="detail-note">{selected.desc}</p>
          <div className="detail-actions">
            <button className="btn btn-sm" onClick={() => onSelect(selected.id)}>
              위치 보기
            </button>
            {selected.id === 'airport2' && (
              <button className="btn btn-sm btn-primary" onClick={onEnterDetail}>
                제2공항 상세 시뮬레이션 시작 →
              </button>
            )}
            {selected.id !== 'airport2' && (
              <button className="link-btn" onClick={onEnterDetail}>
                제2공항 상세 시뮬레이션으로 →
              </button>
            )}
          </div>
        </div>
        <div className="dist-grid">
          <div>
            <span>제주국제공항 ↔ 제2공항 예정지</span>
            <b>직선 약 {dist.toFixed(0)} km</b>
          </div>
          <div>
            <span>제2공항 예정지 ↔ 성산일출봉</span>
            <b>약 {haversine(site, JEJU_ISLAND.sites.find((s) => s.id === 'seongsan')!).toFixed(1)} km</b>
          </div>
          <div>
            <span>제2공항 예정지 ↔ 하도종달 철새도래지</span>
            <b>약 {haversine(site, JEJU_ISLAND.sites.find((s) => s.id === 'hado')!).toFixed(1)} km</b>
          </div>
        </div>
      </section>

      <section className="panel-section">
        <button className="btn btn-primary btn-block" onClick={onEnterDetail}>
          제2공항 상세 시뮬레이션 시작 →
        </button>
        <p className="island-note">
          상세 모드에서는 24km×24km 실측 지형 위에서 오름 절취, 버드스트라이크, <b>하도종달 철새도래지와 주변 서식지의 새들</b>,{' '}
          <b>숨골 매몰에 따른 침수</b>를 탐색할 수 있습니다.
        </p>
      </section>

      <section className="panel-foot">
        <p>
          <b>모형 안내:</b> 전도 지형은 위성 고도 자료(SRTM 30m)를 약 1km 간격으로 다시 계산한 것이고, 높이는 보기 쉽도록 실제의 2.2배로 키웠습니다. 한라산·성산일출봉·우도
          봉우리는 공개된 높이에 맞춰 보정했습니다. 바다는 수면으로 덮었고, 위치 설명은 공개 지도(OpenStreetMap) 좌표 기준입니다.
        </p>
        <button className="link-btn" onClick={onOpenMethod}>
          방법론·가정·출처 →
        </button>
      </section>
    </aside>
  );
}
