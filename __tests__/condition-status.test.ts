import { describe, expect, test } from 'vitest';

import { conditionsFor, createGameState, findSolution } from '@/engine';
import { brokenPieces, conditionStatus, unmetCount } from '@/lib/condition-status';
import { STAGES } from '@/levels/stages';

const speciesIn = (stageIndex: number) =>
  Array.from(new Set(STAGES[stageIndex].animals.map((a) => a.species)));

describe('conditionStatus', () => {
  test('何も置いていないうちは、どの条件も「まだ決まらない」で、赤い駒も無い', () => {
    for (const stage of STAGES.slice(0, 12)) {
      const state = createGameState(stage);
      for (const sp of new Set(stage.animals.map((a) => a.species))) {
        for (const c of conditionsFor(stage, sp)) {
          expect(conditionStatus(state, sp, c), `${stage.id} ${sp} ${c.kind}`).toBe('open');
        }
      }
      expect(brokenPieces(state).size).toBe(0);
    }
  });

  test('答えの盤では、すべての条件が守れていて、赤い駒も足りない条件も無い', () => {
    STAGES.slice(0, 12).forEach((stage, i) => {
      const solved = findSolution(stage);
      expect(solved, stage.id).toBeDefined();
      if (!solved) return;
      for (const sp of speciesIn(i)) {
        for (const c of conditionsFor(stage, sp)) {
          expect(conditionStatus(solved, sp, c), `${stage.id} ${sp} ${c.kind}`).toBe('met');
        }
      }
      expect(brokenPieces(solved).size).toBe(0);
      expect(unmetCount(solved)).toBe(0);
    });
  });
});
