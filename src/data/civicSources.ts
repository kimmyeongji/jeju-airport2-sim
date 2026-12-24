/**
 * 시민사회·정부·언론 공개 자료 목록 (2026-12-25 조사).
 *
 * - 앱의 시뮬레이션 수치 자체를 바꾸기 위한 데이터가 아니라, 앱의 문구·한계 설명에 붙이는
 *   출처와 사실 확인 근거를 한곳에 모은 목록이다.
 * - 수치는 「시민사회 주장」과 「정부·공공 공개」를 구분한다. 자세한 대조표와 해설은
 *   저장소 루트의 CIVIC_SOURCES.md 참고.
 * - 모든 URL은 2026-12-25(Asia/Seoul)에 접속해 확인했다.
 */

export type CivicTopic = '새 충돌' | '오름 절취' | '숨골·침수' | '현황·공통';
export type CivicSourceType = '정부·공공' | '시민사회' | '언론';

export interface CivicSource {
  id: string;
  topic: CivicTopic;
  type: CivicSourceType;
  title: string;
  publisher: string;
  /** YYYY-MM-DD (보도·발간일) */
  date: string;
  url: string;
  note: string;
}

export const CIVIC_RETRIEVED = '2026-12-25';

export const CIVIC_SOURCES: CivicSource[] = [
  // ── 현황·공통 ──
  {
    id: 'molit-basic-plan-2024',
    topic: '현황·공통',
    type: '정부·공공',
    title: '정부, 제주 제2공항 건설사업 기본계획 고시…‘친환경 공항’ 추진',
    publisher: '국토교통부(대한민국 정책브리핑)',
    date: '2024-09-05',
    url: 'https://www.korea.kr/news/policyNewsView.do?newsId=148933533',
    note: '2024-09-06 고시. 부지 551만㎡, 활주로 1본(3,200m×45m), 사업비 5조 4,500억 원. 표고 54m·활주로 01/19 표기는 이 보도자료 요약에는 없어 앱에서는 계획안(보도·기본계획 자료)으로 표시.',
  },
  {
    id: 'molit-preserve-27-2024',
    topic: '현황·공통',
    type: '정부·공공',
    title: '국토부 “제주 제2공항 예정지 주변 오름 모두 보존 예정” (KBS 보도 설명)',
    publisher: '국토교통부(대한민국 정책브리핑)',
    date: '2024-09-10',
    url: 'https://www.korea.kr/news/policyNewsView.do?newsId=148933750',
    note: '기본계획 고시를 통해 장애물 제한표면을 침투하는 27개 지형을 모두 존치하기로 밝혔다는 설명. 앱의 ‘KDI 방식(9곳 절취)’은 현재 계획이 아니라 예타 보고서의 장애물 검토를 단순화한 가정 시나리오임을 뜻함.',
  },
  {
    id: 'mcee-conditional-2023',
    topic: '현황·공통',
    type: '정부·공공',
    title: '제주 제2공항 건설, 전략환경영향평가 협의 완료',
    publisher: '환경부',
    date: '2023-03-06',
    url: 'https://mcee.go.kr/home/web/board/read.do?pagerOffset=2710&maxPageItems=10&maxIndexPages=10&searchKey=&searchValue=&menuId=&orgCd=&boardMasterId=1&boardCategoryId=39&boardId=1584800&decorator=',
    note: '조건부 협의. 2021-07-20 반려 사유 4가지(① 항공기-조류 충돌·서식지 보전, ② 소음 재평가, ③ 법정보호종, ④ 숨골)가 보완됐다고 판단. 숨골을 “물이 주변 지역보다 상대적으로 빠르게 지하로 유입되는 지질구조의 입구”로 정의(문화재청 동굴 정의는 제외). 이후 실시설계 전에 제주도와 환경영향평가 협의 필요.',
  },
  {
    id: 'mcee-reject-2021',
    topic: '현황·공통',
    type: '정부·공공',
    title: '환경부, 제주 제2공항 전략환경영향평가서 반려',
    publisher: '환경부',
    date: '2021-07-20',
    url: 'https://www.mcee.go.kr/home/web/board/read.do?boardMasterId=939&boardId=1467210&menuId=10598',
    note: '보완 내용 미흡으로 반려. 조류 충돌·서식지 보전, 소음, 법정보호종, 숨골 관련이 반려 사유로 제시됨(2023-03-06 환경부 보도자료 설명).',
  },
  {
    id: 'kbs-eia-delay-2026',
    topic: '현황·공통',
    type: '언론',
    title: '제2공항 환경영향평가 초안 ‘보완 요구’…내년으로 미뤄질 듯',
    publisher: 'KBS 뉴스(제주)',
    date: '2026-12-16',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=8740853',
    note: '국토교통부가 새만금공항 소송 결과를 바탕으로 조류충돌 위험 검토 보완을 지시해 환경영향평가서 초안 제출이 2027년으로 미뤄질 전망. 2026-12-25 조사 기준 본 환경영향평가 초안은 아직 공개되지 않음.',
  },
  {
    id: 'civic-newsletter-4',
    topic: '현황·공통',
    type: '시민사회',
    title: '제주 제2공항 소식 제4호 (환경영향평가 초안 연내 제출 무산 — 국토부 보완 지시 12.16)',
    publisher: '제주제2공항강행저지비상도민회의',
    date: '2026-12-19',
    url: 'https://www.nojeju2ndairport.com/newsletter/issue-4-2026-12-19',
    note: 'PDF 2쪽. 2026-12-16 국토부가 제주지방항공청에 초안 보완을 지시해 연내 제출과 12-18 성산 주민설명회가 무산됐다고 전함. 같은 호에 갈등조정협의회 5차 회의(12-15) 소식.',
  },
  {
    id: 'yna-kdi-2017',
    topic: '현황·공통',
    type: '언론',
    title: '제주도 “제2공항 건설 관련 오름 절취 계획 없다”',
    publisher: '연합뉴스',
    date: '2017-04-14',
    url: 'https://www.yna.co.kr/view/AKR20170414081000056',
    note: 'KDI ‘2016년도 제주공항 인프라 확충사업 예비 타당성 조사’ 요약보고서 공개(2017-04-12) 직후 보도. 국토부는 “도면상 단순 제한표면 장애물 여부만 검토했을 뿐”이라며 오름 절취 계획이 없다고 설명.',
  },

  // ── 새 충돌 ──
  {
    id: 'kbs-tpds-2023',
    topic: '새 충돌',
    type: '언론',
    title: '조류 충돌 위험 최대 8배…“해수부 의견은 무시?”',
    publisher: 'KBS 뉴스',
    date: '2023-03-09',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=7622387',
    note: '국토부 전략환경영향평가: 예정지 반경 13km 계획지구에서 관찰된 조류 140여 종·약 5만 6천 마리, 조류 충돌 수 최소 4.6~최대 14.3건으로 분석. 제주공항 대비 2.7~8.3배. 한국환경연구원은 김포·인천공항보다 최대 5배 많다고 지적.',
  },
  {
    id: 'nibr-winter-birds-2026',
    topic: '새 충돌',
    type: '정부·공공',
    title: '한국의 겨울철새 서식지역의 물새류 군집 특성 (보도자료: 전국 겨울철새 서식지 100곳, 27년간의 생태기록으로 과학적 관리체계 구축)',
    publisher: '국립생물자원관(기후에너지환경부)',
    date: '2026-11-11',
    url: 'https://korea.kr/briefing/pressReleaseView.do?newsId=156788657',
    note: '1999년부터 27년간 겨울철 조류 동시센서스 자료로 전국 100개 서식지 평가. ‘제주해안 동측’이 종합 0.798점으로 1위(한겨레 2026-11-11 보도 및 비상도민회의 2026-11-17 논평 인용). 발간자료 서지: https://ecolibrary.mcee.go.kr/nibr/#/search/detail/5935094',
  },
  {
    id: 'civic-bird-commentary-2026',
    topic: '새 충돌',
    type: '시민사회',
    title: '국가가 인정한 ‘전국 1위 겨울철새 서식지’, 그 한복판에 공항을 지을 순 없다',
    publisher: '제주제2공항강행저지비상도민회의 (논평)',
    date: '2026-11-17',
    url: 'https://www.nojeju2ndairport.com/press/top-winter-bird-habitat-commentary-2026-11-17',
    note: '국립생물자원관 평가(제주해안 동측 1위) 인용. 2023 전략환경영향평가 본안의 조류충돌 위험도(TPDS) 4.61~14.32, 제주공항의 2.7~8.3배, 무안공항의 74~229배라고 주장. 2021 재보완서는 제2공항 값을 16으로 나눠 ‘398~1,352년’으로 제시했지만 바로잡으면 25~85년이라고 주장. 2022년 13km 격자 조사가 4~6월에만 이뤄졌다는 지적도 시민단체 주장.',
  },
  {
    id: 'civic-bird-issues',
    topic: '새 충돌',
    type: '시민사회',
    title: '쟁점 5 — 조류충돌 문제 없다고?',
    publisher: '제주제2공항강행저지비상도민회의',
    date: '상시 게시(발행일 미표기, 2026-12-25 열람)',
    url: 'https://www.nojeju2ndairport.com/issues/bird-strikes',
    note: '전략환경영향평가에서 조류 172종 중 133종을 위험성 평가에서 제외했다는 주장, 국내 충돌 3,031건 중 종 확인 364건(12%)이라는 주장, 흑산공항 용역과 제2공항 용역의 종별 심각성 평가 비교표. 모두 시민단체가 평가서를 재분석한 주장이며 정부 원문과 별도 대조 필요.',
  },
  {
    id: 'civic-bird-survey-2025',
    topic: '새 충돌',
    type: '시민사회',
    title: '제1차 조류조사 결과발표 기자회견 — “부실 조류조사, 안전불감 제2공항, 전면 재검토하라”',
    publisher: '제주제2공항강행저지비상도민회의 환경조사위원회 (뉴스제주 보도)',
    date: '2025-04-29',
    url: 'https://www.newsjeju.net/news/articleView.html?idxno=410003',
    note: '2025년 2~3월 육상 양식장 25곳 배출수 주변 조사. 제주 387개 육상 양식장 중 공항 반경 13km 안에 149곳이 밀집했다는 주장. 조사·주장 모두 시민단체 측 결과.',
  },
  {
    id: 'khan-bird-stat-2024',
    topic: '새 충돌',
    type: '언론',
    title: '[단독]무안공항 ‘버드 스트라이크’ 발생률, 14개 지방공항 중 제일 높았다',
    publisher: '경향신문',
    date: '2024-12-29',
    url: 'https://www.khan.co.kr/article/202412291627001',
    note: '한국공항공사→이연희 의원실 자료(2019~2024.8). 제주국제공항 6년간 92만6,699편 중 119건 = 0.013%, 운항 1만 건당 1.3회. 무안 1만1,004편 중 10건 = 0.09%. 앱의 절대 규모 보정 기준(1만 회당 1.3건)과 일치.',
  },
  {
    id: 'sedaily-bird-stat-2024',
    topic: '새 충돌',
    type: '언론',
    title: '무안 ‘버드 스트라이크’ 발생률 가장 높아…6년간 10건',
    publisher: '서울경제',
    date: '2024-12-29',
    url: 'https://www.sedaily.com/article/14001166',
    note: '같은 한국공항공사 자료를 인용해 제주공항 0.013%, 김포 0.018%, 무안 0.09%로 보도. 앱 SOURCES에 이미 등재된 출처.',
  },
  {
    id: 'kbs-bird-count-2026',
    topic: '새 충돌',
    type: '언론',
    title: '제주공항 4년간 조류 충돌 180건…4번째 많아',
    publisher: 'KBS 뉴스(제주)',
    date: '2026-09-29',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=8674074',
    note: '국회 국토교통위원회 조인철 의원이 공개한 한국공항공사 자료. 2022년~2026년 6월 제주국제공항 조류 충돌 180건(전국 1,126건의 16%, 인천·김포·김해에 이어 4번째).',
  },

  // ── 오름 절취 ──
  {
    id: 'hani-oreum-2019',
    topic: '오름 절취',
    type: '언론',
    title: '[심층르포] 제주 역사상 최대 토목공사가 오고 있다',
    publisher: '한겨레',
    date: '2019-03-02',
    url: 'https://www.hani.co.kr/arti/society/society_general/884226.html',
    note: '2016년 12월 예비타당성조사가 끝난 뒤 공개된 보고서에서 오름 10곳 절취 필요가 거명됐다고 보도(연합뉴스 2017-04-14: 요약보고서 2017-04-12 KDI 홈페이지 공개). 은월봉 40m, 대왕산 55m, 낭끼오름 90m, 후곡악 50m, 유건에오름 95m, 나시리오름 45m, 모구리오름 100m, 통오름 45m, 대수산봉 40m, 독자봉 60m. 대수산봉 해발 137m, 낭끼오름 185m.',
  },
  {
    id: 'kbs-basic-plan-2024',
    topic: '오름 절취',
    type: '언론',
    title: '2공항 기본계획안 보니…“사유지 76%·오름 등 27곳 저촉”',
    publisher: 'KBS 뉴스(제주)',
    date: '2024-09-09',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=8055187',
    note: '기본계획 고시문 기준 수평 저촉 오름 13곳, 활주로 중심 반경 4km 내 저촉 14곳. 2023년 타당성 평가·기본계획 연구용역에서는 오름 10곳, 최소 40m~최대 100m 절취가 제시됨. 국토부는 “비행경로를 지정하지 않으면 절취하지 않아도 된다”고 설명.',
  },
  {
    id: 'kbs-eia-council-2025',
    topic: '오름 절취',
    type: '언론',
    title: '제2공항 환경영향평가협의회 재개…“철새 도래지 등 현장 확인”',
    publisher: 'KBS 뉴스(제주)',
    date: '2025-06-19',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=8282899',
    note: '대수산봉 절취 여부를 묻는 질문에 용역진이 절취하지 않겠다고 답했다고 보도. 같은 협의회에서 철새 도래지·숨골·동굴·맹꽁이 서식지도 현장 확인.',
  },
  {
    id: 'h21-farmland-2023',
    topic: '오름 절취',
    type: '언론',
    title: '“공항에 터전 뺏기면 농민은 못산다”…경제논리에 지워진 외침',
    publisher: '한겨레21',
    date: '2023-07-04',
    url: 'https://h21.hani.co.kr/arti/society/environment/54054.html',
    note: '제2공항 예정 부지(165만 평) 가운데 31.5%인 52만 평이 농토라고 보도(약 1.72㎢). 앱의 사라질 농지 1.35㎢는 ESA WorldCover 2021 위성 분류를 단순화한 모델 부지(5.68㎢)에 적용한 값으로, 정의·경계가 달라 수치가 다름.',
  },

  // ── 숨골·침수 ──
  {
    id: 'kbs-sumgol-2019',
    topic: '숨골·침수',
    type: '언론',
    title: '<2공항 속보> 예정지에서 숨골 69곳 발견…전략환경영향평가 부실 입증',
    publisher: 'KBS 뉴스(제주)',
    date: '2019-08-20',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=4266219',
    note: '주민·환경단체가 약 한 달간 조사해 숨골 69곳과 동굴 입구 추정지 5곳을 확인했다고 보도. 전략환경영향평가 초안은 8곳. 시추조사 43곳(활주로 부지 3곳)이라는 비판도 전함.',
  },
  {
    id: 'khan-sumgol-2019',
    topic: '숨골·침수',
    type: '언론',
    title: '비상도민회의 “제주2공항 예정지서 숨골 61곳 발견…전략환경영향평가 부실”',
    publisher: '경향신문',
    date: '2019-08-20',
    url: 'https://www.khan.co.kr/article/201908201606011',
    note: '비상도민회의 기자회견(2019-08-20)을 인용해 “국토부가 제시한 8곳 이외에 61곳을 추가로 찾았다”고 보도. KBS의 ‘69곳’은 기존 8곳과 추가 61곳을 합친 수로 읽힘.',
  },
  {
    id: 'kbs-sumgol-153-2023',
    topic: '숨골·침수',
    type: '언론',
    title: '숨골 153개 발견…21개만 보존 가치?',
    publisher: 'KBS 뉴스(제주)',
    date: '2023-03-31',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=7639903',
    note: '2023년 3월 초 공개된 국토교통부 전략환경영향평가서에 숨골 153개가 발견됐다고 기술. 국토부 분류는 인공숨골 114곳·자연숨골 39곳이며 보존가치가 높다고 본 곳은 21개. 인공숨골도 자연숨골 기반으로 빗물 통로 역할을 한다는 전문가 지적.',
  },
  {
    id: 'headline-sumgol-185-2023',
    topic: '숨골·침수',
    type: '언론',
    title: '“제2공항 계획, ‘숨골’ 대책도 엉터리...8개뿐이라더니, 153개로 슬쩍”',
    publisher: '헤드라인제주',
    date: '2023-04-13',
    url: 'https://www.headlinejeju.co.kr/news/articleView.html?idxno=512220',
    note: '비상도민회의 4차 검증 브리핑(2023-04-13). 초안 8곳→본안 153곳(국토부 드론·라이다 조사), 비상도민회의·주민 2년 3차 현장조사에서 185개 발견(시민사회 주장), 구멍 크기 20cm 기준·인공/자연숨골 구분 비판, 동서 고도차 최대 40m·서쪽 최대 20m 절토면·동쪽 최대 20m 성토면 주장.',
  },
  {
    id: 'kbs-runoff-2023',
    topic: '숨골·침수',
    type: '언론',
    title: '“빗물 난산리로 집중”…조사 유역 축소 의혹',
    publisher: 'KBS 뉴스(제주)',
    date: '2023-04-11',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=7648829',
    note: '성산읍 연평균 강수량 2,030mm. 국토부 전략환경영향평가에서 빗물이 공항을 따라 난산리로 집중된다고 분석했으나 수산리 등 성산읍 북쪽은 유역에서 제외돼 유역 축소 의혹이 제기됨. 숨골 150여 개·저류지 5곳 소실 언급.',
  },
  {
    id: 'kbs-flood-2023',
    topic: '숨골·침수',
    type: '언론',
    title: '“침수피해 가중…저감대책 철저히”',
    publisher: 'KBS 뉴스(제주)',
    date: '2023-04-12',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=7649784',
    note: '전략환경영향평가 전문가 자문의견서: 성산읍은 제주에서 강우량이 가장 많고 개발로 빗물 흡수 면적이 사라져 침수 피해가 커질 것으로 진단. 2020년 행안부 재해영향성검토 협의도 하류 물 양 증가 위험을 지적. 2017년 7월 시간당 50mm 폭우 침수, 수산리·난산리 자연재해위험지구, 부지 안 온평천 2km, 숨골 150여 개·저류지 5곳 소실 우려.',
  },
  {
    id: 'civic-susan-cave-2026',
    topic: '숨골·침수',
    type: '시민사회',
    title: '제주도는 수산동굴 및 제2공항 예정지와의 연계 가능성을 철저히 조사하라!',
    publisher: '제주제2공항강행저지비상도민회의 (성명)',
    date: '2026-11-02',
    url: 'https://www.nojeju2ndairport.com/press/susan-cave-new-cave-statement-2026-11-02',
    note: '서성일로 625 도로공사 현장에서 천연기념물 제467호 수산동굴 인근의 새 동굴 입구가 발견됐다며, 수산동굴·제2공항 예정지 동굴망과의 연계 가능성을 조사하라고 촉구. 연계 여부는 아직 확인되지 않은 시민단체 주장·제안.',
  },
  {
    id: 'civic-sinkhole-issues',
    topic: '숨골·침수',
    type: '시민사회',
    title: '쟁점 6 — 165만평 부지의 숨골과 동굴을 메우면 어떻게 될까?',
    publisher: '제주제2공항강행저지비상도민회의',
    date: '상시 게시(발행일 미표기, 2026-12-25 열람)',
    url: 'https://www.nojeju2ndairport.com/issues/sinkholes-caves',
    note: '“초안 8개→후에 153개로 정정”, “성산읍 연평균 강수량 약 2,000mm, 1시간에 100mm 비”, “인공숨골 구분으로 가치를 떨어뜨린다”는 주장. 시민단체 주장이며 정부 통계·평가서 원문과 구분 필요.',
  },
];

/** 자료 유형별 개수 요약 (화면 표시용) */
export function civicSourceCounts(): Record<CivicSourceType, number> {
  const out: Record<CivicSourceType, number> = { '정부·공공': 0, 시민사회: 0, 언론: 0 };
  for (const s of CIVIC_SOURCES) out[s.type]++;
  return out;
}
