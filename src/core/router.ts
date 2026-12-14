import { useSyncExternalStore } from 'react';

/**
 * ハッシュルーティング。GitHub Pages のサブパス配信では、通常のパスルーティングだと
 * 直リンクのたびに 404.html のフォールバックが必要になり、base パスとの二重管理も
 * 生む。ハッシュならサーバ設定が一切要らない。
 */
export type Route =
  | { name: 'home' }
  | { name: 'stages' }
  | { name: 'game'; stageId: string }
  | { name: 'endless'; n: number }
  | { name: 'my-stages' }
  | { name: 'editor' };

export const parseRoute = (hash: string): Route => {
  const path = hash.replace(/^#/, '').split('?')[0];
  const seg = path.split('/').filter(Boolean).map(decodeURIComponent);
  if (seg[0] === 'game' && seg[1]) return { name: 'game', stageId: seg[1] };
  if (seg[0] === 'endless') {
    const n = Number(seg[1]);
    return { name: 'endless', n: Number.isInteger(n) && n >= 1 ? n : 1 };
  }
  if (seg[0] === 'stages') return { name: 'stages' };
  if (seg[0] === 'my-stages') return { name: 'my-stages' };
  if (seg[0] === 'editor') return { name: 'editor' };
  return { name: 'home' };
};

export const hashFor = (route: Route): string => {
  switch (route.name) {
    case 'game':
      return `#/game/${encodeURIComponent(route.stageId)}`;
    case 'endless':
      return `#/endless/${route.n}`;
    case 'stages':
      return '#/stages';
    case 'my-stages':
      return '#/my-stages';
    case 'editor':
      return '#/editor';
    default:
      return '#/';
  }
};

/**
 * replace: 履歴を積まずに置き換える。「つぎへ」で使う。積むと、45 面進んだあとに
 * ブラウザの戻るを 45 回押さないとホームへ戻れない。
 */
export const navigate = (route: Route, opts: { replace?: boolean } = {}): void => {
  if (opts.replace) {
    window.location.replace(hashFor(route));
    return;
  }
  window.location.hash = hashFor(route);
};

/**
 * ひとつ前の画面へ。直リンクやホーム画面のアプリから開いたときは前の履歴が無く、
 * history.back() だとゲームの外へ出てしまう。画面ごとに決まった親へ戻るときは
 * navigate を使い、これは親が決まらない画面（エディタ）だけに使う。
 */
export const goBack = (): void => {
  window.history.back();
};

const subscribe = (onChange: () => void): (() => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};

/**
 * getSnapshot は文字列を返す。ここで parseRoute を呼ぶと毎回別のオブジェクトが
 * 返り、参照が変わり続けて無限ループになるため、変換は外で行う。
 */
export const useRoute = (): Route =>
  parseRoute(
    useSyncExternalStore(
      subscribe,
      () => window.location.hash,
      () => ''
    )
  );
