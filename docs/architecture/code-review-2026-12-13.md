# コードレビュー 2026-12-13（/code-review・lead-programmer）

- 対象: `gamestudio-full` ブランチの `src/`。重点は `src/ui/*.tsx`・`use-piece-drag.ts`・`geometry.ts`・`core/sfx.ts`・`storage/*`・`levels/endless*.ts`・`App.tsx`。`src/engine` は軽めに見た。
- 前提: `npm run typecheck` は通過（エラー 0）。`npm test`（341件）・`npm run build` は依頼時点で緑とされているもの。コードは変更していない。
- 重大度: **高** = 遊んでいて普通に踏む／**中** = 条件がそろうと踏む・体感に効く／**低** = まれ・開発用画面のみ／**情報** = 直さなくてよいが知っておくこと
- 確度: **確認済** = コードを読んで入力を追い、起きることを確かめた／**要実機** = コード上の問題は確かだが、症状の出方が端末・ブラウザ次第

## 入力の有無

| 入力 | 状態 |
|---|---|
| ソースコード（`src/`） | FOUND |
| AGENTS.md / CLAUDE.md（設計ルール） | FOUND |
| `project.yaml`（engine.name = Web） | FOUND |
| ADR（`docs/architecture/adr-*`） | ABSENT（`tr-registry.yaml` のみ。ソースにも ADR 参照なし） |
| ストーリーファイル | ABSENT（引数に無し） |
| 実機での計測・プロファイル | ABSENT（性能の指摘はコードからの推定） |

---

## Code Review: 動物パズル（src/ 全体、UI・入力・音・保存・むげん）

### Engine Specialist Findings: ISSUES FOUND

Web の Primary specialist は lead-programmer（このレビューの担当そのもの）。この環境では別コンテキストの補助エージェントを起動できないため、エンジン観点（入力・ライフサイクル・ホットパス）の確認も本レビュー内で行った。**書いた本人ではない視点での二重確認にはなっていない**点に注意。以下の指摘はすべて自分でコードを追って確かめたもの。

#### E-1【中〜高・確認済】マルチタッチで、2本目の指が掴んでいる駒を乗っ取る／勝手に離す

- `src/ui/use-piece-drag.ts:47` — `isPrimary` を見るのは `onPointerDown` だけ。
- `src/ui/use-piece-drag.ts:63-87` — `onPointerMove` / `onPointerUp` / `onPointerCancel` は `pointerId` を一切見ない。
- 起きること: 1本目の指で盤（`.grid`）の駒を運んでいる最中に、2本目の指が同じ `.grid`（または同じカード）に触れると、
  - 2本目の `pointermove` が `.grid` に届き、`dx = 2本目のx − 1本目の開始x` で計算されて**駒が2本目の指へ瞬間移動する**。
  - 2本目を離すと `pointerup` で `onDragEnd()` が走り、**1本目がまだ触れているのにその場で置かれる**。以後1本目の移動は `start=null` で無視される。
- 盤は 460px 幅まで広がり、両手で持つスマホやタブレットでは普通に起きる。子どもが遊ぶ場合は特に。
- 直し方: `onPointerDown` で `pointerId` を ref に保存し、move/up/cancel は `e.pointerId !== saved` なら return。

#### E-2【中・確認済（頻度は要実機）】離した位置が「最後の描画時点」の位置になり、速く放すと吸着先がずれる／放した操作が消える

- `src/ui/Game.tsx:202-205` — `handleDragEnd` は**描画時のクロージャの `drag`**（`left/top/dx/dy`）を読む。
- `src/ui/Game.tsx:198-200` — `dx/dy` は `pointermove` ごとに `setDrag` で state に入れているだけ。
- `src/ui/use-piece-drag.ts:77-80` — `onPointerUp` はイベントの座標を受け取らず、`onDragEnd()` を引数なしで呼ぶ。
- React 19.3 の実装を確認: `pointermove` は ContinuousEventPriority で、更新は Scheduler の UserBlocking タスク（次のマクロタスク）で描画される（`react-dom-client.production.js` の `scheduleTaskForRootDuringMicrotask`、`lanes & 3` が 0 の分岐）。`pointerup` は離散イベントで、その前に未描画の更新を流さない。Chrome は入力タスクを優先するので、**最後の `pointermove` の描画より先に `pointerup` が処理されうる**。
- 結果:
  - 最後の1フレーム分（素早く放すと 10〜30px）古い位置で吸着判定される。セル 45px なら吸着半径は約 17px なので、**狙ったマスにはまらない・隣にはまる**ことがある。
  - 掴んで 7px を超えた直後に放す素早いフリックでは `drag` がまだ `null` で、`handleDragEnd` が何もせず終わる（操作が無かったことになる）。
