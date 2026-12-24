import { Accordion } from './Accordion';
import { fmtHour, heroLineFlood, scenarioLabel } from '../content/explain';
import { FLOOD_ASSUMPTIONS, SUMGGOL_FACTS } from '../data/sumgol';
import { formatVolume } from '../sim/scenario';
import type { HiddenDrainMode, SumgolResult } from '../sim/sumgol';
import { PanelTabs } from './TopicBar';
import type { Topic } from './TopBar';

interface Props {
  mode: HiddenDrainMode;
  rainfallMm: number;
  result: SumgolResult;
  presetKey: string;
  isNoDaesusan: boolean;
  monthIdx: number;
  hour: number;
  onReplay: () => void;
  onOpenMethod: () => void;
  /** 침수 구역 클릭 → 상세 카드 */
  onSelectInfo: (infoId: string) => void;
  /** 범례 기호 호버/클릭 → 지도 레이어 강조 */
  emphasize: string | null;
  onLegendHover: (key: string | null) => void;
  onLegendClick: (key: string) => void;
  onClose?: () => void;
  topics?: Topic[];
  activeTopic?: Topic;
  onSwitchTopic?: (t: Topic) => void;
}

const FLOOD_LEGEND: { key: string; swatch: string; title: string; desc: string }[] = [
  { key: 'water', swatch: 'ml-water', title: '파란 원판', desc: '침수 지역 — 단순 계산으로 구한 높이까지 낮은 땅에 고인 물입니다.' },
  { key: 'ripple', swatch: 'ml-ripple', title: '퍼지는 물결 고리', desc: '물이 차오를 때 수면에 퍼지는 물결입니다. 보기 위한 효과이며 측정값이 아닙니다.' },
  { key: 'buried', swatch: 'ml-buried', title: '붉은 고리', desc: '공항 부지 안 숨골 — 공항을 지으면 흙에 덮인다고 가정한 곳이며 깜빡입니다.' },
  { key: 'keep', swatch: 'ml-keep', title: '파란 고리', desc: '부지 밖 숨골(또는 숨골을 유지할 때) — 빗물이 땅속으로 빠지는 구멍입니다.' },
  { key: 'stream', swatch: 'ml-stream', title: '온평천(가정 위치)', desc: '부지를 지나 바다로 흐르는 하천(위치는 가정). 공항을 지으면 흐린 회색으로 바뀝니다.' },
];

