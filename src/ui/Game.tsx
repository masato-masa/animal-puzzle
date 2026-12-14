import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence } from 'motion/react';

import {
  boundingBox,
  createGameState,
  isStageCleared,
  moveAnimal,
  placeAnimal,
  returnToTray,
  validAnchorCells,
  type GameState,
  type Species,
  type Stage,
} from '@/engine';
import { isMuted, setMuted, sfx, vibrate } from '@/core/sfx';
import { brokenPieces, unmetCount } from '@/lib/condition-status';

import { AnimalCards } from './AnimalCards';
import { Board, BOUNCE_STEP, type FreePositions } from './Board';
import { ClearOverlay } from './ClearOverlay';
import { anchorFromPiecePoint, cellSize, GAP } from './geometry';
import { BackIcon, GearIcon, HelpIcon, ResetToolIcon } from './icons';
import { UndoToolIcon } from './shared/tool-icons';
import { Piece } from './Piece';
import { HelpSheet, SettingsSheet } from './Sheets';

/** ドラッグ中の駒。left/top はつかんだ瞬間の駒の左上（画面座標）。 */
type Drag = { instanceId: string; species: Species; left: number; top: number; dx: number; dy: number };

/**
 * 駒の左上が、いちばん近いマスの正しい位置からこの割合（セル1辺に対する比）
 * より近ければ、そのマスに吸着させる。離れていればその場に置いたままにする。
 *
 * 0.5 を超えると「隣のマスの領域」に入るので、それより小さくする。
 * 小さくしすぎると狙って置いてもはまらず、大きくしすぎると
 * 「マスとマスの間に置いたつもり」が勝手にはまってしまう。
 */
const SNAP_RATIO = 0.38;

/** 盤のマスがこれより小さくなるなら、カード列を詰めて盤に高さを回す。 */
const MIN_CELL = 36;

/**
 * 詰めても盤のマスがこれを割るなら、盤の大きさをここで止め、カードをページに分ける。
 * 320×568 で 6×6 の盤のマスが 11px になり、指で置けなかった（ux-review 2026-12-13 §3-1）。
 * スクロールにはしない。iPhone のゲームとして、画面のスクロールは入れない（持ち主の方針）。
 */
const MIN_PLAY_CELL = 32;


/** もどすで戻れる手数。 */
const UNDO_LIMIT = 100;

type Snapshot = { state: GameState; free: FreePositions };

export type GameProps = {
  stage: Stage;
  /** 次のステージがあるか。クリア画面のボタンの出し分けに使う。 */
  hasNext: boolean;
  onBack: () => void;
  onNext: () => void;
  onList: () => void;
  onCleared: (stageId: string) => void;
  /** ヘッダーの題。省略時は「ステージ n」（ステージ名は長くて切れるので、クリア画面に全文で出す）。 */
  title?: string;
  /** クリア画面に出す一行（章のクリアなど）。 */
  clearNote?: string;
  /** 2 行目の先頭に足す表示（むげんの面の番号など）。数字は 1 行目に置かない決まりのため。 */
  status?: ReactNode;
  /** クリア画面のボタンの文言。 */
  nextLabel?: string;
  listLabel?: string;
};

/**
 * 1ステージの統括。engine への呼び出しはこのファイルに集約し、Board は座標と
 * 描画だけを持つ。「置けるかどうか」を UI 側で判定しない — placeAnimal /
 * moveAnimal が状態を変えたかどうかだけで判断する（engine と二重管理しない）。
 */
/** 「12. ヒョウはサイのまわりにいない」→ 番号と名前。番号の無い名前（自作ステージ）は番号なし。 */
const splitStageName = (name: string): { num: string | null; label: string } => {
  const m = /^(\d+)\.\s*(.*)$/.exec(name);
  return m ? { num: m[1], label: m[2] } : { num: null, label: name };
};