- 直し方: ドラッグ中の値を `useRef` にも同期で持ち、`onPointerUp(e)` から最終の `dx/dy` を渡して ref から確定する。描画用の state は表示にだけ使う。

#### E-3【中・推定（要計測）】ドラッグ中、指が動くたびに画面全体が再描画される

- `src/ui/Game.tsx:198-200` の `setDrag` が `pointermove` ごと（60〜120Hz）に `Game` 全体を再描画する。
- `Board`（マス最大 6×6〜8 列分の div、`motion.div` の駒全部）と `AnimalCards`（カードごとに `conditionsFor`・`isSpeciesConditionSatisfied` を再計算、`AnimalCards.tsx:105-110`）が毎回走る。`React.memo` はどこにも無く、ハンドラも毎描画で作り直しているので、memo を足すだけでは効かない。
- 追従表示は `left/top`（`Game.tsx:359-360`）で動かしており、毎回レイアウトが走る。
- 低価格の Android で駒の追従がカクつく原因になりやすい。
- 直し方: 追従レイヤーの位置は ref 経由で `style.transform = translate3d(...)` を直接書き、React state には「掴んだ／離した」だけを持つ（E-2 の ref 化と一緒にやると自然）。

#### E-4【低・確認済】pointercancel で駒が「置かれて」しまう

- `src/ui/use-piece-drag.ts:84-87` — キャンセル時も `onDragEnd()` を呼ぶので、通知や iOS の画面端ジェスチャで中断されると、その瞬間の位置で吸着・自由配置が確定する。コメントの意図（掴んだ状態を残さない）は満たすが、結果は「勝手に置かれた」になる。
- 直し方: cancel 用に `onDragCancel` を分け、元の場所へ戻す（state を変えずに `setDrag(null)` だけ）。

### Testability: N/A — no story path given

参考として:
- 吸着・自由配置・盤外で戻す、の判定（`Game.tsx:202-251`）がコンポーネントの中に埋まっていて、単体テストが書けない。`__tests__/` には `geometry` のテストはあるが、ドロップ判定とドラッグフック（`use-piece-drag.ts`）のテストは無い。E-1・E-2 の回帰を防ぐには、ドロップ判定を `geometry.ts` 側の純関数（`resolveDrop(rect, cols, species, left, top) → {kind:'snap'|'free'|'tray', anchor?, x?, y?}`）に切り出すのが一番安い。

### ADR Compliance: NO ADRS FOUND

`docs/architecture/` に ADR が無く、ソースやコミットにも ADR 参照が無い。AGENTS.md の「設計で守ること」を実質の ADR とみなし、下の Architecture で照合した。

### Standards Compliance: 3/6 passing

| 項目 | 結果 |
|---|---|
| 公開 API に doc コメント | ✓ ほぼ全関数・型に日本語の説明あり |
| 1メソッドの循環的複雑度 < 10 | ✗ `Game` の `handleDragEnd`（`Game.tsx:202-251`）、`measure`（`Game.tsx:94-119`） |
| 40行を超えるメソッドなし | ✗ `Game` 関数本体が約330行、`handleDragEnd` 約50行、`Board` 約150行 |
| 依存注入（ゲーム状態の static singleton なし） | ✓ ゲーム状態は React state。`sfx.ts` のモジュール変数は音の出口だけで、ゲーム状態ではない |
| 設定値をデータから読む | ✗ `SNAP_RATIO`・`MIN_CELL`・`DRAG_THRESHOLD`・`BGM_GAIN` などがコード内定数（趣味規模なので実害は小さい） |
| インターフェース経由の依存 | ✓ engine は関数 API（`@/engine`）経由のみ |

### Architecture: MINOR ISSUES

AGENTS.md のルールとの照合:

