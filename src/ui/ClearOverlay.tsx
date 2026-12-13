import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

import { speciesSprite } from '@/art/sprites';
import { boundingBox, type Species } from '@/engine';

/** クリア画面の動物の 1 マス。盤と同じ大きさの比で並べる（シマウマは横 2 マス、ゾウは 2×2）。 */
const CELL = 34;

type Props = {
  /** 駒が順に跳ね終わってから出す。その待ち時間（秒）。 */
  delay: number;
  hasNext: boolean;
  /** ステージ名の全文（「12. ヒョウはサイのまわりにいない」）。ヘッダーでは切れるのでここで出す。 */
  stageLabel?: string;
  /** 章のクリアやエンディングの一言。 */
  note?: string;
  /** そのステージに出てきた動物（最大 3 種）。クリアを一緒に喜ぶ顔ぶれとして並べる。 */
  species?: Species[];
  onNext: () => void;
  onRetry: () => void;
  onList: () => void;
  nextLabel?: string;
  listLabel?: string;
};

export function ClearOverlay({
  delay,
  hasNext,
  stageLabel,
  note,
  species = [],
  onNext,
  onRetry,
  onList,
  nextLabel = 'つぎへ',
  listLabel = 'ステージせんたく',
}: Props) {
  const still = useReducedMotion();
  const wait = still ? 0 : delay;

  return (
    <AnimatePresence>
      <motion.div
        className="overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        // 閉じるアニメーションの最中にクリックを吸わせない。
        exit={{ opacity: 0, pointerEvents: 'none' }}
        transition={{ duration: 0.2, delay: wait }}>
        <motion.div
          className="overlay-card"
          role="dialog"
          aria-label="クリア"
          initial={still ? false : { scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28, delay: wait }}>
          {species.length > 0 && (
            <div className="overlay-animals" aria-hidden="true">
              {species.map((sp, i) => (
                <motion.img
                  key={sp}
                  src={speciesSprite[sp]}
                  alt=""
                  draggable={false}
                  width={boundingBox(sp).w * CELL}
                  height={boundingBox(sp).h * CELL}
                  initial={still ? false : { y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 18, delay: wait + 0.12 + i * 0.07 }}
                />
              ))}
            </div>
          )}
          <h2>クリア！</h2>
          {stageLabel && <p className="overlay-stage">{stageLabel}</p>}
          {note && <p className="overlay-note">{note}</p>}
          <div className="overlay-buttons">
            {hasNext && (
              <button type="button" className="sheet-btn" onClick={onNext}>
                {nextLabel}
              </button>
            )}
            <button type="button" className="sheet-btn quiet" onClick={onRetry}>
              もういちど
            </button>
            <button type="button" className="sheet-btn quiet" onClick={onList}>
              {listLabel}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
