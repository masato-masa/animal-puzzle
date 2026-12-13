import type { CSSProperties } from 'react';

import {
  boundingBox,
  conditionsFor,
  isStageRuleSatisfied,
  type GameState,
  type Species,
} from '@/engine';
import { speciesLabel } from '@/art/palette';
import { conditionStatus } from '@/lib/condition-status';
import { conditionText, stageRuleText } from '@/lib/condition-text';

import type { FreePositions } from './Board';
import { StatusMark } from './icons';
import { Piece } from './Piece';
import { usePieceDrag } from './use-piece-drag';

/** カードの中の1マスの辺長(px)。**全カードで共通にすることが大事。**
 *  種ごとに正規化すると、2x2 のゾウと 1x1 のリスが同じ大きさに見えてしまい、
 *  何マス使う駒なのかが一覧から読み取れない。 */
const CARD_CELL = 24;
const CARD_GAP = 2;
/** 一番大きい駒（2x2）が収まる枠。全カードでこの幅を確保して左端を揃える。 */
const CARD_SLOT = CARD_CELL * 2 + CARD_GAP;

type Props = {
  state: GameState;
  /** 盤の上に自由に置かれている駒。リストの残数からは除く
   *  （すでに盤に出ているのに「のこり」に数えると数が合わなく見える）。 */
  free: FreePositions;
  draggingId: string | null;
  /** ドラッグ開始。追従表示の左上（画面座標）を渡す。 */
  onDragStart: (instanceId: string, left: number, top: number) => void;
  onDragMove: (dx: number, dy: number) => void;
  onDragEnd: (dx?: number, dy?: number) => void;
  /** 盤面の 1 マスの辺長。つかんだ瞬間に盤面と同じ大きさへ変えるために要る。 */
  boardCell: number;
  /** 縦が足りない画面でページに分けたとき、いまのページに無いカード（種の名前か 'rules'）。 */
  hiddenKeys?: Set<string>;
};

/** ステージ限定のやくそくカードの識別子。種の名前とかぶらない。 */
export const RULES_KEY = 'rules';

/** 盤面に出てくる順ではなく、ステージ定義の順に並べる（毎回同じ並びにする）。 */
const speciesOrder = (state: GameState): Species[] =>
  Array.from(new Set(state.stage.animals.map((a) => a.species)));

/**
 * トレイと条件パネルを1枚にまとめたカード列。ここから駒を**スワイプで引き出す**。
 *
 * 残数が 0 になってもカードは消さない。条件は最後まで見え続ける必要があるので、
 * 薄くするだけにとどめる。違反中は赤くし、盤上の赤い駒と対応させる。
 */
export function AnimalCards({
  state,
  free,
  draggingId,
  onDragStart,
  onDragMove,
  onDragEnd,
  boardCell,
  hiddenKeys,
}: Props) {
  const rules = state.stage.rules ?? [];

  const order = speciesOrder(state);

  return (
    // 種類が多いステージは2列にする。1列のままだと縦に収まらず、カード列が
    // スクロールしてしまい、「上へスワイプして駒を引き出す」操作とぶつかる。
    <div className="cards" data-dense={order.length >= 5 ? 'true' : undefined}>
      {order.map((sp) => (
        <AnimalCard
          key={sp}
          species={sp}
          state={state}
          free={free}
          draggingId={draggingId}
          onDragStart={onDragStart}
          onDragMove={onDragMove}
          onDragEnd={onDragEnd}
          boardCell={boardCell}
          hidden={hiddenKeys?.has(sp)}
        />
      ))}

      {rules.length > 0 && (
        <div className="card card-static" data-key={RULES_KEY} hidden={hiddenKeys?.has(RULES_KEY)}>
          <span className="card-body">
            <span className="card-name">このステージのやくそく</span>
            {rules.map((r, i) => {
              const ok = isStageRuleSatisfied(state, r);
              return (
                <span key={i} className="card-cond">
                  <StatusMark ok={ok} pending={ok && state.tray.length > 0} />
                  {stageRuleText(r)}
                </span>
              );
            })}
          </span>
        </div>
      )}
    </div>
  );
}

function AnimalCard({
  species,
  state,
  free,
  draggingId,
  onDragStart,
  onDragMove,
  onDragEnd,
  boardCell,
  hidden,
}: { species: Species; state: GameState; hidden?: boolean } & Omit<Props, 'state' | 'hiddenKeys'>) {
  // 盤の上に自由に置かれている駒は、もうリストには居ない扱いにする。
  const remaining = state.tray.filter((a) => a.species === species && !(a.instanceId in free));
  const conditions = conditionsFor(state.stage, species);
  const statuses = conditions.map((c) => conditionStatus(state, species, c));
  const violating = statuses.includes('broken');
  const allMet = statuses.length > 0 && statuses.every((s) => s === 'met');
  const total = state.stage.animals.filter((a) => a.species === species).length;
  const { w, h } = boundingBox(species);
  const next = remaining[0];

  const handlers = usePieceDrag({
    enabled: !!next,
    // つかんだ瞬間に盤面と同じ大きさへ変え、指の位置を駒の中心に合わせる。
    // カードの中の駒は小さいので、そのままの大きさで引き出すと狙いが付けにくい。
    onGrab: (x, y) =>
      next
        ? { instanceId: next.instanceId, left: x - (w * boardCell) / 2, top: y - (h * boardCell) / 2 }
        : null,
    onDragStart,
    onDragMove,
    onDragEnd,
  });

  return (
    <div
      {...handlers}
      className="card"
      data-key={species}
      hidden={hidden}
      data-violating={violating ? 'true' : undefined}
      data-dimmed={remaining.length === 0 ? 'true' : undefined}
      data-met={allMet ? 'true' : undefined}>
      {/* 1マスの大きさを全カードで共通にしているので、ここを見れば
          「何マス分の、どんな形の駒か」が分かる。 */}
      <span
        className="card-slot"
        style={{ '--cell': `${CARD_CELL}px`, '--gap': `${CARD_GAP}px`, width: CARD_SLOT } as CSSProperties}>
        <Piece
          species={species}
          w={w}
          h={h}
          dimmed={remaining.length === 0}
          hidden={!!next && next.instanceId === draggingId}
        />
        {/* 何匹残っているか。1匹しかいない種では出さない（常に「1」で情報が無い）。
            0 匹になったことはカード全体を薄くすることで伝える。 */}
        {total > 1 && <span className="card-count">{remaining.length}</span>}
      </span>

      <span className="card-body">
        <span className="card-name">{speciesLabel[species]}</span>

        {/* 条件が無い種は何も書かない（「とくに条件なし」は無い情報の説明で、画面のノイズ） */}
        {conditions.length === 0 ? null : (
          conditions.map((c, i) => {
            // 3 つの状態: 守れた ✓ / 破れた ✗ / まだ決まらない（点）。
            // 関係する駒が全部はまるまでは ✓ を出さない。相手を置けば直る違反は ✗ にしない。
            const st = statuses[i];
            return (
              <span key={i} className="card-cond" data-status={st}>
                <StatusMark ok={st !== 'broken'} pending={st === 'open'} />
                <span className="card-cond-text">{conditionText(c)}</span>
              </span>
            );
          })
        )}
      </span>
    </div>
  );
}