| ルール | 結果 | 根拠 |
|---|---|---|
| 配置可否を UI に持たない | ✓ | `Game.tsx:236-238` は `placeAnimal`/`moveAnimal` の戻りが変わったかだけで判断。`validAnchorCells` も engine 側 |
| 駒を grid に参加させない（絶対配置） | ✓ | `.piece-slot { position:absolute }`（`styles.css` 駒の節） |
| 盤面の矩形をキャッシュしない | ✓ | `Board.tsx:68`・`Game.tsx:207` でイベントごとに `getBoundingClientRect()` |
| `aspect-ratio: cols/rows` を盤に掛けない | ✓ | 盤には無し。`--cell` 起点で組んでいる |
| GAP/PAD は geometry.ts が唯一の出どころ | △ | 盤へはインライン変数で流している（✓）。ただし `src/ui/shared/tokens.css:37-38` に `--gap: 6px; --pad: 16px;` がある（shared-ui の写しで、盤ではインラインが上書きするので現状ずれない）。また駒の辺長の式 `n*cell+(n-1)*GAP` を `Board.tsx:79-80`・`Game.tsx:214-215` が手書きしていて、`geometry.ts` の `pieceSpan` が使われていない |
| 操作はドラッグだけ・掴める要素に `touch-action:none` | ✓ | `.board`・`.card` に `touch-action:none`、タップ選択なし |
| 盤上ならどこで離しても置ける・0.38 で吸着 | ✓（E-2 の座標ずれを除く） | `Game.tsx:37, 238` |

その他:
- **A-1【低・確認済】自由配置の駒を px で持っているので、回転・リサイズで盤とずれる。** `Game.tsx:249` が `{x,y}` を px で保存し、`Board.tsx:186` がそのまま `left/top` に使う。駒の大きさは `--cell` で縮むのに位置は縮まないため、縦横回転やホーム画面アプリ↔Safari の切り替えで盤が小さくなると、自由配置の駒が盤の外（最悪は画面外）へ出る。カードの残数からは除かれている（`AnimalCards.tsx:105`）ので、画面外に出ると「やり直す」以外で取り戻せない。直し方: 保存は「マス単位の小数」（`x / (cell+GAP)`）にし、描画時に掛け直す。
- **A-2【低・確認済】カードから掴んだときの中心合わせが GAP を無視。** `AnimalCards.tsx:120` は `w * boardCell / 2`。実際の駒幅は `pieceSpan(w, boardCell)` なので 2 マス幅の駒で 3px ずれる。見た目だけの差だが、`pieceSpan` を使えば式が一か所にまとまる。

### SOLID: ISSUES FOUND（軽微）

- 単一責任: `Game.tsx` がレイアウト計測（`:90-154`）、ドラッグ状態、ドロップ判定、音、ヘッダー描画を全部持つ。計測は `useBoardLayout()`、ドロップ判定は純関数へ分けると、E-2/E-3 の修正もテストもしやすい。
- `sfx.ts` は効果音・BGM・解錠・タブ切り替えを1ファイルで持つ（約260行）。現状は許容範囲。

### Game-Specific Concerns

#### 音（`src/core/sfx.ts`）

- **S-1【中・要実機】iPhone/Android で BGM が最初のタップで始まらない（または始まりにくい）。** 再試行の合図が `['pointerdown','keydown']` だけ（`sfx.ts:237`）。HTML の仕様ではタッチの `pointerdown` は「ユーザー操作の有効化」に数えられず（`pointerup`/`touchend`/`click` が数えられる）、Safari は再生時点で操作中であることを求める。さらに `setTimeout(startBgm, 0)`（`sfx.ts:241`）で一段遅らせている。Chrome は2回目のタップで粘着的な許可が効いて鳴る見込みだが、Safari は端末次第。設定の BGM スイッチ（`click` 内）を押せば確実に鳴るので、「BGM が鳴らない」報告の候補。直し方: 再試行の合図に `pointerup`・`touchend`・`click` を足し、`setTimeout` をやめて同じハンドラ内で `ctx.resume()` と `el.play()` を呼ぶ。
- **S-2【中・要実機】アプリを切り替えて戻ると BGM が無音のまま。** `visibilitychange`（`sfx.ts:253-256`）は `<audio>` を `play()` するだけで AudioContext を再開しない。BGM は `createMediaElementSource` 経由で AudioContext に通しているので、iOS がコンテキストを `suspended`（Safari では `interrupted` も）にしていると、要素は再生中でも音が出ない。次の効果音で `context()` が `resume()` するまで無音で、しかも `context()` は `state === 'suspended'` のときしか再開しない（`sfx.ts:74`）ので `interrupted` だと戻らない。直し方: 復帰時と `context()` で `state !== 'running'` なら `resume()`。
- **S-3【低・確認済】2MB の BGM をページを開いた瞬間から読み始める。** モジュール読み込み時に `new Audio(url)` + `preload='auto'`（`sfx.ts:212-213, 248-251`）。曲は 160 秒・約 105kbps・2.1MB。Android Chrome ではスプライトや JS と帯域を取り合い、モバイル回線で初回表示が遅れる（iOS は preload を無視する）。直し方: 最初の操作まで `preload='none'`、解錠時に `load()`。
- **S-4【情報・要実機】MP3 の `loop` は継ぎ目に短い無音が入る。** エンコーダの先頭・末尾の詰め物のため、`<audio loop>`（`sfx.ts:214`）ではループ点で一瞬途切れる。気になるなら、ループ用に頭と尻を詰めた AAC/OGG を用意するか、継ぎ目がフェードになっている曲にする（デコードして AudioBuffer でループすると 160 秒で約 50MB のメモリを食うので非推奨）。
- **S-5【情報・要実機】iPhone のマナースイッチで BGM・効果音とも消える。** Web Audio に通している音は iOS の消音スイッチに従う。意図どおりならよいが、「音が出ない」の問い合わせ要因になる。
- 音量: BGM は `0.1`（約 −20dB）で 1.2 秒のフェードイン、効果音はコンプレッサ経由。重なりの間引き（45ms）もある。問題なし。

