import { useEffect, useRef, useState } from 'react';

import { CHAPTERS, getStage, STAGES } from '@/levels/stages';
import { navigate } from '@/core/router';
import { loadProgress } from '@/storage/progress';

import { BackIcon } from './icons';

/** 章ごとに番号タイルを並べる。45 面を縦に並べるとスクロールが長すぎるため。 */
export function StageSelect() {
  const [cleared, setCleared] = useState<Set<string> | null>(null);
  const currentRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    void loadProgress().then((p) => {
      if (active) setCleared(new Set(p.clearedStageIds));
    });
    return () => {
      active = false;
    };
  }, []);

  const done = cleared ?? new Set<string>();
  const clearedCount = STAGES.filter((s) => done.has(s.id)).length;
  /** つぎに遊ぶ面 ＝ まだクリアしていない最初の面。読み込むまでは決めない。 */
  const currentId = cleared ? STAGES.find((s) => !cleared.has(s.id))?.id : undefined;

  // 後ろの章まで進んだ人が、毎回下までスクロールしなくて済むように。
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'center' });
  }, [currentId]);

  return (
    <div className="app app-list">
      <header className="header">
        <div className="header-row">
          <div className="header-left">
            <button type="button" className="icon-btn" onClick={() => navigate({ name: 'home' })} aria-label="もどる">
              <BackIcon />
            </button>
          </div>
          <h1 className="title">ステージ</h1>
          <div className="header-actions" />
        </div>

        <div className="status-bar">
          <span className="stat">
            <span className="stat-label">クリア</span>
            <span className="stat-num stat-now">{clearedCount}</span>
            <span className="stat-slash">/</span>
            <span className="stat-num stat-total">{STAGES.length}</span>
          </span>
        </div>
      </header>

      <div className="panel panel-scroll">
        {CHAPTERS.map((chapter) => {
          const doneInChapter = chapter.stageIds.filter((id) => done.has(id)).length;
          return (
            <section key={chapter.id} className="chapter">
              <h2 className="chapter-head">
                <span>{chapter.name}</span>
                <span className="chapter-count">
                  {doneInChapter}/{chapter.stageIds.length}
                </span>
              </h2>
              <div className="tiles">
                {chapter.stageIds.map((id, i) => {
                  const stage = getStage(id);
                  if (!stage) return null;
                  const isCurrent = id === currentId;
                  return (
                    <button
                      key={id}
                      ref={isCurrent ? currentRef : undefined}
                      type="button"
                      className="tile"
                      data-cleared={done.has(id) ? 'true' : undefined}
                      data-current={isCurrent ? 'true' : undefined}
                      aria-current={isCurrent ? 'step' : undefined}
                      title={stage.name}
                      aria-label={`${stage.name}${done.has(id) ? '（クリア）' : ''}`}
                      onClick={() => navigate({ name: 'game', stageId: id })}>
                      {STAGES.findIndex((s) => s.id === id) + 1 || i + 1}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

    </div>
  );
}
