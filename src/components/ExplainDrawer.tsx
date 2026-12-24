import { useState } from 'react';
import { DATA_LIMITS, GLOSSARY, PRINCIPLES, READ_GUIDE } from '../content/explain';
import type { Topic } from './TopBar';

export interface ScenarioCompareColumn {
  key: string;
  name: string;
  tag: string;
  current: boolean;
  rows: { label: string; value: string }[];
}

export interface StakesSnapshot {
  cutOreums: number;
  totalCut: string;
  oreumCut: string;
  farmlandKm2: string;
  birdRate: string;
  birdPeak: string;
  birdPeakMonth: string;
  birdLow: string;
  birdLowMonth: string;
  monthLabel: string;
  timeLabel: string;
  floodArea: string;
  floodDepth: string;
  rainfallMm: number;
  hiddenBuried: boolean;
}

interface Props {
  open: boolean;
  topic: Topic;
  columns: ScenarioCompareColumn[];
  snapshot: StakesSnapshot;
  onClose: () => void;
  onStartTour: () => void;
  onOpenMethod: () => void;
}

type TabId = 'guide' | 'compare' | 'principle' | 'data' | 'glossary';

const TABS: { id: TabId; label: string }[] = [
  { id: 'guide', label: '읽기 가이드' },
  { id: 'compare', label: '시나리오 비교' },
  { id: 'principle', label: '원리 해설' },
  { id: 'data', label: '데이터 · 한계' },
  { id: 'glossary', label: '용어집' },
];

/**
 * 3단계 — 심층 해설 드로어. 읽기 가이드 / 시나리오 비교 / 원리 해설(활성 탭 연동) / 데이터·한계 / 용어집.
 */