#### 戻る操作（`src/core/router.ts`・`App.tsx`・各画面）

- **N-1【中・確認済】「もどる」がブラウザ履歴をそのまま戻るので、来た道によって行き先が変わる／アプリから出てしまう。**
  - `router.ts:51-53` の `goBack` は `history.back()`。ゲーム（`App.tsx:59`）、ステージ一覧（`StageSelect.tsx:30`）、マイステージ、エディタが使う。
  - クリア画面の「つぎへ」（`App.tsx:60`）と「ステージせんたく」（`App.tsx:61`）は `location.hash` への代入＝履歴に積む。
  - 例1: 一覧→1面→クリア→つぎへ→2面で「もどる」→**1面（リセットされた状態）**に戻る。一覧へ戻るまで何度も押す必要がある。
  - 例2: クリア画面の「ステージせんたく」→一覧で「もどる」→**直前に遊んだ面**へ戻る（一覧とゲームを往復する）。
  - 例3: `#/game/stage-3` を直接開いた・再読み込みした後の「もどる」→**アプリの外（前のサイト）へ出る**。ホーム画面に追加したアプリでは履歴が無く、**ボタンが反応しない**。
  - 直し方: 各画面の親を固定（ゲーム→一覧、一覧→ホーム、むげん→ホーム）し、`location.replace(hashFor(parent))` で移動する。「つぎへ」も `replace` にすると履歴が膨らまない。
- **N-2【低・確認済】壊れた URL で画面が真っ白になる。** `router.ts:18` の `decodeURIComponent` は不正な `%` 列で `URIError` を投げ、描画中の例外になる。`main.tsx` に ErrorBoundary が無いので全体が白くなる。直し方: `try` で包んでホームへ倒す。ついでにルートに ErrorBoundary を1つ置く。

#### むげん（`src/levels/endless-client.ts`・`App.tsx`）

- **W-1【低・確認済】生成が失敗するとスピナーが回り続ける。** `App.tsx:84` の `getEndlessStage(n).then(...)` に `catch` が無い。ワーカーが落ちたときの作り直し（`endless-client.ts:28`）も `generateHere(n).then(resolve)` で、同期生成でも例外なら待っている Promise は永遠に解決されない。さらに失敗した Promise が `cache`（`endless-client.ts:52`）に残るので、同じ番号は再読み込みまで二度と作れない。`generateEndless` には最終手段の `fallback` があるので普段は起きないが、起きたら抜け道が無い。直し方: 失敗時は `cache.delete(n)` し、画面に「もういちど」ボタンを出す。
- ワーカーの読み込み失敗（デプロイ直後にハッシュ付きのワーカー JS が 404 など）は `onerror` で同期生成へ逃げる作りで、これは良い。

#### 保存（`src/storage/*`）

- 例外はすべて `local.ts` で吸収されていて、プライベートブラウズや容量超過でゲームが止まることは無い。進捗の移行（AP-13/AP-16）も書けなかった場合に毎回同じ元データから移行し直すので、結果がずれない。
- **D-1【低・確認済・開発用画面のみ】自作ステージの保存失敗を無視して遷移する。** `custom-stages.ts:20` は `writeJson` の戻り値を捨て、`Editor.tsx:113-115` は成功扱いでゲーム画面へ行く。容量超過時は「そのステージは見つかりませんでした」になり、作ったステージが消える。
- **D-2【低・確認済・開発用画面のみ】壊れた自作ステージ1件で読み込みが止まる。** `custom-stages.ts:8` の `migrateStageTerrain` は `terrain` が無いデータで例外を投げ、`App.tsx:22` の `getCustomStage().then` に `catch` が無いので「読み込み中…」のまま止まる。

