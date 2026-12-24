import { Accordion } from './Accordion';
import { fmtHour, heroLineBirds, scenarioLabel } from '../content/explain';
import { MONTHS, MONTHS_EN } from '../sim/engine';
import type { RiskResult } from '../sim/birds';
import { OREUMS, type PresetKey } from '../data/site';
import { BIRD_SPECIES, HABITAT_SITES, MIGRATION_SEASONS, migrationOf, migrationSeasonOf } from '../data/birds';
import { GBIF_OBS } from '../data/birdObservations';
import { BIRD_SPATIAL } from '../data/birdSpatial';
import { CIVIC_CLAIMS, claimSources } from '../data/civicSources';
import { formatVolume, type ScenarioResult } from '../sim/scenario';
import { PanelTabs } from './TopicBar';
import type { Topic } from './TopBar';

export interface ChartDatum {
  none: number;
  ols: number;
  current: number;
}

interface Props {
  risk: RiskResult;
  scenario: ScenarioResult;
  presetKey: PresetKey | 'custom';
  isNoDaesusan: boolean;
  monthIdx: number;
  hour: number;
  cutIds: string[];
  onToggleCut: (id: string) => void;
  onPreset: (p: PresetKey) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  chart: ChartDatum[];
  onMonth: (m: number) => void;
  /** 상세 카드 열기(오름·월 막대) */
  onSelectInfo: (infoId: string) => void;
  /** 범례 기호 호버/클릭 → 지도 레이어 강조 */
  emphasize: string | null;
  onLegendHover: (key: string | null) => void;
  onLegendClick: (key: string) => void;
  /** 모바일 바텀 시트 / 데스크톱 패널 접기 */
  onClose?: () => void;
  /** 여러 분석 주제가 동시에 켜졌을 때 패널 상단 탭 */
  topics?: Topic[];
  activeTopic?: Topic;
  onSwitchTopic?: (t: Topic) => void;
  /** 오름 절취 주제가 켜져 있을 때만 오름 목록 섹션을 표시 */
  showOreumSection?: boolean;
}

const BASIS_LABEL: Record<string, string> = {
  osm: 'OSM 좌표',
  dem: 'DEM 봉우리',
  estimated: '위치 추정',
};

export const BIRD_LEGEND: { key: string; swatch: string; title: string; desc: string; icon?: string }[] = [
  { key: 'heat', swatch: 'ml-heat', title: '붉은 빛무리', desc: '위험 열점 — 비행 경로 주변에서 충돌 위험이 높게 계산된 공기층이 밝게 깜빡입니다.' },
  {
    key: 'hazards',
    swatch: 'ml-ring',
    title: '퍼지는 원형 파형',
    desc: 'GBIF 관측 기록이 많이 모인 2곳 주변의 범위 표시입니다. 바깥 테두리 안에서 파형이 퍼집니다.',
  },
  { key: 'birds', swatch: 'ml-bird', title: '붉은·주황 새', desc: '지금 항공기와 부딪힐 수 있는 거리(수평 0.3km·수직 60m 이내)에 있는 새만 붉은~주황색으로 표시하고, 그 둘레에 빨간 반투명 원이 퍼집니다. 나머지 새는 종류별 모양·색입니다. 원은 위험을 강조하는 연출입니다.', icon: 'bird' },
  { key: 'hotspots', swatch: 'ml-warn', title: '서식지·관측 밀집 라벨', desc: '공개 지도 좌표(OSM) 3곳(하도종달·오조리·우도 연안)과 GBIF 관측 기록이 많이 모인 곳 2곳(종달·성산 농경지, 성산 동쪽 연안)입니다. 점선 "관측" 배지는 기록이 많이 모인 곳이라는 뜻입니다.', icon: '⚠' },
];