export function ExplainDrawer({ open, topic, columns, snapshot, onClose, onStartTour, onOpenMethod }: Props) {
  const [tab, setTab] = useState<TabId>('guide');
  if (!open) return null;
  const pr = PRINCIPLES[topic];
  const topicName = topic === 'birds' ? '버드스트라이크' : topic === 'oreum' ? '오름 절취' : '숨골 · 침수';
  return (
    <>
      <div className="explain-scrim" onClick={onClose} />
      <aside className="explain-drawer" role="dialog" aria-modal="true" aria-label="해설 · 근거">
        <div className="explain-head">
          <div>
            <b>해설 · 근거</b>
            <span className="explain-topic">현재 분석 주제 · {topicName}</span>
          </div>
          <button className="sheet-close" onClick={onClose} aria-label="해설 닫기">
            ✕ 닫기
          </button>
        </div>
        <div className="explain-tabs" role="tablist" aria-label="해설 주제">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`explain-tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="explain-body">
          {tab === 'guide' && (
            <section>
              <div className="stakes-box">
                <b>이 페이지가 보여 주는 변화와 위험</b>
                <ul>
                  <li>
                    <b>지형·농지</b> — 지금 시나리오에서 오름 {snapshot.cutOreums}곳을 깎아 총 {snapshot.totalCut}(오름 {snapshot.oreumCut})의 흙이 움직이고, 계획
                    부지 안 농지 {snapshot.farmlandKm2}㎢가 사라진다고 가정합니다(모델 계산).
                  </li>
                  <li>
                    <b>새 충돌</b> — {snapshot.monthLabel} {snapshot.timeLabel} 기준 이착륙 1만 회당 <b>약 {snapshot.birdRate}건(추정)</b>, 가장 높은{' '}
                    {snapshot.birdPeakMonth}은 약 {snapshot.birdPeak}건, 가장 낮은 {snapshot.birdLowMonth}은 약 {snapshot.birdLow}건입니다. 제주공항에 보고된
                    비율(1만 회당 약 1.3건)보다 높은 시기가 있으며, 보고되지 않은 충돌은 빠져 있어 실제 위험이 더 클 수 있습니다.
                  </li>
                  <li>
                    <b>숨골·침수</b> —{' '}
                    {snapshot.hiddenBuried
                      ? `공항 건설로 숨골이 막힌다고 가정하면 강우 ${snapshot.rainfallMm}mm에 ${snapshot.floodArea}㎢가 잠기고 최대 ${snapshot.floodDepth}m까지 고입니다(단순 계산).`
                      : '숨골·온평천을 유지한다고 가정하면 지표 침수가 없다고 계산됩니다. 공항 건설(매몰)로 바꾸면 물이 고이는 정도를 비교할 수 있습니다.'}{' '}
                    실제 물 흐름·지하수·배수시설 자료로 확인이 필요합니다.
                  </li>
                </ul>
                <p>
                  모든 숫자는 현재 선택한 조건에서 계산한 <b>추정</b>이며 관측 기록 편향·가정에 따라 달라질 수 있습니다. 그래도 무엇이 얼마나 달라지고, 어느
                  계절·구간에서 위험이 커지는지는 보여 줍니다. 자세한 가정과 한계는 ‘데이터 · 한계’ 탭과 방법론 문서에 있습니다.
                </p>
              </div>
              <h3>이 시뮬레이션이 답하려는 질문</h3>
              {READ_GUIDE.questions.map((q) => (
                <div key={q.q} className="guide-q">
                  <b>{q.q}</b>
                  <p>{q.a}</p>
                </div>
              ))}
              <button className="btn btn-sm btn-primary btn-block" onClick={onStartTour}>
                ▶ 4단계 투어로 둘러보기
              </button>
              <h3>조작 방법</h3>
              <ul className="explain-list">
                {READ_GUIDE.howto.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </section>
          )}

          {tab === 'compare' && (
            <section>
              <h3>시나리오별 조건과 차이</h3>
              <p className="explain-lead">
                모든 시나리오는 같은 지형·새 모델 위에서 계산됩니다. 차이는 <b>어느 오름을 얼마나 깎는가</b>이며, 숨골·침수는 매몰 가정과 강우량에 따라 달라집니다.
              </p>
              <div className="compare-wrap">
                <table className="compare-table">
                  <thead>
                    <tr>
                      <th>항목</th>
                      {columns.map((c) => (
                        <th key={c.key} className={c.current ? 'is-current' : ''}>
                          {c.name}
                          {c.current && <span className="cur-pill">현재</span>}
                          <small>{c.tag}</small>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {columns[0].rows.map((row, ri) => (
                      <tr key={row.label}>
                        <th scope="row">{row.label}</th>
                        {columns.map((c) => (
                          <td key={c.key} className={c.current ? 'is-current' : ''}>
                            {c.rows[ri].value}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="explain-note">
                ※ ‘검토 대상 10곳’은 KDI 용역에서 거론된 오름 목록이며, 단순화한 높이 제한(OLS)을 넘어 실제로 깎아야 하는 곳은 9곳(은월봉 제외)입니다. 현재 시각·강우량 기준 값은 하단 타임라인과 왼쪽 설정을 바꾸면 함께 달라집니다.
              </p>
            </section>
          )}

          {tab === 'principle' && (
            <section>
              <h3>{pr.title}</h3>
              <p className="explain-lead">{pr.lead}</p>
              {pr.blocks.map((b) => (
                <div key={b.heading} className="explain-block">
                  <b>{b.heading}</b>
                  <p>{b.body}</p>
                </div>
              ))}
              <p className="explain-note">
                현재 탭: <b>{topicName}</b>. 다른 주제의 배경 설명은 상단 “분석 주제”에서 그 주제를 켜고(또는 분석 패널 탭에서 선택하고) 이 드로어를 다시 열면 바뀝니다.
              </p>
            </section>
          )}

          {tab === 'data' && (
            <section>
              <h3>데이터 출처 · 산정 가정 · 한계</h3>
              <p className="explain-lead">
                이 도구는 <b>실측·공개자료</b>와 <b>계획안</b>, <b>모식도·개념 위치</b>, <b>시뮬레이션 추정</b>을 섞어 씁니다. 지도 라벨의 점선 배지(모식·관측)와 상세 카드의 배지로 구분할 수 있습니다.
              </p>
              {DATA_LIMITS.map((sec) => (
                <div key={sec.heading} className="explain-block">
                  <b>{sec.heading}</b>
                  <ul className="explain-list">
                    {sec.items.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              ))}
              <button className="btn btn-sm btn-block" onClick={onOpenMethod}>
                전체 방법론 · 출처 · 계산식 문서 열기
              </button>
            </section>
          )}

          {tab === 'glossary' && (
            <section>
              <h3>용어집</h3>
              <dl className="glossary">
                {GLOSSARY.map((g) => (
                  <div key={g.term}>
                    <dt>{g.term}</dt>
                    <dd>{g.desc}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </aside>
    </>
  );
}