#### クリアの記録

- `onCleared` は `useCallback` で固定（`App.tsx:36, 94`）されていて、クリア中の再描画で記録が二重に走ることは無い。「もういちど」で再クリアすると `recordClear` が再度呼ばれるが、`progress.ts` 側で既にあれば何もしない／むげんは最大値だけ持つので、二重記録の害は無い。開発時の StrictMode で effect が2回走るのは本番では起きない。

#### リスナーの後片付け

- `ResizeObserver` は3つとも `disconnect` している（`Game.tsx:123, 142, 153`）。BGM の再試行リスナーは発火時に外す（`sfx.ts:239`）。`visibilitychange` はモジュールで1回だけ。漏れは見つからなかった。

#### engine（軽め）

- `moveAnimal`／`placeAnimal` は置けないとき元の state をそのまま返し、UI の `snapped !== state` 判定と噛み合っている（`engine/board.ts:24-61`）。
- `validAnchorCells` は全マス×`canPlace` で、`canPlace` 内の `animalAt` が配置済み駒を線形探索する。最大 8 匹・6×6 程度なので問題なし。ドラッグ開始時だけ計算するよう `useMemo` されている（`Game.tsx:168-172`）。

### Positive Observations

- AGENTS.md の約束（engine と UI の分離、矩形を保持しない、絶対配置、`touch-action:none`、吸着 0.38）が、コメントで理由付きで守られている。過去の不具合（`measureInWindow` の保持）を繰り返さない書き方になっている。
- `localStorage` の失敗をすべて1か所で吸収しており、保存できない環境でも遊べる。
- むげんの生成をワーカーに出し、ワーカーが使えない・落ちたときは同期で作る逃げ道がある。次の面の先読みもある。
- 効果音は録音が読めるまで合成音で代わりに鳴らし、連打の間引きとコンプレッサで音割れを防いでいる。
- `ResizeObserver` による盤の高さの割り当てと、カード列の詰め表示の切り替えが「詰める前の高さで判断」して往復しないよう考えられている。
- 型検査はエラー 0。

### Required Changes

1. **E-1** マルチタッチ: `use-piece-drag.ts:63-87` で `pointerId` を照合する。
2. **E-2** 離した位置: `Game.tsx:202-205` を ref 基準にし、`use-piece-drag.ts:77` で pointerup の座標を渡す。
3. **N-1** 戻る操作: `router.ts:51` の `history.back()` をやめ、親画面へ `replace` で移動する（`App.tsx:59-61`、`StageSelect.tsx:30` ほか）。

### Suggestions

1. **S-1 / S-2** BGM の解錠に `pointerup`/`touchend`/`click` を足す（`sfx.ts:237`）。復帰時と `context()` で `state !== 'running'` なら `resume()`（`sfx.ts:74, 253-256`）。
2. **E-3** 追従表示を ref + `transform` で動かし、指の移動で `Game` を再描画しない（`Game.tsx:198-200, 359-360`）。
3. **A-1** 自由配置の駒をマス単位で保存（`Game.tsx:249`・`Board.tsx:186`）。
4. **W-1** むげんの失敗時に `cache.delete(n)` と再試行ボタン（`App.tsx:84`・`endless-client.ts:28, 52`）。
5. **S-3** BGM の `preload` を最初の操作まで `none`（`sfx.ts:213`）。
6. **E-4** pointercancel は元に戻す（`use-piece-drag.ts:84-87`）。
7. **N-2** `parseRoute` の `decodeURIComponent` を `try` で包み、ErrorBoundary を置く（`router.ts:18`・`main.tsx`）。
8. **A-2** 駒の辺長は `pieceSpan` に一本化（`AnimalCards.tsx:120`・`Board.tsx:79-80`・`Game.tsx:214-215`）。
9. ドロップ判定を純関数に切り出してテストを足す（Testability 参照）。
10. **D-1 / D-2** 開発用エディタの保存失敗・壊れたデータの扱い（`custom-stages.ts:8, 20`・`Editor.tsx:113`）。

### Verdict: CHANGES REQUIRED

（エンジン観点の確認は、別コンテキストの補助エージェントではなくレビュー担当自身が行った。上の指摘はすべて自分でコードを追って確かめたもので、「要実機」としたものは症状の出方が端末次第であることを示す。）