/** 숨골·침수 분석 패널 — 버드스트라이크 패널(RightPanel)과 완전히 분리된 전용 화면 */
export function FloodPanel({
  mode,
  rainfallMm,
  result,
  presetKey,
  isNoDaesusan,
  monthIdx,
  hour,
  onReplay,
  onOpenMethod,
  onSelectInfo,
  emphasize,
  onLegendHover,
  onLegendClick,
  onClose,
  topics,
  activeTopic,
  onSwitchTopic,
}: Props) {
  const flooded = result.floodedAreaKm2 > 0.005 && result.maxDepthM > 0.02;
  const maxDepth = Math.max(1, ...result.zones.map((z) => z.maxDepthM));
  const buried = mode === 'buried';
  const scenarioName = scenarioLabel(presetKey, isNoDaesusan);
  const heroLine = heroLineFlood(monthIdx, hour, mode, rainfallMm, result);

  return (
    <aside className="panel panel-right flood-panel">
      <div className="sheet-head">
        <b>분석 · 숨골·침수</b>
        <button className="sheet-close" onClick={onClose} aria-label="분석 닫기">
          <span className="sc-mobile">✕ 닫기</span>
          <span className="sc-desktop">접기 ▶</span>
        </button>
      </div>
      {topics && activeTopic && onSwitchTopic && <PanelTabs topics={topics} active={activeTopic} onSwitch={onSwitchTopic} />}

      <section className="panel-section">
        <div className="kpi-top">
          <span className="kpi-tab kpi-tab-flood">숨골 · 침수</span>
          <span className="kpi-scenario">{scenarioName}</span>
          <span className="kpi-scenario kpi-scenario-sub">{buried ? '공항 건설 · 숨골 매몰' : '숨골 · 온평천 유지'}</span>
          <span className="section-tag kpi-time">
            {fmtHour(hour)} · 강우 {rainfallMm}mm
          </span>
        </div>

        <div className={`flood-hero ${flooded ? 'is-flood' : 'is-dry'}`}>
          <div className="flood-hero-top">
            <span className="flood-status">
              <i aria-hidden />
              {flooded ? '침수 발생' : '침수 없음'}
            </span>
            <span className="flood-mode-tag">{buried ? '매몰 가정' : '유지 가정'}</span>
          </div>
          <div className="flood-hero-nums">
            <div>
              <b>{result.floodedAreaKm2.toFixed(2)}</b>
              <small>㎢ 침수 면적</small>
            </div>
            <div>
              <b>{result.maxDepthM.toFixed(1)}</b>
              <small>m 최대 수심</small>
            </div>
            <div>
              <b>{formatVolume(result.runoffM3)}</b>
              <small>땅 위로 흐른 빗물</small>
            </div>
          </div>
        </div>

        <p className="kpi-line">
          <span className="kpi-line-label">한 줄 해설</span>
          {heroLine}
        </p>

        <div className="flood-zones">
          {result.zones.map((z) => {
            const wet = z.levelM != null && z.maxDepthM > 0.02;
            const pct = wet ? Math.max(4, (z.maxDepthM / maxDepth) * 100) : 0;
            return (
              <button
                key={z.id}
                type="button"
                className={`flood-zone flood-zone-btn ${wet ? 'is-wet' : ''}`}
                onClick={() => onSelectInfo(`zone:${z.id}`)}
                title="구역 상세 설명 보기"
              >
                <div className="flood-zone-head">
                  <span className="flood-zone-name">{z.name}</span>
                  {wet ? (
                    <b>
                      최대 {z.maxDepthM.toFixed(1)}m · {z.floodedAreaKm2.toFixed(2)}㎢
                    </b>
                  ) : (
                    <b className="dry">침수 없음</b>
                  )}
                </div>
                <div className="flood-bar">
                  <div className="flood-bar-fill" style={{ width: `${pct}%` }} />
                  {wet && <span className="flood-bar-wave" aria-hidden />}
                </div>
                <div className="flood-zone-meta">
                  {wet ? (
                    <>
                      <span>수위 해발 {z.levelM!.toFixed(1)}m</span>
                      <span>고인 물 {formatVolume(z.volumeM3)}</span>
                      <span>배분 {Math.round(z.weight * 100)}%</span>
                    </>
                  ) : (
                    <span>{buried ? '이 구역에는 물이 고이지 않았습니다' : '숨골·온평천으로 배수'}</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <button className={`btn btn-sm btn-block flood-replay ${flooded ? '' : 'is-disabled'}`} onClick={onReplay} disabled={!flooded}>
          ▶ 침수 과정 다시 보기
        </button>
        <p className="footnote">
          수위·면적은 <b>울퉁불퉁한 땅에 물을 부어 낮은 곳부터 채우는 단순 계산(그릇 모델)</b> 결과이며 실제 침수 예측이 아닙니다. 애니메이션·물결·빗줄기는 <b>보기 위한 효과</b>입니다.
          {buried
            ? ' 숨골과 온평천이 막혀 비가 갈 곳이 줄었다면 평소 비에도 낮은 땅이 잠길 수 있다는 점이 이 모델이 보여 주는 핵심 우려입니다. 실제 배수시설·지하수 상태에 따라 달라질 수 있습니다.'
            : ' 숨골·온평천이 빗물을 지하·바다로 빼낸다고 가정해 지표 침수가 없는 상태입니다. ‘공항 건설(매몰)’로 바꾸면 차이를 볼 수 있습니다.'}
        </p>

        <Accordion title="지도 기호 읽는 법" meta="기호에 마우스를 올리면 지도에서 강조">
          <div className="map-legend-list">
            {FLOOD_LEGEND.map((l) => (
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
                <i className={`ml-swatch ${l.swatch}`} aria-hidden />
                <span>
                  <b>{l.title}</b> — {l.desc}
                </span>
              </button>
            ))}
          </div>
        </Accordion>
      </section>

      <section className="panel-section">
        <Accordion title="계산에 쓴 가정" meta="임의값 · 실제 조사 아님">
          <ul className="flood-assume">
            <li>
              <span>매몰되는 숨골</span>
              <b>
                {buried ? result.buriedCount : 0} / {result.buriedCount + result.activeCount}곳
              </b>
              <em>대표 위치로 잡은 곳 기준</em>
            </li>
            <li>
              <span>부지에서 흘러나가는 비율(유출계수)</span>
              <b>{buried ? FLOOD_ASSUMPTIONS.footprintRunoff : '—'}</b>
              <em>비 온 양 가운데 땅 위로 흘러나가는 비율. 나머지는 땅속으로 스며든다고 가정</em>
            </li>
            <li>
              <span>서쪽 고지 유효 유출 면적</span>
              <b>{buried ? `${FLOOD_ASSUMPTIONS.upstreamEffectiveKm2}㎢` : '—'}</b>
              <em>서쪽 높은 땅에서 부지 쪽 낮은 땅으로 흘러온다고 본 면적</em>
            </li>
            <li>
              <span>구역 배분</span>
              <b>{result.zones.map((z) => `${Math.round(z.weight * 100)}%`).join(' / ')}</b>
              <em>{result.zones.map((z) => z.name).join(' · ')}</em>
            </li>
          </ul>
        </Accordion>
      </section>

      <section className="panel-section">
        <Accordion title="왜 물이 고일까" meta="정부·언론 자료로 확인된 사실">
          <p className="flood-fact">
            예정지 숨골은 전략환경영향평가 초안 <b>{SUMGGOL_FACTS.eiaCount}곳</b>(2019)에서 시작해, 주민·환경단체가 한 달 동안 조사한{' '}
            <b>{SUMGGOL_FACTS.survey2019}곳</b>(2019-08, 기존 8곳 외 {SUMGGOL_FACTS.survey2019Added}곳 추가), 국토부 평가서에서는{' '}
            <b>{SUMGGOL_FACTS.official2023}곳</b>(2023-03, 인공 {SUMGGOL_FACTS.artificial2023}·자연 {SUMGGOL_FACTS.natural2023}, 보존가치가
            높다고 본 곳 {SUMGGOL_FACTS.highValue2023}곳)으로 늘었습니다. KBS는 2023년 4월 “숨골 {SUMGGOL_FACTS.reported2023}여 곳”이라고
            보도했습니다. 숨골은 빗물이 주변보다 빠르게 땅속으로 들어가는 입구입니다(환경부 2023-03-06 정의).
          </p>
          <p className="flood-fact">
            KBS(2023-04-12)는 부지 안 <b>온평천 {SUMGGOL_FACTS.streamKm}km</b>와 <b>저류지(물을 저장하는 곳) {SUMGGOL_FACTS.reservoirs}곳</b>이
            사라질 수 있다고 보도했고, 전문가 자문의견서는 빗물 흡수 면적이 줄어 침수 피해가 커질 것으로 진단했습니다. 수산리·난산리는
            자연재해위험지구입니다.
          </p>
          <p className="flood-fact">
            <b>시민사회 주장:</b> 비상도민회의는 주민과 2년 동안 세 차례 조사해 숨골 <b>{SUMGGOL_FACTS.civicSurvey2023}곳</b>을 찾았다고
            주장합니다(2023-04-13 브리핑). 또 국토부 평가가 빗물이 난산리로 집중된다고 분석하면서도 수산리 등 북쪽을 물이 모여 흐르는 범위(유역)에서 빼
            유역을 축소했다는 의혹이 제기됐습니다(KBS 2023-04-11). 이 패널의 구역 3곳과 배분 비율은 그 분석을 재현한 값이 아닙니다.
          </p>
          <p className="flood-fact">
            평가 절차: 환경부는 2021-07-20 전략환경영향평가를 반려했다가 2023-03-06 조건부 협의했습니다. 본 환경영향평가 초안은
            2026-12-16 국토부의 조사 보완 지시로 제출이 미뤄졌습니다(KBS 2026-12-16).
          </p>
          <button className="link-btn" onClick={onOpenMethod}>
            숨골·침수 모델 가정과 출처 보기 →
          </button>
        </Accordion>
      </section>
    </aside>
  );
}
