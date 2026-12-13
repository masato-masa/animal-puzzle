import {
  conditionCheckers,
  conditionsFor,
  type GameState,
  type PlacedAnimal,
  type Species,
  type SpeciesCondition,
  unsatisfiedStageRules,
} from '@/engine';

/**
 * 条件の見え方（遊ぶ人に向けた 3 つの状態）。勝ち判定には使わない — 勝ち判定は
 * engine の isStageCleared だけが持つ。
 *
 * - met:    もう決まりで守れている（関係する駒が全部盤にはまっていて、守れている）
 * - broken: 破れている。このあと駒を足しても直らない
 * - open:   まだ決まらない（関係する駒がまだ盤にない、または相手を置けば直る）
 *
 * 以前は「〜のとなりが必要」が相手を置く前から ✗ と赤で出て、
 * 「〜より上」は相手を置く前から ✓ に見えていた（design-review 2026-12-13 の 1 番）。
 */
export type ConditionStatus = 'met' | 'broken' | 'open';

/** 相手を置けば直るかもしれない条件。それ以外は、いま破れていれば駒を足しても直らない。 */
const FIXABLE_BY_PARTNER = new Set<SpeciesCondition['kind']>(['adjacentRequired', 'flockRequired']);

/** その条件の相手の種。地形が相手の条件は null。 */
const partnerOf = (species: Species, c: SpeciesCondition): Species | null => {
  if (c.kind === 'flockRequired') return species;
  if (c.kind === 'minDistance') return c.from;
  if ('with' in c) return c.with;
  return null;
};

/** まだ盤のマスにはまっていない駒の数（盤の上に浮かせた駒も含む）。 */
const unplacedCount = (state: GameState, species: Species): number =>
  state.tray.filter((a) => a.species === species).length;

/** 1 つの駒について、1 つの条件がいま破れていて、もう直らないか。 */
const brokenFor = (state: GameState, piece: PlacedAnimal, c: SpeciesCondition): boolean => {
  if (conditionCheckers[c.kind](state, piece, c)) return false;
  const partner = partnerOf(piece.species, c);
  if (FIXABLE_BY_PARTNER.has(c.kind) && partner && unplacedCount(state, partner) > 0) return false;
  return true;
};

/** 種のカードに出す、条件 1 つ分の状態。 */
export const conditionStatus = (state: GameState, species: Species, c: SpeciesCondition): ConditionStatus => {
  const pieces = state.placed.filter((p) => p.species === species);
  if (pieces.some((p) => brokenFor(state, p, c))) return 'broken';
  if (pieces.length === 0 || unplacedCount(state, species) > 0) return 'open';
  const partner = partnerOf(species, c);
  if (partner && unplacedCount(state, partner) > 0) return 'open';
  return pieces.every((p) => conditionCheckers[c.kind](state, p, c)) ? 'met' : 'open';
};

/** 盤上で赤く出す駒。相手を置けば直る「となりが必要」だけの違反は、まだ赤くしない。 */
export const brokenPieces = (state: GameState): Set<string> =>
  new Set(
    state.placed
      .filter((p) => conditionsFor(state.stage, p.species).some((c) => brokenFor(state, p, c)))
      .map((p) => p.instanceId)
  );

/** 全部置いたのにクリアにならないとき、守れていない条件の数（盤全体のルールも含む）。 */
export const unmetCount = (state: GameState): number => {
  const species = Array.from(new Set(state.stage.animals.map((a) => a.species)));
  const animals = species.reduce(
    (n, sp) =>
      n + conditionsFor(state.stage, sp).filter((c) => conditionStatus(state, sp, c) !== 'met').length,
    0
  );
  return animals + unsatisfiedStageRules(state).length;
};
