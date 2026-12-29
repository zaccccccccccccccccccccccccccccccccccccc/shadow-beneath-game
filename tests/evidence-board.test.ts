import { describe, expect, it } from 'vitest';
import {
  EVIDENCE_BOARD_SAVE_KEY,
  attemptEvidenceLink,
  evidenceBoards,
  restoreEvidenceBoardProgress,
  type EvidenceBoardDefinition,
} from '../src/game/evidence-board';
import type { ActTwoStep } from '../src/game/act-two';
import { thirdActSteps } from '../src/game/act-three';
import { lateActs } from '../src/game/late-acts';
import { worldInteractions } from '../src/game/world-data';

const firstActGates = ['clueBudget', 'clueMeeting', 'clueRegister', 'clueAccounts', 'clueMissingPage'];
const secondActGates = ['ledger', 'yongqi', 'tea-house', 'register'] satisfies ActTwoStep[];
const gatesByChapter: Record<number, readonly string[]> = {
  1: firstActGates,
  2: secondActGates,
  3: thirdActSteps.map(step => step.id),
  4: lateActs[4].steps.map(step => step.id),
  5: lateActs[5].steps.map(step => step.id),
  6: lateActs[6].steps.map(step => step.id),
};

function pairKey(from: string, to: string): string {
  return JSON.stringify([from, to].sort());
}

it('provides six optional boards under a stable save key', () => {
  expect(EVIDENCE_BOARD_SAVE_KEY).toBe('under-shadow-evidence-board-v1');
  expect(evidenceBoards.map(board => board.chapter)).toEqual([1, 2, 3, 4, 5, 6]);
  const obtainableClues = worldInteractions.flatMap(npc => npc.choices.flatMap(choice => choice.clue ? [choice.clue] : []));
  for (const id of firstActGates) expect(obtainableClues).toContain(id);
  const linkIds = evidenceBoards.flatMap(board => board.links.map(link => link.id));
  expect(new Set(linkIds).size).toBe(18);
});

