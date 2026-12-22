import { FLOOD_ASSUMPTIONS, SUMGGOL_FACTS } from '../data/sumgol';
import { formatVolume } from '../sim/scenario';
import type { HiddenDrainMode, SumgolResult } from '../sim/sumgol';

interface Props {
  mode: HiddenDrainMode;
  rainfallMm: number;
  result: SumgolResult;
  onReplay: () => void;
  onOpenMethod: () => void;
  /** 모바일 바텀 시트 닫기 (데스크톱에서는 숨김) */
  onClose?: () => void;
}

/** 숨골·침수 분석 패널 — 버드스트라이크 패널(RightPanel)과 완전히 분리된 전용 화면 */
export function FloodPanel({ mode, rainfallMm, result, onReplay, onOpenMethod, onClose }: Props) {
  const flooded = result.floodedAreaKm2 > 0.005 && result.maxDepthM > 0.02;
  const maxDepth = Math.max(1, ...result.zones.map((z) => z.maxDepthM));
  const buried = mode === 'buried';
  return (
    <aside className="panel panel-right flood-panel">
      <div className="sheet-head">
        <b>분석 · 숨골·침수</b>
        <button className="sheet-close" onClick={onClose} aria-label="분석 닫기">
          ✕ 닫기
        </button>
      </div>
      <section className="panel-section">
        <div className="section-head">
          <h2>숨골 · 침수 분석</h2>
          <span className="section-tag">강우 {rainfallMm}mm · 모식</span>
        </div>

        <div className={`flood-hero ${flooded ? 'is-flood' : 'is-dry'}`}>
          <div className="flood-hero-top">
            <span className="flood-status">
              <i aria-hidden />
              {flooded ? '침수 발생' : buried ? '침수 없음' : '침수 없음'}
            </span>
            <span className="flood-mode-tag">{buried ? '공항 건설 · 숨골 매몰 가정' : '숨골 · 온평천 유지 가정'}</span>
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
              <small>지표 유출량</small>
            </div>
          </div>
          <p className="flood-hero-sub">
            {flooded
              ? `부지 안 숨골 ${result.buriedCount}곳과 온평천(모식) ${SUMGGOL_FACTS.streamKm}km 구간이 사라져, 빗물이 저지대 ${result.zones.filter((z) => z.levelM != null).length}개 구역에 고인다고 가정했습니다.`
              : buried
                ? '강우량이 적거나 고일 만한 저지대가 없어 침수가 계산되지 않았습니다.'
                : '숨골과 온평천(모식)이 빗물을 지하·바다로 빼낸다고 가정해 지표 침수가 없는 상태입니다.'}
          </p>
        </div>

        <div className="flood-zones">
          {result.zones.map((z) => {
            const wet = z.levelM != null && z.maxDepthM > 0.02;
            const pct = wet ? Math.max(4, (z.maxDepthM / maxDepth) * 100) : 0;
            return (
              <div key={z.id} className={`flood-zone ${wet ? 'is-wet' : ''}`}>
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
              </div>
            );
          })}
        </div>

        <button className={`btn btn-sm btn-block flood-replay ${flooded ? '' : 'is-disabled'}`} onClick={onReplay} disabled={!flooded}>
          ▶ 침수 과정 다시 보기
        </button>
        <p className="footnote">
          애니메이션은 계산된 최종 수위까지 물이 차오르는 과정을 보여주기 위한 <b>시각 효과</b>입니다. 수위·면적은{' '}
          <b>그릇(bathtub) 모식</b>으로 계산한 값이며 실제 수문 예측이 아닙니다.
        </p>

        <details className="map-legend">
          <summary>
            지도 기호 읽는 법 <span>물결 고리 = 수면 물결(연출)</span>
          </summary>
          <div className="ml-row">
            <i className="ml-swatch ml-water" aria-hidden />
            <span>
              <b>파란 원판</b> — 침수 수면. 그릇(bathtub) 모델로 계산한 수위까지 저지대에 고인 물입니다.
            </span>
          </div>
          <div className="ml-row">
            <i className="ml-swatch ml-ripple" aria-hidden />
            <span>
              <b>퍼지는 물결 고리</b> — 물이 차오르며 수면에 퍼지는 물결입니다. <b>연출용 효과</b>이며 데이터가 아닙니다.
            </span>
          </div>
          <div className="ml-row">
            <i className="ml-swatch ml-buried" aria-hidden />
            <span>
              <b>붉은 고리</b> — 부지 안 숨골. 공항 건설 시 매몰된다고 가정한 지점이며 맥박칩니다.
            </span>
          </div>
          <div className="ml-row">
            <i className="ml-swatch ml-keep" aria-hidden />
            <span>
              <b>파란 고리</b> — 부지 밖 숨골(또는 유지 시나리오의 숨골). 빗물이 지하로 배수되는 지점입니다.
            </span>
          </div>
          <div className="ml-row">
            <i className="ml-swatch ml-stream" aria-hidden />
            <span>
              <b>온평천(모식)</b> — 부지 안을 지나 바다로 흐르는 하천. 매몰 시나리오에서는 흐린 회색으로 바뀝니다.
            </span>
          </div>
        </details>
      </section>

      <section className="panel-section">
        <details className="fold">
          <summary>
            모델 가정 <small>임의값 · 실제 조사 아님</small>
          </summary>
          <div className="fold-body">
        <ul className="flood-assume">
          <li>
            <span>매몰되는 숨골</span>
            <b>
              {buried ? result.buriedCount : 0} / {result.buriedCount + result.activeCount}곳
            </b>
            <em>대표 모식 지점 기준</em>
          </li>
          <li>
            <span>부지 유출계수</span>
            <b>{buried ? FLOOD_ASSUMPTIONS.footprintRunoff : '—'}</b>
            <em>포장·정지된 부지에서 표면으로 흐르는 비율</em>
          </li>
          <li>
            <span>서쪽 고지 유효 유출 면적</span>
            <b>{buried ? `${FLOOD_ASSUMPTIONS.upstreamEffectiveKm2}㎢` : '—'}</b>
            <em>부지 쪽 저지대로 모인다고 본 면적</em>
          </li>
          <li>
            <span>구역 배분</span>
            <b>{result.zones.map((z) => `${Math.round(z.weight * 100)}%`).join(' / ')}</b>
            <em>{result.zones.map((z) => z.name).join(' · ')}</em>
          </li>
        </ul>
          </div>
        </details>
      </section>

      <section className="panel-section">
        <details className="fold">
          <summary>
            왜 이런 우려가 있나 <small>보도 사실</small>
          </summary>
          <div className="fold-body">
        <p className="flood-fact">
          예정지 일대 숨골은 전략환경영향평가 초안 <b>{SUMGGOL_FACTS.eiaCount}곳</b>에서 시작해, 2019년 주민·환경단체 조사에서{' '}
          <b>{SUMGGOL_FACTS.survey2019}곳</b>, 2023년 KBS 보도에서는 <b>{SUMGGOL_FACTS.reported2023}여 곳</b>으로 늘었습니다. 숨골은
          “용암동굴 천장에 구멍이 생겨 빗물이 지하로 흘러드는 입구”입니다.
        </p>
        <p className="flood-fact">
          KBS(2023)는 부지 안 <b>온평천 {SUMGGOL_FACTS.streamKm}km</b>와 <b>저류지 {SUMGGOL_FACTS.reservoirs}곳</b>이 사라질 수
          있다고 보도했고, 전문가 자문의견서는 빗물 흡수 면적이 줄어 침수 피해가 커질 것으로 진단했습니다. 수산리·난산리는
          자연재해위험지구입니다.
        </p>
        <button className="link-btn" onClick={onOpenMethod}>
          숨골·침수 모델 가정과 출처 보기 →
        </button>
          </div>
        </details>
      </section>
    </aside>
  );
}