export function RightPanel(props: Props) {
  const {
    risk,
    scenario,
    presetKey,
    isNoDaesusan,
    monthIdx,
    hour,
    cutIds,
    onToggleCut,
    onPreset,
    selectedId,
    onSelect,
    chart,
    onMonth,
    onSelectInfo,
    emphasize,
    onLegendHover,
    onLegendClick,
    onClose,
    topics,
    activeTopic,
    onSwitchTopic,
    showOreumSection = false,
  } = props;
  const scenarioName = scenarioLabel(presetKey, isNoDaesusan);
  const curVals = chart.map((c) => (presetKey === 'none' ? c.none : presetKey === 'ols' ? c.ols : c.current));
  const heroLine = heroLineBirds(monthIdx, hour, risk, scenarioName, curVals);
  const cutCount = scenario.stats.filter((s) => s.status === 'cut').length;
  const peakM = curVals.indexOf(Math.max(...curVals));
  const lowM = curVals.indexOf(Math.min(...curVals));
  const mig = migrationOf(monthIdx);
  const migSeason = migrationSeasonOf(monthIdx);

  // 위험 등급(모델 가정 기준의 표시용 구분): 3건 미만 낮음 / 3~6건 주의 / 6~10건 높음 / 10건 이상 매우 높음
  // 위험 수준은 제주공항에 보고된 비율(이착륙 1만 회당 약 1.3건)을 기준 배수로 나눈 표시용 구분이다
  const lvl =
    risk.expectedPer10k >= 4.0
      ? { cls: 'lvl-4', label: '매우 높음' }
      : risk.expectedPer10k >= 2.6
        ? { cls: 'lvl-3', label: '높음' }
        : risk.expectedPer10k >= 1.3
          ? { cls: 'lvl-2', label: '평균 이상' }
          : { cls: 'lvl-1', label: '평균 이하' };

  return (
    <aside className={`panel panel-right risk-${lvl.cls}`}>
      <div className="sheet-head">
        <b>분석 · 버드스트라이크</b>
        <button className="sheet-close" onClick={onClose} aria-label="분석 닫기">
          <span className="sc-mobile">✕ 닫기</span>
          <span className="sc-desktop">접기 ▶</span>
        </button>
      </div>
      {topics && activeTopic && onSwitchTopic && <PanelTabs topics={topics} active={activeTopic} onSwitch={onSwitchTopic} />}

      {/* ── 1단계: 핵심 KPI + 한 줄 해설 ── */}
      <section className="panel-section">
        <div className="kpi-top">
          <span className="kpi-tab kpi-tab-birds">버드스트라이크</span>
          <span className="kpi-scenario">{scenarioName}</span>
          <span className="section-tag kpi-time">
            {MONTHS[monthIdx]} · {fmtHour(hour)}
          </span>
        </div>

        <div className={`risk-level ${lvl.cls}`} title="제주공항에 보고된 비율(1만 회당 약 1.3건)을 기준으로 나눈 표시용 구분입니다. 관측 기록 편향·가정에 따라 달라질 수 있습니다.">
          <span className="risk-level-pulse" aria-hidden />
          <span className="risk-level-label">위험 수준</span>
          <b>{lvl.label}</b>
          <span className="risk-level-note">모델 추정 · 표시용 구분</span>
        </div>

        <div className="risk-hero">
          <div>
            <div className="risk-number">
              {risk.expectedPer10k.toFixed(1)}
              <small>건</small>
              <em className="risk-est" title="실제 관측 기록과 가정을 바탕으로 계산한 추정값입니다">추정</em>
            </div>
            <div className="risk-unit">이착륙 1만 회당 예상 충돌 건수 · {MONTHS[monthIdx]} {fmtHour(hour)} 기준</div>
          </div>
          <div className="risk-ci">
            <span title="같은 조건으로 4만 번 반복했을 때 결과가 들어갈 법한 90% 범위입니다. 우연히 달라지는 정도만 반영하며, 가정이 틀릴 위험은 담지 않습니다.">90% 예상 범위 · 4만 회 반복 기준</span>
            <b>
              {risk.lowPer10k.toFixed(1)} – {risk.highPer10k.toFixed(1)}
            </b>
            <span className="risk-cal">제주공항 실제 보고 비율(0.013%)에 맞춤</span>
          </div>
        </div>

        <p className="kpi-line">
          <span className="kpi-line-label">한 줄 해설</span>
          {heroLine}
        </p>

        {(() => {
          const base = presetKey === 'none' ? chart[monthIdx].ols : chart[monthIdx].none;
          const delta = chart[monthIdx].current - base;
          const pct = base > 0.05 ? (delta / base) * 100 : 0;
          const baseLabel = presetKey === 'none' ? 'KDI 방식 대비' : '최소 깎기 대비';
          return (
            <div className="delta-line">
              <span>{baseLabel}</span>
              <b className={delta > 0.02 ? 'amber' : delta < -0.02 ? 'green' : ''}>
                {Math.abs(delta) < 0.02 ? '차이 없음 (±0.0건)' : `${delta > 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}건 (${delta > 0 ? '+' : '−'}${Math.abs(pct).toFixed(0)}%)`}
              </b>
            </div>
          );
        })()}

        <div className="bars" aria-label="종군별 위험 비중">
          {risk.bySpecies.map((s) => (
            <div key={s.id} className="bar-row" title={`${s.name} · ${(s.share * 100).toFixed(1)}%`}>
              <span className="bar-label">{s.name}</span>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${Math.max(2, s.share * 100)}%`, background: s.color }} />
              </div>
              <span className="bar-value">{Math.round(s.share * 100)}%</span>
            </div>
          ))}
        </div>
        <p className="risk-driver">
          현재 가장 큰 요인은 <b>{risk.bySpecies[0].name}({Math.round(risk.bySpecies[0].share * 100)}%)</b>와{' '}
          <b>{risk.byOp[0].label}</b>입니다. 비상도민회의는 정부 평가가 2021년보다 조류충돌 위험도를 낮췄다고 주장합니다(아래 ‘비상도민회의
          주장’에 근거·원문 링크). 이 모델은 그 주장을 확인하기 위한 비교 도구로, 제주공항에 보고된 비율(1만 회당 약 1.3건)을 기준으로
          맞췄는데 보고되지 않은 충돌은 빠져 있어 실제 위험이 이보다 낮다고 단정할 수 없습니다.
        </p>
        <p className="footnote">
          숫자는 가정에 따라 달라지지만, <b>어느 계절·구간·새 종류에서 위험이 커지는지</b>와 시나리오별 차이를 읽는 데 써 주세요.
        </p>

        <Accordion title="비상도민회의 주장 (핵심)" meta="1순위 · 2026-12-25 확인" defaultOpen>
          <ul className="explain-list" style={{ margin: 0, paddingLeft: 18 }}>
            {CIVIC_CLAIMS.filter((c) => c.topic === '새 충돌').map((c) => {
              const src = claimSources(c);
              return (
                <li key={c.id} style={{ marginBottom: 8 }}>
                  <b>{c.claim}</b> — {c.detail}{' '}
                  <span style={{ opacity: 0.85 }}>
                    (비상도민회의 주장 · 근거:{' '}
                    {src.map((s, i) => (
                      <span key={s.id}>
                        {i > 0 && ', '}
                        {s.publisher} {s.date}{' '}
                        <a href={s.url} target="_blank" rel="noreferrer noopener">
                          원문
                        </a>
                      </span>
                    ))}
                    )
                  </span>
                </li>
              );
            })}
          </ul>
        </Accordion>

        <Accordion title="운항 구간별 기여" meta="접근·출발 4개 구간">
          <div className="op-list">
            {risk.byOp.map((o) => (
              <div key={o.id} className="op-row">
                <span>{o.label}</span>
                <b>{o.rate.toFixed(1)}건</b>
              </div>
            ))}
          </div>
          <p className="footnote">구간별 값도 같은 가정 위에서 계산된 상대 비교용 수치입니다. 위치별 분포는 관측 기록 기반이지만 비행 높이·새 마릿수·충돌 범위·전체 숫자 맞춤값은 가정입니다.</p>
        </Accordion>

        <Accordion title="관측 분포 · 검증" meta="GBIF 관측 기록 기반">
          <div className="op-list obs-list">
            <div className="op-row">
              <span>사용 관측 기록 ({BIRD_SPATIAL.period})</span>
              <b>{BIRD_SPATIAL.recordsUsed.toLocaleString()}건</b>
            </div>
            <div className="op-row">
              <span>위치별 분포는 어떻게 계산했나</span>
              <b>0.25km 칸 · 1km 범위로 부드럽게</b>
            </div>
            <div className="op-row">
              <span>과거로 맞춰 본 미래 기록(2023–2026)</span>
              <b>평균의 12.3–21.5배</b>
            </div>
            <div className="op-row">
              <span>예전 가정 위치가 담았던 기록</span>
              <b>29.9–44.1%</b>
            </div>
            <div className="op-row">
              <span>10월 07시 위험 비중 (관측 반영)</span>
              <b>갈매기 50 · 텃새 27 · 철새 22%</b>
            </div>
            <div className="op-row">
              <span>전체 숫자 맞춤 기준</span>
              <b>제주공항 0.013% ≈ 1만 회당 1.3건</b>
            </div>
          </div>
          <p className="footnote">
            GBIF에 올라온 새 관측 기록 {BIRD_SPATIAL.recordsRaw.toLocaleString()}건 중 위치 오차가 5km를 넘거나 분류가 어려운 기록을 뺀{' '}
            {BIRD_SPATIAL.recordsUsed.toLocaleString()}건(2010–2026년, 24×24km)을 썼습니다. 기록 1건을 0.25km 칸에 놓고 주변 1km까지 부드럽게 퍼지게 합산한 뒤,
            “평균적인 칸 = 1”이 되도록 맞춰 위치별 위험 정도를 계산했습니다. 2010–2022년 기록으로 만든 지도를 2023–2026년 기록으로 시험했을 때, 실제 기록이 있는 칸의 값이 평균 칸보다 12.3–21.5배 높았습니다.
            반면 예전에 가정으로 잡았던 위치들은 실제 기록의 29.9–44.1%만 담고 있었습니다. 다만 관측 기록 수는 새의 마릿수가 아니고, 사람들이 많이 찾는 해안·마을에 치우칩니다.
            비행 고도·마릿수·몸집에 따른 충돌 범위·시간대별 활동은 여전히 가정입니다. 전체 숫자는 제주공항에 보고된 조류충돌 비율 0.013%(2019~2024.8월 119건/92만6,699편, 이착륙 1만 번당 약 1.3건; 경향신문·서울경제 2024-12-29)에 맞췄는데, 보고되지 않은 사고가 있을 수 있고 기존 공항의 퇴치 활동 환경에서 나온 값입니다. 같은 자료를 0.0113%로 보도한 기사도 있습니다(한겨레 2024-12-29).
          </p>
        </Accordion>

        <Accordion title="참고 — 정부·용역기관은 이렇게 밝혔다" meta="확인·대조용">
          <div className="op-list">
            <div className="op-row">
              <span>국토부 2023 전략환경영향평가 조류충돌 위험도(TPDS)</span>
              <b>4.61~14.32건/년</b>
            </div>
            <div className="op-row">
              <span>같은 평가의 제주공항 대비</span>
              <b>2.7~8.3배</b>
            </div>
            <div className="op-row">
              <span>제주공항 2022~2026.6월 충돌 건수</span>
              <b>180건 (전국 1,126건의 16%)</b>
            </div>
            <div className="op-row">
              <span>국립생물자원관 겨울철새 서식지 평가</span>
              <b>‘제주해안 동측’ 1위(0.798점)</b>
            </div>
          </div>
          <p className="footnote">
            국토부 2023년 전략환경영향평가 최종안(본안)은 예정지 반경 13km에서 조류 140여 종·약 5만 6천 마리를 확인하고 연간 피해
            조류충돌(TPDS)을 4.61~14.32건으로 추산했습니다(제주공항 1.72건의 2.7~8.3배, KBS 2023-03-09). TPDS는 ‘연간 피해를 준 충돌
            건수’라서 이 앱의 ‘이착륙 1만 회당 보고 건수’와 정의가 달라 직접 비교할 수 없습니다. 국립생물자원관은 2026-11-11 전국
            겨울철새 서식지 100곳 중 ‘제주해안 동측’을 1위로 평가했습니다(한겨레 2026-11-11). 제주공항 180건은 한국공항공사
            자료(KBS 2026-09-29)입니다. 위 비상도민회의 주장과 다른 부분은 이 자료를 대조용으로 함께 보세요.
          </p>
        </Accordion>

        <Accordion title="지도 기호 읽는 법" meta="기호에 마우스를 올리면 지도에서 강조">
          <div className="map-legend-list">
            {BIRD_LEGEND.map((l) => (
              <button
                key={l.key}
                type="button"
                className={`ml-row ml-btn ${emphasize === l.key ? 'is-active' : ''}`}
                onMouseEnter={() => onLegendHover(l.key)}
                onMouseLeave={() => onLegendHover(null)}
                onFocus={() => onLegendHover(l.key)}
                onBlur={() => onLegendHover(null)}
                onClick={() => onLegendClick(l.key)}
                title="마우스를 올리면 지도에서 강조, 누르면 고정"
              >
                <i className={`ml-swatch ${l.swatch}`} aria-hidden>
                  {l.icon === 'bird' ? (
                    <svg viewBox="0 0 24 14" width="22" height="13">
                      <path d="M1 9 L8 6.5 L12 1 L14.5 6 L23 7.5 L14.5 9.2 L11.5 13.5 L9.2 9.6 Z" fill="currentColor" />
                    </svg>
                  ) : (
                    l.icon
                  )}
                </i>
                <span>
                  <b>{l.title}</b> — {l.desc}
                </span>
              </button>
            ))}
          </div>
          <div className="bird-key">
            <div className="hl-head">
              <b>새 모양 · 색 구분</b>
              <span>종군별 실루엣·구분색 · 실제 깃털색 아님</span>
            </div>
            <div className="bk-rows">
              {BIRD_SPECIES.map((sp) => (
                <span key={sp.id} className="bk-item" title={sp.examples}>
                  <i style={{ background: sp.color }} aria-hidden />
                  {sp.name.replace(/\s*\(.*\)$/, '')}
                </span>
              ))}
              <span className="bk-item bk-risky" title="현재 항공기 중심에서 수평 0.3km·수직 60m 이내">
                <i aria-hidden />
                항공기 접촉 가능(붉게)
              </span>
            </div>
            <p className="bk-note">
              갈매기류·철새·텃새·맹금류는 실루엣과 색이 각각 다릅니다(색은 임의 구분이며 실제 깃털색·위험도와 무관). 붉은·주황 새는 종과 관계없이 지금 항공기와 접촉 가능한 거리(수평 0.3km·수직 60m 이내)에 있는 개체만 표시한 것이며, 그 둘레의 빨간 원은 접촉 위험을 눈에 띄게 하기 위한 연출입니다.
            </p>
          </div>
          <div className="habitat-list">
            <div className="hl-head">
              <b>서식지·관측 밀집 {HABITAT_SITES.length}곳</b>
              <span>누르면 상세 카드가 열립니다</span>
            </div>
            <div className="hl-chips">
              {HABITAT_SITES.map((s) => (
                <button
                  key={s.infoId}
                  type="button"
                  className={`hl-chip hl-${s.basis}`}
                  onClick={() => onSelectInfo(s.infoId)}
                  title={s.basis === 'place' ? '공개 지도(OpenStreetMap) 좌표 기반 위치' : 'GBIF 관측 기록이 많이 모인 곳(반경 2.5km 기록 수)'}
                >
                  {s.name}
                  <i>{s.basis === 'place' ? '지도 좌표' : `관측 ${(s.records ?? 0).toLocaleString()}건`}</i>
                </button>
              ))}
            </div>
          </div>
        </Accordion>
      </section>

      {/* ── 2단계: 월별 버드스트라이크 위험 차트 ── */}
      <section className="panel-section">
        <div className="section-head">
          <h2>월별 버드스트라이크 위험</h2>
          <span className="section-tag">{MONTHS[monthIdx]} {fmtHour(hour)} · 이착륙 1만 회당 · 추정</span>
        </div>
        <p className="chart-explain">
          1~12월 각 달의 예상 충돌 건수(추정)를 <b>최소 절취 ↔ KDI 방식</b>으로 비교합니다. 모두 지금 시각({fmtHour(hour)}) 기준이며{' '}
          <b>막대를 누르면 그 달로 이동</b>하고 설명 카드가 열립니다.
        </p>
        {/* 사계절 이동 추이 — 실제 관측 분포가 아닌 모식·가정임을 함께 명시한다 */}
        <div className={`mig-card mig-${migSeason.id}`}>
          <div className="mig-head">
            <b>사계절 이동 추이</b>
            <span>봄 ↑ 남→북 · 가을 ↓ 북→남</span>
          </div>
          <div className="mig-seasons" role="list" aria-label="사계절 철새 이동 구분">
            {MIGRATION_SEASONS.map((s) => (
              <div
                key={s.id}
                role="listitem"
                className={`mig-season ${s.id === migSeason.id ? 'active' : ''} ${s.dirZ === 0 ? 'stay' : ''}`}
                style={{ ['--mig-c' as string]: s.color }}
                title={`${s.label} (${s.monthText}) — ${s.desc}`}
              >
                <span className="mig-arrow" aria-hidden>
                  {s.arrow}
                </span>
                <b>{s.label}</b>
                <small>{s.monthText}</small>
                <em>{s.dirText}</em>
              </div>
            ))}
          </div>
          <p className="mig-now">
            <span className="mig-now-dir">{mig.dirZ === 0 ? '●' : mig.dirZ === -1 ? '↑' : '↓'}</span>
            <b>{mig.monthLabel}</b> — {mig.note}
            {mig.dirZ !== 0 && <span className="mig-now-tag">{mig.dirText === '남→북' ? '남→북 북상' : '북→남 남하'}</span>}
          </p>
          <p className="mig-note">
            <b>계절 도래 지수는 GBIF 실제 관측 기록</b>(성산읍 일대 {GBIF_OBS.bbox}, {GBIF_OBS.totalRecords.toLocaleString()}건 · {GBIF_OBS.retrieved} 조회, eBird 중심)의
            월별 분포를 종류별로 맞춘 값입니다. <b>위치별 분포도 GBIF 관측 기록이 많이 모인 곳일수록 위험하게 계산</b>했지만, 관측 기록 수는 새의 마릿수가 아니고 사람들이 찾는 곳에 치우칩니다.{' '}
            <b>마릿수·비행 고도·충돌 범위·시간대별 활동은 가정</b>이며, 이동 방향(봄 남→북 / 가을 북→남)은 철새 이동 경로를 참고했습니다.
          </p>
        </div>
        <MonthChart chart={chart} monthIdx={monthIdx} presetKey={presetKey} onMonth={onMonth} onSelectInfo={onSelectInfo} />
        <div className="chart-legend">
          <span>
            <i style={{ background: '#7dd3fc' }} /> 최소 깎기 (오름 유지)
          </span>
          <span>
            <i style={{ background: '#fb7185' }} /> KDI 방식 (10곳 검토)
          </span>
          {presetKey === 'custom' && (
            <span>
              <i style={{ background: '#fbbf24', borderRadius: '50%' }} /> 사용자 선택
            </span>
          )}
          <span>
            <i className="lg-now" /> 지금 선택한 달
          </span>
        </div>
        <p className="chart-read">
          지금은 <b>{MONTHS[monthIdx]}</b> · <b>{curVals[monthIdx].toFixed(1)}건</b>
          <br />
          가장 높은 달 <b>
            {peakM + 1}월 {curVals[peakM].toFixed(1)}건
          </b>{' '}
          · 가장 낮은 달 <b>
            {lowM + 1}월 {curVals[lowM].toFixed(1)}건
          </b>
          <br />
          <span className="chart-read-sub">
            봄·가을 이동 시기와 겨울철에 값이 커지고 여름에 작아지는 것은 GBIF 실제 관측 기록(성산읍 일대 {GBIF_OBS.totalRecords.toLocaleString()}건)의 월별 기록 수를
            종류별로 비교하기 쉽게 맞춘 결과입니다(사람들이 많이 찾는 곳·계절에 기록이 더 많이 쌓이는 점은 반영되지 않은 한계가 있음).
          </span>
        </p>
      </section>

      {/* ── 2단계: 절취 대상 오름 목록 (오름 절취 주제가 켜졌을 때만) ── */}
      {showOreumSection && (
      <section className="panel-section">
        <div className="section-head">
          <h2>깎는 오름</h2>
          <span className="section-tag">
            검토 10곳 · 현재 {cutCount}곳 깎음
          </span>
        </div>
        <p className="chart-explain">
          오름을 누르면 상세 카드가 열립니다. KDI 방식은 높이 제한(OLS)을 넘는 <b>9곳</b>만 깎고, <b>은월봉</b>은 단순화한 높이 한계(먼 곳 기준 약 200m)보다 낮아 영향이 없는 것으로 계산됩니다. 영향 없는 오름은 지도 이름표 없이 이 목록에서만 보여 줍니다.
        </p>
        <Accordion title="오름 10곳 목록 · 깎기 켜기/끄기" meta={`현재 ${cutCount}곳 깎음`}>
          <div className="oreum-list">
            {OREUMS.map((o, i) => {
              const st = scenario.stats[i];
              const badge =
                st.status === 'cut'
                  ? { text: `−${Math.round(st.cutDepthM)}m`, cls: 'cut' }
                  : st.status === 'obstacle'
                    ? { text: `초과 +${Math.round(st.remainingObstacleM)}m`, cls: 'obstacle' }
                    : { text: '영향 없음', cls: 'clear' };
              return (
                <div
                  key={o.id}
                  className={`oreum-row ${selectedId === o.id ? 'selected' : ''} ${st.cut ? 'is-cut' : ''}`}
                  onClick={() => {
                    onSelect(o.id);
                    onSelectInfo(`oreum:${o.id}`);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      onSelect(o.id);
                      onSelectInfo(`oreum:${o.id}`);
                    }
                  }}
                >
                  <span className="oreum-idx">{String(i + 1).padStart(2, '0')}</span>
                  <div className="oreum-main">
                    <span className="oreum-name">{o.name}</span>
                    <span className="oreum-meta">
                      높이 {Math.round(st.modelPeakM)}m · 보도 깎기 {o.reportedCut}m · {BASIS_LABEL[o.locationBasis]}
                    </span>
                  </div>
                  <span className={`oreum-badge ${badge.cls}`}>{badge.text}</span>
                  <label className="cut-toggle" title={st.cut ? '절취 대상에서 제외' : '절취 대상에 포함'} onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={st.cut} onChange={() => onToggleCut(o.id)} aria-label={`${o.name} 절취 여부`} />
                    <span className="switch switch-sm" aria-hidden />
                  </label>
                </div>
              );
            })}
          </div>
          {presetKey === 'custom' && (
            <div className="custom-note">
              <span>사용자 선택 시나리오입니다.</span>
              <button className="link-btn" onClick={() => onPreset('none')}>
                최소 깎기로
              </button>
              <button className="link-btn" onClick={() => onPreset('ols')}>
                KDI 방식으로
              </button>
            </div>
          )}
        </Accordion>
        {selectedId && (
          <button
            className="link-btn"
            onClick={() => {
              onSelectInfo(`oreum:${selectedId}`);
            }}
          >
            선택한 오름 상세 카드 다시 보기 →
          </button>
        )}
      </section>
      )}
    </aside>
  );
}

function MonthChart({
  chart,
  monthIdx,
  presetKey,
  onMonth,
  onSelectInfo,
}: {
  chart: ChartDatum[];
  monthIdx: number;
  presetKey: PresetKey | 'custom';
  onMonth: (m: number) => void;
  onSelectInfo: (infoId: string) => void;
}) {
  const W = 316;
  const H = 144;
  const left = 26;
  const right = 4;
  const top = 24;
  const bottom = 26;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const maxV = Math.max(0.5, ...chart.map((c) => Math.max(c.none, c.ols, presetKey === 'custom' ? c.current : 0))) * 1.12;
  const groupW = plotW / 12;
  const barW = 7;
  const y = (v: number) => top + plotH - (v / maxV) * plotH;

  const customPts = chart.map((c, m) => `${left + groupW * (m + 0.5)},${y(c.current)}`).join(' ');

  return (
    <svg
      className="month-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="1~12월 각 달의 예상 충돌 건수(추정, 이착륙 1만 회당)를 최소 절취와 KDI 방식으로 비교한 막대그래프. 막대를 누르면 그 달로 이동하고 설명 카드가 열립니다."
    >
      <text x={left - 2} y={9} className="chart-unit">
        예상 충돌 건수 (추정 · 이착륙 1만 회당)
      </text>
      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <line x1={left} x2={W - right} y1={y(maxV * t)} y2={y(maxV * t)} stroke="rgba(148,163,184,0.16)" strokeWidth="1" />
          <text x={left - 4} y={y(maxV * t) + 3} textAnchor="end" className="chart-tick">
            {(maxV * t).toFixed(1)}
          </text>
        </g>
      ))}
      <rect
        x={left + groupW * monthIdx + 1}
        y={top}
        width={groupW - 2}
        height={plotH}
        rx="3"
        fill="rgba(94,234,212,0.1)"
        stroke="rgba(94,234,212,0.55)"
        strokeWidth="1"
        strokeDasharray="3 2"
      />
      {chart.map((c, m) => {
        const cx = left + groupW * (m + 0.5);
        const hn = Math.max(1.5, (c.none / maxV) * plotH);
        const ho = Math.max(1.5, (c.ols / maxV) * plotH);
        return (
          <g
            key={m}
            onClick={() => {
              onMonth(m);
              onSelectInfo(`month:${m}`);
            }}
            style={{ cursor: 'pointer' }}
          >
            <title>{`${m + 1}월 · 최소 절취 ${c.none.toFixed(2)}건 / KDI 방식 ${c.ols.toFixed(2)}건${presetKey === 'custom' ? ` / 사용자 선택 ${c.current.toFixed(2)}건` : ''} — 누르면 그 달로 이동하고 설명 카드가 열립니다`}</title>
            <rect x={left + groupW * m} y={top} width={groupW} height={H - top} fill="transparent" />
            <rect x={cx - barW - 1} y={top + plotH - hn} width={barW} height={hn} rx="1.5" fill="#7dd3fc" opacity={monthIdx === m ? 1 : 0.72} />
            <rect x={cx + 1} y={top + plotH - ho} width={barW} height={ho} rx="1.5" fill="#fb7185" opacity={monthIdx === m ? 1 : 0.78} />
            <text x={cx} y={H - 12} textAnchor="middle" className={`chart-month ${monthIdx === m ? 'active' : ''}`}>
              {m + 1}
            </text>
          </g>
        );
      })}
      {presetKey === 'custom' && <polyline points={customPts} fill="none" stroke="#fbbf24" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />}
      {presetKey === 'custom' &&
        chart.map((c, m) => (
          <circle key={m} cx={left + groupW * (m + 0.5)} cy={y(c.current)} r={monthIdx === m ? 3.4 : 2.2} fill="#fbbf24" stroke="#0b1220" strokeWidth="1" pointerEvents="none" />
        ))}
      <line x1={left} x2={W - right} y1={top + plotH} y2={top + plotH} stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
      {(() => {
        const c = chart[monthIdx];
        const cur = presetKey === 'none' ? c.none : presetKey === 'ols' ? c.ols : c.current;
        const cx = left + groupW * (monthIdx + 0.5);
        return (
          <g pointerEvents="none">
            <text x={cx} y={top - 7} textAnchor="middle" className="chart-cur">
              {cur.toFixed(1)}건
            </text>
            <text x={cx} y={H - 1} textAnchor="middle" className="chart-now-tag">
              ▲ 지금
            </text>
          </g>
        );
      })()}
    </svg>
  );
}