describe.each(evidenceBoards)('chapter $chapter evidence board', board => {
  const acquired = Object.freeze([...gatesByChapter[board.chapter]]);

  it('uses six cards, three distinct pairs and the exact existing chapter gates', () => {
    expect(board.title.trim()).not.toBe('');
    expect(board.cards).toHaveLength(6);
    expect(board.links).toHaveLength(3);
    const cardIds = board.cards.map(card => card.id);
    expect(new Set(cardIds).size).toBe(6);
    expect(new Set(board.links.map(link => link.id)).size).toBe(3);
    expect(new Set(board.links.map(link => pairKey(link.from, link.to))).size).toBe(3);
    expect(new Set(board.links.flatMap(link => [link.from, link.to])).size).toBe(6);
    const required = new Set(board.cards.flatMap(card => [...card.requires]));
    expect([...required].sort()).toEqual([...acquired].sort());
    for (const card of board.cards) {
      expect(card.id.trim()).not.toBe('');
      expect(card.title.trim()).not.toBe('');
      expect(card.detail.trim()).not.toBe('');
      expect(card.requires.length).toBeGreaterThan(0);
      expect(new Set(card.requires).size).toBe(card.requires.length);
    }
    for (const link of board.links) {
      expect(link.id.trim()).not.toBe('');
      expect(cardIds).toContain(link.from);
      expect(cardIds).toContain(link.to);
      expect(link.from).not.toBe(link.to);
      expect(link.title.trim()).not.toBe('');
      // Every success names its limited investigative use and a conclusion it cannot support.
      expect(link.explanation).toContain('線索');
      expect(link.explanation).toMatch(/不能|仍須/);
    }
  });

  it('locks either endpoint if any one of its required criteria is missing', () => {
    const solved = Object.freeze([board.links[2].id]);
    const lockedMessage = attemptEvidenceLink(board, board.links[0].from, board.links[0].to, [], solved).message;
    for (const link of board.links) {
      for (const cardId of [link.from, link.to]) {
        const card = board.cards.find(candidate => candidate.id === cardId)!;
        for (const missing of card.requires) {
          const partial = Object.freeze(acquired.filter(id => id !== missing));
          for (const [from, to] of [[link.from, link.to], [link.to, link.from]]) {
            const result = attemptEvidenceLink(board, from, to, partial, solved);
            expect(result).toEqual({ status: 'locked', message: lockedMessage, solved: [...solved] });
            expect(result.message).not.toContain(card.title);
            expect(result.message).not.toContain(card.detail);
            expect(result.message).not.toContain(link.title);
            expect(result.message).not.toContain(link.explanation);
          }
        }
      }
    }
    expect(solved).toEqual([board.links[2].id]);
  });

  it('keeps locked feedback opaque for correct, wrong, self and previously solved pairs', () => {
    const first = board.links[0];
    const other = board.cards.find(card => card.id !== first.from && card.id !== first.to)!;
    const solved = Object.freeze(board.links.map(link => link.id));
    const baseline = attemptEvidenceLink(board, first.from, first.to, [], solved);
    expect(baseline.status).toBe('locked');
    for (const to of [first.to, other.id, first.from]) {
      expect(attemptEvidenceLink(board, first.from, to, [], solved)).toEqual(baseline);
    }
  });

  it('matches all three pairs in either direction and records each relationship once', () => {
    for (const reverse of [false, true]) {
      let solved: readonly string[] = Object.freeze([]);
      // Relationships are optional and may be solved in any order.
      for (const link of [...board.links].reverse()) {
        const before = [...solved];
        const from = reverse ? link.to : link.from;
        const to = reverse ? link.from : link.to;
        const result = attemptEvidenceLink(board, from, to, acquired, solved);
        expect(result).toEqual({ status: 'correct', message: link.explanation, solved: [...before, link.id] });
        expect(solved).toEqual(before);
        solved = Object.freeze(result.solved);
        for (const [repeatFrom, repeatTo] of [[from, to], [to, from]]) {
          expect(attemptEvidenceLink(board, repeatFrom, repeatTo, acquired, solved)).toEqual({
            status: 'duplicate', message: '這條關聯已記錄。', solved: [...solved],
          });
        }
      }
      expect(new Set(solved).size).toBe(3);
      expect(solved).toHaveLength(3);
    }
  });

  it('rejects every unsupported pair, self-link and unknown or foreign endpoint', () => {
    const correctPairs = new Set(board.links.map(link => pairKey(link.from, link.to)));
    const solved = Object.freeze([board.links[0].id]);
    const foreign = evidenceBoards.find(candidate => candidate.chapter !== board.chapter)!.cards[0].id;
    for (const from of board.cards.map(card => card.id)) {
      for (const to of [...board.cards.map(card => card.id), 'unknown', '', foreign]) {
        if (correctPairs.has(pairKey(from, to))) continue;
        for (const [left, right] of [[from, to], [to, from]]) {
          const result = attemptEvidenceLink(board, left, right, acquired, solved);
          expect(result.status).toBe('incorrect');
          expect(result.message.trim()).not.toBe('');
          expect(result.solved).toEqual(solved);
        }
      }
    }
    expect(solved).toEqual([board.links[0].id]);
  });

  it('restores only this chapter, filters invalid IDs and deduplicates without reordering', () => {
    const [first, second, third] = board.links.map(link => link.id);
    const other = evidenceBoards.find(candidate => candidate.chapter !== board.chapter)!;
    const entries = Object.freeze([third, 'unknown', other.links[0].id, 7, null, { id: first }, [second], first, third, second, first]);
    const raw = Object.freeze({ [board.chapter]: entries, [other.chapter]: [other.links[0].id, first] });
    const result = restoreEvidenceBoardProgress(raw, board);
    expect(result).toEqual([third, first, second]);
    expect(raw[board.chapter]).toBe(entries);
    result.push('local-change');
    expect(restoreEvidenceBoardProgress(raw, board)).toEqual([third, first, second]);
    expect(restoreEvidenceBoardProgress({ [other.chapter]: [first] }, board)).toEqual([]);
  });

  it('rejects malformed root maps, chapter payloads and inherited progress', () => {
    const ids = board.links.map(link => link.id);
    const invalidRoots: unknown[] = [
      undefined, null, false, true, 0, 1, NaN, '', JSON.stringify({ [board.chapter]: ids }),
      [], ids, { completed: ids }, { solved: ids }, new Map([[board.chapter, ids]]),
      Object.create({ [board.chapter]: ids }), Object.assign([], { [board.chapter]: ids }),
    ];
    for (const raw of invalidRoots) expect(restoreEvidenceBoardProgress(raw, board)).toEqual([]);
    const invalidChapters: unknown[] = [undefined, null, false, 1, ids[0], { solved: ids }, { 0: ids[0], length: 1 }];
    for (const value of invalidChapters) {
      expect(restoreEvidenceBoardProgress({ [board.chapter]: value }, board)).toEqual([]);
    }
    expect(restoreEvidenceBoardProgress({ [board.chapter]: [null, false, 1, {}, [], 'unknown'] }, board)).toEqual([]);
  });
});

it('round-trips independent progress for all six chapters in one saved map', () => {
  const raw = JSON.parse(JSON.stringify(Object.fromEntries(evidenceBoards.map(board => [board.chapter, board.links.map(link => link.id)]))));
  for (const board of evidenceBoards) {
    expect(restoreEvidenceBoardProgress(raw, board)).toEqual(board.links.map(link => link.id));
  }
});

it('requires every criterion even when a card uses several investigation records', () => {
  const board: EvidenceBoardDefinition = {
    chapter: 1,
    title: '查核條件測試',
    cards: [
      { id: 'a', title: '未公開標題甲', detail: '未公開內容甲', requires: ['source', 'context'] },
      { id: 'b', title: '未公開標題乙', detail: '未公開內容乙', requires: ['receipt', 'identity'] },
    ],
    links: [{ id: 'ab', from: 'a', to: 'b', title: '未公開關聯', explanation: '未公開解說' }],
  };
  const all = ['source', 'context', 'receipt', 'identity'];
  for (const missing of all) {
    const result = attemptEvidenceLink(board, 'a', 'b', all.filter(id => id !== missing), ['ab']);
    expect(result).toEqual({ status: 'locked', message: '所選卡片尚未全部解鎖，請先完成相關調查。', solved: ['ab'] });
    expect(result.message).not.toContain('未公開');
  }
  expect(attemptEvidenceLink(board, 'a', 'b', ['a', 'b'], []).status).toBe('locked');
  expect(attemptEvidenceLink(board, 'b', 'a', all, [])).toEqual({ status: 'correct', message: '未公開解說', solved: ['ab'] });
});
