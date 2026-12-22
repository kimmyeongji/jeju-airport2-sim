/**
 * 시뮬레이션 엔진 초기화: 세계(합성 지형) 생성, 기준 시나리오 사전 계산, 위험 모델 보정.
 */
import { OREUMS, type PresetKey } from '../data/site';
import {
  analyzeRisk,
  computeCalibrationK,
  deterministicRate,
  getBirdFields,
  type BirdFields,
  type RiskResult,
} from './birds';
import { getScenario, type ScenarioResult } from './scenario';
import { buildWorld, type World } from './terrain';

export interface PresetData {
  cutIds: string[];
  scenario: ScenarioResult;
  fields: BirdFields;
}

export interface Engine {
  world: World;
  K: number;
  presets: Record<PresetKey, PresetData>;
}

export const ALL_OREUM_IDS = OREUMS.map((o) => o.id);
export const MONTHS = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];
export const MONTHS_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** 6~8월(하절기) 여부 — 일출·일몰 표시용 */
export function isSummerMonth(m: number): boolean {
  return m >= 4 && m <= 8;
}

export function createEngine(): Engine {
  const world = buildWorld();
  const all = getScenario(world, ALL_OREUM_IDS);
  const fieldsOls = getBirdFields(ALL_OREUM_IDS);
  const K = computeCalibrationK(world, fieldsOls, all.finalH);
  const none = getScenario(world, []);
  const fieldsNone = getBirdFields([]);
  return {
    world,
    K,
    presets: {
      ols: { cutIds: ALL_OREUM_IDS, scenario: all, fields: fieldsOls },
      none: { cutIds: [], scenario: none, fields: fieldsNone },
    },
  };
}

export function runRisk(
  engine: Engine,
  fields: BirdFields,
  scenario: ScenarioResult,
  monthIdx: number,
  hour: number,
): RiskResult {
  return analyzeRisk(engine.K, fields, scenario.finalH, monthIdx, hour);
}

export function rateFor(
  engine: Engine,
  fields: BirdFields,
  scenario: ScenarioResult,
  monthIdx: number,
  hour: number,
): number {
  return deterministicRate(engine.K, fields, scenario.finalH, monthIdx, hour);
}