export function Game({
  stage,
  hasNext,
  onBack,
  onNext,
  onList,
  onCleared,
  title,
  clearNote,
  status,
  nextLabel,
  listLabel,
}: GameProps) {
  const [state, setState] = useState(() => createGameState(stage));
  const [drag, setDrag] = useState<Drag | null>(null);
  /** 離した瞬間の位置を確実に読むため、ドラッグ中の値を ref にも持つ（描画の遅れに引きずられない）。 */
  const dragRef = useRef<Drag | null>(null);
  /** もどす用の履歴。駒をはめた・外した・やり直したの各手の直前を積む。 */
  const [history, setHistory] = useState<Snapshot[]>([]);
  /** 盤の上が狭く、1 面目の一言を盤の上に出せないとき。 */
  const [tight, setTight] = useState(false);
  /** 縦が足りない画面でのカードのページ分け（カードの識別子の並び）。null なら全部 1 画面に出す。 */
  const [pages, setPages] = useState<string[][] | null>(null);
  const [page, setPage] = useState(0);
  /**
   * 盤の上に自由に置かれている駒。マスにはまっていないので engine の
   * placed ではなく tray に居る。座標は .grid の左上を原点とした px。
   */
  const [free, setFree] = useState<FreePositions>({});
  /** 盤面の1マスの辺長。カードからつかんだ駒を盤面と同じ大きさで追従させるのに使う。 */
  const [boardCell, setBoardCell] = useState(40);
  const [sheet, setSheet] = useState<'none' | 'help' | 'settings'>('none');
  const [muted, setMutedState] = useState(isMuted);
  const gridRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<HTMLDivElement>(null);

  // ステージが変わったら作り直す。同じコンポーネントが使い回されるため。
  useEffect(() => {
    setState(createGameState(stage));
    setFree({});
    setDrag(null);
    dragRef.current = null;
    setHistory([]);
    setPage(0);
  }, [stage]);

  // 盤面に使ってよい高さを決める。カード列とツール行を先に置き、残りを盤面に渡す。
  // 画面の高さの割合で決め打ちすると、ホーム画面に追加したアプリ（時計の帯と
  // 下のバーの分だけ縦が狭い）で、下のカードが画面からはみ出して触れなくなる。
  // 残りが少なくマスが MIN_CELL を割るときは、カードを詰めた形（data-compact）にする。
  useEffect(() => {
    const play = playRef.current;
    if (!play) return;
    let observed: Element | null = null;
    const measure = () => {
      // カード列は後から描かれることがあるので、毎回探して見張る。
      const cards = play.querySelector<HTMLElement>('.cards');
      if (!cards) return;
      if (observed !== cards) {
        ro.observe(cards);
        observed = cards;
      }
      const footer = play.querySelector<HTMLElement>('.footer');
      const board = play.querySelector<HTMLElement>('.board');
      const grid = play.querySelector<HTMLElement>('.grid');
      const playGap = parseFloat(getComputedStyle(play).rowGap) || 0;
      const pad = board ? parseFloat(getComputedStyle(board).paddingTop) || 0 : 0;
      const gap = grid ? parseFloat(getComputedStyle(grid).rowGap) || 0 : 0;
      const boardH = (cardsH: number) =>
        play.clientHeight - cardsH - (footer?.offsetHeight ?? 0) - playGap * 2;
      const cellAt = (cardsH: number) => (boardH(cardsH) - pad * 2 - gap * (stage.rows - 1)) / stage.rows;
      const widthCell = (Math.min(window.innerWidth * 0.92, 460) - pad * 2 - gap * (stage.cols - 1)) / stage.cols;

      // 詰めていない形の高さで判断する（詰めた後の高さで判断すると、切り替えが往復する）。
      // 属性を外して測り、すぐ付け直すので、画面には出ない。
      // ページ分けで隠しているカードも、測る間だけ出す（全部並べた形で測る）。
      const els = Array.from(cards.querySelectorAll<HTMLElement>(':scope > .card'));
      const wasHidden = els.map((e) => e.hidden);
      for (const e of els) e.hidden = false;
      const restore = () => els.forEach((e, i) => (e.hidden = wasHidden[i]));
      const keepPages = (next: string[][] | null) =>
        setPages((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));

      cards.removeAttribute('data-compact');
      cards.removeAttribute('data-paged');
      const normalH = cards.scrollHeight;
      cards.toggleAttribute('data-compact', cellAt(normalH) < Math.min(MIN_CELL, widthCell));
      const compactH = cards.scrollHeight;

      // 詰めてもまだ盤が小さすぎるなら、盤の大きさを MIN_PLAY_CELL で止め、
      // 残りの高さに入るだけのカードを 1 ページとして、行ごとにページに分ける。
      // 2 列のときも行ごとに分けるので、隠しても残りのカードの並びは変わらない。
      const floor = Math.min(MIN_PLAY_CELL, widthCell);
      if (cellAt(compactH) < floor) {
        const boardNeed = floor * stage.rows + gap * (stage.rows - 1) + pad * 2;
        const avail = play.clientHeight - boardNeed - (footer?.offsetHeight ?? 0) - playGap * 2;
        // ページの形（行のそろった 2 列）にしてから測る。詰めた形の段組みは、隠すと並びが変わるため。
        cards.setAttribute('data-paged', '');
        const rows: { top: number; bottom: number; keys: string[] }[] = [];
        for (const e of els) {
          const top = e.offsetTop;
          const row = rows.find((r) => Math.abs(r.top - top) < 2);
          const key = e.dataset.key ?? '';
          if (row) {
            row.bottom = Math.max(row.bottom, top + e.offsetHeight);
            row.keys.push(key);
          } else rows.push({ top, bottom: top + e.offsetHeight, keys: [key] });
        }
        rows.sort((a, b) => a.top - b.top);
        const next: string[][] = [];
        let start = 0;
        let tallest = 0;
        for (const r of rows) {
          const cur = next[next.length - 1];
          if (cur && r.bottom - start <= avail) {
            cur.push(...r.keys);
          } else {
            next.push([...r.keys]);
            start = r.top;
          }
          tallest = Math.max(tallest, r.bottom - start);
        }
        restore();
        if (next.length > 1) {
          keepPages(next);
          play.style.setProperty('--board-h', `${Math.max(0, boardH(tallest))}px`);
          return;
        }
        cards.removeAttribute('data-paged');
      }
      restore();
      keepPages(null);
      play.style.setProperty('--board-h', `${Math.max(0, boardH(compactH))}px`);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(play);
    measure();
    return () => ro.disconnect();
  }, [stage]);

  // 1 面目の一言（.drag-hint）は盤の上の余白に出す。縦が足りない画面では余白が無く盤に重なるので、
  // 盤の上の余白が 32px 未満のときは隠す（data-tight）。
  useEffect(() => {
    const play = playRef.current;
    if (!play) return;
    const check = () => {
      const board = play.querySelector<HTMLElement>('.board');
      if (!board) return;
      const slack = board.getBoundingClientRect().top - play.getBoundingClientRect().top;
      play.toggleAttribute('data-tight', slack < 32);
      setTight(slack < 32);
    };
    const ro = new ResizeObserver(check);
    ro.observe(play);
    const board = play.querySelector('.board');
    if (board) ro.observe(board);
    check();
    return () => ro.disconnect();
  }, [stage]);

  // 盤面の実寸を測る。CSS が min() で決めるので、JS 側からは読むだけにする。
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const measure = () => setBoardCell(cellSize(el.getBoundingClientRect(), stage.cols));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [stage.cols]);

  // 赤くするのは、もう直らない違反だけ。「となりが必要」で相手をまだ置いていないだけなら赤くしない。
  const violatingIds = useMemo(() => brokenPieces(state), [state]);
  const cleared = isStageCleared(state);
  /** 全部置いたのにクリアでないとき、守れていない条件の数。 */
  const unmet = !cleared && state.tray.length === 0 ? unmetCount(state) : 0;

  /**
   * ドラッグ中の駒が実際に置けるアンカー。つかんでいる間だけ光らせる。
   * 盤上の駒なら、いったんトレイに戻した状態で聞く（自分自身との重なりで
   * 置き先が全部ふさがってしまうため）。
   */
  const draggingId = drag?.instanceId ?? null;
  const validAnchors = useMemo(() => {
    if (!draggingId) return new Set<string>();
    const onBoard = state.placed.some((p) => p.instanceId === draggingId);
    return validAnchorCells(onBoard ? returnToTray(state, draggingId) : state, draggingId);
  }, [draggingId, state]);

  useEffect(() => {
    if (!cleared) return;
    onCleared(stage.id);
    sfx.clear();
    vibrate([18, 60, 18, 60, 30]);
  }, [cleared, stage.id, onCleared]);

  const speciesOf = (instanceId: string): Species | undefined =>
    stage.animals.find((a) => a.instanceId === instanceId)?.species;

  /** 1 手を記録してから状態を変える。何も変わらない手は積まない。 */
  const commit = (nextState: GameState, nextFree: FreePositions) => {
    if (nextState === state && nextFree === free) return;
    setHistory((h) => [...h.slice(-(UNDO_LIMIT - 1)), { state, free }]);
    setState(nextState);
    setFree(nextFree);
  };

  const withoutFree = (f: FreePositions, instanceId: string): FreePositions => {
    if (!(instanceId in f)) return f;
    const next = { ...f };
    delete next[instanceId];
    return next;
  };

  const handleDragStart = (instanceId: string, left: number, top: number) => {
    const species = speciesOf(instanceId);
    if (!species) return;
    const d = { instanceId, species, left, top, dx: 0, dy: 0 };
    dragRef.current = d;
    setDrag(d);
  };

  const handleDragMove = (dx: number, dy: number) => {
    const d = dragRef.current;
    if (!d) return;
    const next = { ...d, dx, dy };
    dragRef.current = next;
    setDrag(next);
  };

  /** 離したときの位置は、描画済みの値ではなく、最後に受け取った指の位置（ref）から読む。 */
  const handleDragEnd = (dx?: number, dy?: number) => {
    const last = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    // 中断（通知・電話・カード列のスクロールに変わった）は、何もしなかったことにする。
    if (!last || dx === undefined || dy === undefined) return;
    const d = { ...last, dx, dy };

    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) return;

    const cell = cellSize(rect, stage.cols);
    const { w, h } = boundingBox(d.species);
    const left = d.left + d.dx;
    const top = d.top + d.dy;
    const centerX = left + (w * cell + (w - 1) * GAP) / 2;
    const centerY = top + (h * cell + (h - 1) * GAP) / 2;

    const insideBoard =
      centerX >= rect.left &&
      centerX <= rect.left + rect.width &&
      centerY >= rect.top &&
      centerY <= rect.top + rect.height;

    // 盤の外で離した ＝ 動物リストへ返す。
    if (!insideBoard) {
      commit(returnToTray(state, d.instanceId), withoutFree(free, d.instanceId));
      sfx.lift();
      return;
    }

    // いちばん近いマスに、ぴったり近ければ吸着させる。
    const anchor = anchorFromPiecePoint(rect, left, top, stage.cols);
    const step = cell + GAP;
    const offset = Math.hypot(left - (rect.left + anchor.c * step), top - (rect.top + anchor.r * step));
    const onBoard = state.placed.some((p) => p.instanceId === d.instanceId);
    const snapped = (onBoard ? moveAnimal : placeAnimal)(state, d.instanceId, anchor);

    if (snapped !== state && offset <= cell * SNAP_RATIO) {
      commit(snapped, withoutFree(free, d.instanceId));
      sfx.place();
      vibrate(8);
      return;
    }

    // はまらなかった（置けないマス、またはマスとマスの間）。
    // 弾かずに、離したその場所へそのまま置く。
    commit(returnToTray(state, d.instanceId), {
      ...free,
      [d.instanceId]: { x: left - rect.left, y: top - rect.top },
    });
    sfx.lift();
  };

  /** やり直しも 1 手として積むので、うっかり押しても「もどす」で戻せる。 */
  const handleReset = () => {
    dragRef.current = null;
    setDrag(null);
    if (state.placed.length === 0 && Object.keys(free).length === 0) return;
    commit(createGameState(stage), {});
    sfx.lift();
  };

  const handleUndo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setState(prev.state);
    setFree(prev.free);
    sfx.select();
  };

  /** クリア画面の「もういちど」。履歴も捨てて最初から。 */
  const handleRetry = () => {
    dragRef.current = null;
    setDrag(null);
    setState(createGameState(stage));
    setFree({});
    setHistory([]);
  };

  const toggleMute = () => {
    const v = !muted;
    setMuted(v);
    setMutedState(v);
    if (!v) sfx.select();
  };

  const placedCount = state.placed.length;
  const total = stage.animals.length;
  const { num, label } = splitStageName(stage.name);
  const headerTitle = title ?? (num ? `ステージ ${num}` : stage.name);
  const showHint = stage.id === 'stage-1' && placedCount === 0 && !drag;

  const curPage = pages ? Math.min(page, pages.length - 1) : 0;
  const hiddenKeys = pages
    ? new Set(pages.flatMap((keys, i) => (i === curPage ? [] : keys)))
    : undefined;
  /** いまのページに出ていない種のうち、まだ置いていない駒の数。 */
  // まだ置いていない駒が、いまのページより前・後のページに何匹いるか（ページ送りのボタンに出す）。
  const waitingOn = (pageIdx: (i: number) => boolean) =>
    pages
      ? state.tray.filter(
          (a) => !(a.instanceId in free) && pages.some((keys, i) => pageIdx(i) && keys.includes(a.species)),
        ).length
      : 0;
  const waitingBefore = waitingOn((i) => i < curPage);
  const waitingAfter = waitingOn((i) => i > curPage);

  return (
    <div className="app app-game">
      {/* 行 1 はナビゲーションだけ。置いた数は必ず行 2 に置く。 */}
      <header className="header">
        <div className="header-row">
          <div className="header-left">
            <button type="button" className="icon-btn" onClick={onBack} aria-label="もどる">
              <BackIcon />
            </button>
          </div>

          <h1 className="title">{headerTitle}</h1>

          {/* 並びは ? が左、設定が右。4 つのゲームで同じにしてある。 */}
          <div className="header-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSheet('help')}
              aria-label="遊びかた">
              <HelpIcon />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSheet('settings')}
              aria-label="設定">
              <GearIcon />
            </button>
          </div>
        </div>

        <div className="status-bar">
          {status}
          <span className="stat">
            <span className="stat-label">おいた</span>
            <span className="stat-num stat-now">{placedCount}</span>
            <span className="stat-slash">/</span>
            <span className="stat-num stat-total">{total}</span>
          </span>
          {unmet > 0 && (
            <span className="stat stat-unmet" role="status">
              守れていない条件 {unmet}
            </span>
          )}
          {showHint && tight && <span className="stat stat-hint">カードを盤へドラッグ</span>}
        </div>
        {/* ステージ名は題から外したので、盤の上に小さく全文で出す（名前が条件のヒントを兼ねる面が多い）。 */}
        {!title && <p className="stage-name">{label}</p>}
      </header>

      {/* 盤面とカードは、ヘッダーの下に残った高さの中央に置く。 */}
      <div className="play" ref={playRef}>
        {/* 初見の迷い対策（AP-10）: 操作がドラッグだけだと画面のどこにも書いていないので、
            1 面だけ、最初の 1 匹を置くまで一言出す。絶対配置なので消えても盤は動かない。 */}
        {showHint && !tight && <p className="drag-hint">カードを盤の上へドラッグして置こう</p>}
        <Board
          state={state}
          validAnchors={validAnchors}
          violatingIds={violatingIds}
          draggingId={draggingId}
          free={free}
          gridRef={gridRef}
          won={cleared}
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
        />

        <AnimalCards
          state={state}
          free={free}
          draggingId={draggingId}
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
          boardCell={boardCell}
          hiddenKeys={hiddenKeys}
        />

        {/* 操作のボタンはどのゲームでも盤面の下に置く。カードをページに分けたときは、
            ページ送りも同じ行に入れる（行を増やすと盤とカードの高さが減るため）。 */}
        <footer className="footer" data-paged={pages ? '' : undefined}>
          {pages && (
            <div className="card-pager">
              <button
                type="button"
                className="pager-btn"
                onClick={() => setPage(curPage - 1)}
                disabled={curPage === 0}
                aria-label={waitingBefore > 0 ? `まえのカード（まだ置いていない ${waitingBefore}ひき）` : 'まえのカード'}>
                ‹{waitingBefore > 0 && <span className="pager-badge">{waitingBefore}</span>}
              </button>
              <span className="pager-label" aria-live="polite">
                {curPage + 1}/{pages.length}
              </span>
              <button
                type="button"
                className="pager-btn"
                onClick={() => setPage(curPage + 1)}
                disabled={curPage === pages.length - 1}
                aria-label={waitingAfter > 0 ? `つぎのカード（まだ置いていない ${waitingAfter}ひき）` : 'つぎのカード'}>
                ›{waitingAfter > 0 && <span className="pager-badge">{waitingAfter}</span>}
              </button>
            </div>
          )}
          <button
            type="button"
            className="tool"
            onClick={handleUndo}
            disabled={history.length === 0 || cleared}
            aria-label="もどす">
            <UndoToolIcon />
          </button>
          <button type="button" className="tool" onClick={handleReset} disabled={cleared} aria-label="やり直す">
            <ResetToolIcon />
          </button>
        </footer>
      </div>

      {/* 指に追従する駒。画面全体を覆う固定レイヤーに描くので、
          盤面やカードのレイアウトには一切影響しない。 */}
      {drag && (
        <div
          className="drag-layer"
          style={
            {
              '--cell': `${boardCell}px`,
              '--gap': `${GAP}px`,
              left: drag.left + drag.dx,
              top: drag.top + drag.dy,
            } as CSSProperties
          }>
          <Piece
            species={drag.species}
            w={boundingBox(drag.species).w}
            h={boundingBox(drag.species).h}
          />
        </div>
      )}

      <AnimatePresence>
        {sheet === 'help' && <HelpSheet key="help" onClose={() => setSheet('none')} />}
        {sheet === 'settings' && (
          <SettingsSheet
            key="settings"
            muted={muted}
            onToggleMute={toggleMute}
            onClose={() => setSheet('none')}
          />
        )}
      </AnimatePresence>

      {cleared && (
        <ClearOverlay
          // 駒が全部跳ね終わってから出す。
          delay={state.placed.length * BOUNCE_STEP + 0.3}
          hasNext={hasNext}
          stageLabel={title ? undefined : stage.name}
          note={clearNote}
          species={Array.from(new Set(stage.animals.map((a) => a.species))).slice(0, 3)}
          onNext={onNext}
          onRetry={handleRetry}
          onList={onList}
          nextLabel={nextLabel}
          listLabel={listLabel}
        />
      )}
    </div>
  );
}
