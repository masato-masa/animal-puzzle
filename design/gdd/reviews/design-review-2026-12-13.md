# Design Review: 配置と条件（placement-and-conditions.md）＋ ゲームコンセプト

- 対象: `design/gdd/placement-and-conditions.md`（主）、`design/gdd/game-concept.md`（柱・体験の照合用）
- 実施日: 2026-12-13（コード基準: commit `51fd150`、ブランチ `gamestudio-full`）
- 設定: `review_mode: full`（rigor full）・`workflow: full`・`automation: autonomous`
- Specialists consulted: **なし**。full モードは Phase 3b で専門エージェント（game-designer / systems-designer / ux-designer / qa-lead / creative-director）を並列で立てる決まりだが、このセッションにはサブエージェントを起動する手段（Agent ツール）が無かった。以下の所見はすべて単一セッションの本レビュー（lean 相当）によるもので、専門エージェントの意見を装っていない。所見の出どころは `[main-review]` と記す。専門家による再レビューは「次の手順」に入れた。
- Re-review: No — first review（`design/gdd/reviews/` に既存の記録なし。receipt check: `RECEIPT: NONE`）

> このレビューの主眼（依頼どおり）: **規則（平地を空きなく埋める・種ごとの条件・駒の形・全面唯一解）と出荷ステージの中身を変えずに**改善できる、プレイヤーから見た問題。
> 規則や出荷ステージの中身を変える必要があるものは、最後の「持ち主の承認が必要」にだけ分けて書き、黙って進める提案はしていない。

---

## Completeness: 8/8 sections present（`workflow: full` で必須の 8 節）

`bash .claude/scripts/gdd-structure-check.sh design/gdd/placement-and-conditions.md`:
```
placement-and-conditions.md PRESENT: Overview,Player Fantasy,Detailed Rules,Formulas,Edge Cases,Dependencies,Tuning Knobs,Acceptance Criteria
```
欠けている節・プレースホルダの節は無い。Player Fantasy は `[推定・要確認]` のまま（逆向き文書化の性質上、持ち主の確認待ち）。

## Dependency Graph

- ✓ `design/gdd/game-concept.md` — exists
- ✓ `design/gdd/systems-index.md` — exists
- 他の GDD への依存は宣言されていない（中心 GDD が操作・表示・むげんを暫定的に含む）。切り出し予定の `endless-mode.md` / `board-interaction.md` は未作成（宣言上の依存ではないので壊れた参照ではない）。

## Registry Values

`design/registry/entities.yaml` は空の雛形（`  - name:` の行が 0）。No registry entries or related-GDD values: values not cross-checked.
代わりに、GDD の数値を実装・実測と突き合わせた（`solverLevel` / `countRuleMoves` を 45 面に実行、`targetFor` / `milestoneAt` を計算）。食い違いは見つからなかった。文書間の食い違いとして、README.md・AGENTS.md の「全40面・4章」「タップで確定」が実装（45 面・5 章・ドラッグのみ）と合わない（Recommended 5）。

---

## 実装を読んで分かった、プレイヤーから見た事実（所見の根拠）

| # | 事実 | 根拠 |
|---|---|---|
| F1 | 「〜が必要」系（`adjacentRequired` / `flockRequired`）は、相手を**まだ置いていないだけ**でも ✗ と赤枠になる | `conditions.ts`（相手不在で false）、`AnimalCards.tsx`（未確定の点は自分の種の残りしか見ない）、`Game.tsx`（`violatingAnimals` で赤枠） |
| F2 | 位置関係・禁止系は、相手の種を置く前でも、自分の種を置き切れば ✓ になる（「置き終わるまでは ✓ を出さない」というコメントの意図と食い違う） | 同上（`every` が空集合で true） |
| F3 | 条件ごとの意味（となり＝上下左右のみ、行・列は複数マス駒の重なりで判定、「より上」は列を問わない、「間のマス」は同じ行か列に並ぶ組だけで数える）は画面のどこにも説明が無い。ヘルプは固定 7 行 | `Sheets.tsx` の `HELP_RULES` / `HELP_CONTROLS` |
| F4 | `exactDistance`（ちょうどNマス）は、相手と同じ行か列に並んでいないと必ず不成立。文言「間をちょうどNマスあける（上下左右で数える）」からは読み取りにくい | `conditions.ts` の `gapDistance`（∞） |
| F5 | 新しい種類の条件が初めて出る面でも、画面上は他の条件と同じ見た目。手がかりはステージ名（1〜14 面は条件を名前にしている）だけ | `stages.ts` の `name`、`AnimalCards.tsx` |
| F6 | 条件は持っている側のカードにだけ出る。相手側のカード（例: 「シマウマはサイのとなりに置けない」の サイ）は何も書かれず「自由な動物」に見える | `AnimalCards.tsx`（条件が無い種は何も書かない方針） |
| F7 | 全駒を置いたのにクリアにならないとき、何が残っているかの一言が無い（赤いカードを自分で探す） | `Game.tsx` |
| F8 | ヒント・1手戻しは無い。全体リセットは確認なしの 1 タップ | `Game.tsx` の `handleReset` |
| F9 | L2 以上の面は「仮に置いて矛盾を見る」推理が前提（L2=1段、L3=2段、L4=3段）。その試行錯誤を支える道具が「動かす」だけ | `solver-level.ts`、章のバー |
| F10 | 章の変わり目で盤が急に小さくなる: 19 面（7 駒）→ 20 面（4 駒・4×2）、30 面（8 駒・6×6）→ 31 面（4 駒・2×4）。推理の段は上がるが、見た目は易しくなったように見える | 実測（GDD の表） |
| F11 | クリア画面は「クリア！」と 3 つのボタンだけ。章の進み具合・章クリア・本編の最後（45 面）を区別しない。45 面では「つぎへ」が消えるだけ | `ClearOverlay.tsx`、`App.tsx` |
| F12 | むげんは 1 面目から、本編で見ていない種類の条件も出る（`blockAdjacentForbidden` 以外の全種類）。むげんのボタンは最初からホームにある | `endless.ts` の `candidateRules`、`Home.tsx` |
| F13 | むげんは詰まった面を飛ばす手段が無い。ホームの再開位置は「クリア最大＋1」なので、解けない面に戻り続ける | `App.tsx`、`progress.ts` |
| F14 | むげんの節目は 15・33・59 面。80 面前後で駒 8・L4 の上限に達し、以後は変化が無い | `targetFor` の計算 |
| F15 | 地形の呼び名が揺れている: 壁＝「草」（ヘルプ）／「茂み」（エディタ）／「草むら」（コード）、水＝「水」（ヘルプ・面名）／「水辺」（条件文）。行・列は面名がひらがな（おなじぎょう・れつ）、条件文が漢字（同じ行・列） | `Sheets.tsx`、`Editor.tsx`、`palette.ts`、`stages.ts` |

---

## Required Before Implementation

（実装済みシステムなので「次の実装に入る前に決めること・直すこと」の意味で使う。）

1. `[main-review]` **3.1「条件の表示と違反のフィードバック」に、目標とする 3 状態（確定して成立 ✓／確定して不成立 ✗／まだ決まらない ・）の定義を条件の種類ごとに書き足す**。今の GDD は現状（F1・F2）を正しく記録しているが、それを直すかどうかの設計判断が無いまま改善案 1 を実装すると、プレイヤーに見える意味が実装者の解釈で決まってしまう。案（規則は変えない・表示だけ）:
   - 禁止系・位置関係系（`adjacentForbidden` / `diagonalForbidden` / `surroundForbidden` / `minDistance` / `exactDistance` / `above`〜`differentCol` / `blockAdjacentForbidden`）: いま破っていれば ✗（置き足しで直らないので確定）。破っていなくても、自分の種か相手の種がまだ置き切れていなければ ・。両方置き切って成立なら ✓。
   - 「必要」系（`adjacentRequired` / `flockRequired`）: いま満たしていれば ✓（後から崩れうるが「今は満たしている」と見せてよい — 要判断）。満たしていなくても、相手の種（`flockRequired` は同じ種）がまだ置き切れていなければ ・。置き切って不成立なら ✗。
   - `blockAdjacentRequired`: 地形だけで決まるので、今の ✓／✗ のまま。
   - 盤の赤枠は ✗ の駒にだけ付ける。
2. `[main-review]` **斜めにしか並ばない駒と距離条件の扱い（Open Question 1）を、持ち主が A（今のまま・説明を足す）か B（規則変更）か決める**。文言の修正（改善案 3）と説明（改善案 5）の書き方がこれで変わる。B は規則変更なので下の「持ち主の承認が必要」に入れてある。

## Recommended Revisions

（規則・出荷ステージの中身を変えずにできること。プレイヤーへの効き目の大きい順。触るファイルを併記。）

1. `[main-review]` **条件の印を 3 状態にする（F1・F2）** — Required 1 の定義に沿って、カードの印と盤の赤枠を「確定した違反」だけにする。判定は UI に持たせず、engine に純粋関数（例: `conditionStatus(state, species, condition): 'ok' | 'ng' | 'pending'`）を足して両方から使う（AGENTS.md「配置可否を UI に持たない」の考え方に合わせる。`propagation.ts` の `MONOTONIC_FORBIDDING` と同じ分類を使える）。勝利判定 `isStageCleared` は変えない。
   触るファイル: `src/engine/conditions.ts`（関数の追加のみ）、`src/ui/AnimalCards.tsx`、`src/ui/Game.tsx`、`__tests__/engine.test.ts`。
2. `[main-review]` **1手もどす と、全体リセットの確認（F8・F9）** — L2 以上は「仮に置いて、矛盾したら戻す」が解き方そのもの。配置の履歴を `Game.tsx` に持って 1 手ずつ戻せるようにし、全体リセットは長押しか確認を挟む。ツール行（盤の下）に並べる約束は守る。
   触るファイル: `src/ui/Game.tsx`、`src/ui/icons.tsx`、`src/ui/styles.css`。
3. `[main-review]` **条件文の言い回しを実装の意味に合わせる（F4・F15）** — 規則は変えずに文言だけ直す。例:
   - `exactDistance`: 「○○と同じ行か列にいて、間をちょうどNマスあける」
   - `above` / `below` / `leftOf` / `rightOf`: 「○○より上の段にいる（たての位置はどこでもよい）」など、どちらの軸を問わないかを添える
   - `sameRow` / `sameCol`: 面名（ひらがな）と条件文（漢字）の表記を揃える（どちらに寄せるかは対象年齢の判断。Open Question 5）
   - `flockRequired`: 他の条件と同じ「動物の様子」の言い方に揃える（例: 「なかまのとなりにいる」）。今は「となり合わせる」とプレイヤーへの指示になっている
   - 地形の呼び名を 1 つに揃える（水／水辺、草／茂み／草むら）。ヘルプ・エディタ・条件文で同じ語にする
   触るファイル: `src/lib/condition-text.ts`、`src/ui/Sheets.tsx`（`HELP_RULES`）、`src/art/palette.ts`（`blockLabel`）、`src/ui/Editor.tsx`（ラベル）。面名（`stages.ts` の `name`）を揃える場合は下の「持ち主の承認が必要」。
4. `[main-review]` **新しい種類の条件に「あたらしい」印を付け、条件の行をタップすると詳しい説明を出す（F5）** — 出荷面の並びから「その種類が初めて出る面」を計算し（テストの「概念」の分け方と同じ）、その面のカードの条件行に小さな印を付ける。条件の行を押すと、短い図解か 2 行の説明（`conditionDetail()`）を出す。ドラッグ（カードを押してスワイプ）とぶつからないよう、印か小さな「?」を押す形にする。
   触るファイル: `src/ui/AnimalCards.tsx`、`src/lib/condition-text.ts`（説明文の追加）、新規 `src/lib/condition-intro.ts`（初登場の計算）、`src/ui/styles.css`。
5. `[main-review]` **ヘルプに「やくそくの見かた」を足し、今の面に出ている種類だけ説明する（F3）** — 「となり＝上下左右（ななめは入らない）」「まわり8マス」「2マス以上の駒は、どれか1マスが重なれば同じ行」「間のマスは、同じ行か列に並ぶところで数える。ななめにしか並ばないときは〜（Required 2 の結論）」。`HelpSheet` に今の面を渡して絞り込む。
   触るファイル: `src/ui/Sheets.tsx`、`src/ui/Game.tsx`。
6. `[main-review]` **全部置いたのにクリアでないときの一言と、原因の相手の強調（F6・F7）** — トレイが空で未クリアのとき、ヘッダー 2 行目に「やくそくが あと n つ」を出す（数字は 1 行目に置かない約束を守る）。赤いカードを押す／盤の赤い駒をつかむと、原因になっている相手の駒（例: となりのサイ）を一瞬光らせる。原因の相手を返す関数は engine に足す。
   触るファイル: `src/ui/Game.tsx`、`src/ui/Board.tsx`、`src/engine/conditions.ts`（関数の追加のみ）。
7. `[main-review]` **クリアの手応え: 章の進み具合・章クリア・本編の最後（F10・F11）** — クリア画面に「2章 4/10」の小さな進み具合、章の最後の面では「1章 クリア！ つぎは 2章 かんがえるサバンナ」、45 面（または全面クリア時）には本編を終えたことを伝える一言とむげんへの案内。章の最初の面には、その章で新しく要る考え方（例: 3章「2回 ためしに置いてみると わかる」）を 1 行だけ出し、盤が小さくなる見た目の落差（F10）を「新しい考え方の練習」として受け止めてもらう。`CHAPTERS` は読むだけで中身は変えない。
   触るファイル: `src/ui/ClearOverlay.tsx`、`src/App.tsx`、`src/ui/Game.tsx`。
8. `[main-review]` **むげんの歩調（F12・F13・F14）** — (a) 本編で見ていない種類の条件が出たら改善案 4 と同じ「あたらしい」印を出す（見たことのある種類を localStorage に記録）。(b) 「とばす」ボタンで n+1 面へ進めるようにする（クリア記録は付けない）。(c) 先読みを n+2 まで広げる。(d) 59 面以降の節目の言葉を、10 面ごとなど見た目だけの区切りで続ける（生成器は変えない）。
   触るファイル: `src/App.tsx`、`src/levels/endless-client.ts`、`src/storage/progress.ts`、`src/ui/AnimalCards.tsx`。

その他の Recommended（文書）:
9. `[main-review]` GDD 8 節の受け入れ条件「390×844 と 320×568 で見て確かめた」は人の目視で、独立に検証できない。「Playwright で 390×844 と 320×568 のスクリーンショットを撮り、カード列と盤がはみ出さない（`.cards` の下端 ≤ 画面の高さ）」のような測れる形に書き換える。
10. `[main-review]` README.md・AGENTS.md の「全40面・4章」「タップで確定」を実装に合わせる（文書のみ）。

## Specialist Disagreements

専門エージェントを起動できなかったため、意見の対立は記録できない。本レビュー内で判断が分かれうる点を挙げておく（持ち主か、後の専門家レビューで決める）:
- **「必要」系を満たしている間 ✓ を出すか ・ にするか**（Required 1）。✓ は「今は満たしている」の情報として役立つが、後で別の駒を動かすと崩れうる。・ にすると「何も分からない」時間が長くなる。
- **ヒント機能**（下の Nice-to-Have）。柱「答えは推理でたどり着ける」とぶつかるという見方と、詰まったまま離脱するよりよいという見方がある。

## Nice-to-Have

1. `[main-review]` ヒント（1回押すと「いま置いた駒のうち、正解の位置にいない駒を 1 つ」薄く示す）。`findSolution` が既にあり、規則・出荷面は変えない。柱への影響があるので、入れるかは持ち主の方針次第。触るファイル: `src/ui/Game.tsx`、`src/engine/solver.ts`（読むだけ）。
2. `[main-review]` 盤の駒をつかんでいる間、その駒に関係する条件のカード（持ち主側・相手側の両方）を軽く強調する（F6 の補助。条件の無い種のカードに文字を増やさずに済む）。触るファイル: `src/ui/AnimalCards.tsx`。
3. `[main-review]` ステージ選択のタイルを長押しすると面の名前を出す（スマホでは `title` が出ない）。触るファイル: `src/ui/StageSelect.tsx`。
4. `[main-review]` 盤の赤枠を、色だけでなく形（✗ の小さな印）でも示す（色の見分けにくい人向け）。触るファイル: `src/ui/Piece.tsx`、`src/ui/styles.css`。

## 持ち主の承認が必要（規則・出荷ステージの中身を変えるもの — 黙って進めない）

| # | 内容 | なぜ承認が要るか | 関係する所見 |
|---|---|---|---|
| A1 | 距離の条件で「斜めにしか並ばない」場合の扱いを変える（例: 斜めでも数える） | 規則の変更。出荷 45 面・むげんの唯一解が崩れる可能性がある | F4、Required 2 |
| A2 | 章の変わり目（19→20、30→31、40→41）の面を入れ替える・作り直す | 出荷ステージの中身。並べ替えは進捗の番号移行（`progress.ts`）も要る | F10 |
| A3 | 4 面・10 面・11 面で 2 つ同時に初登場している種類を、1 面 1 つに分ける | 出荷ステージの中身（テストは「概念」単位で 1 つと見なしているので、今は合格している） | F5 |
| A4 | 面名・章名の表記変更（ひらがな／漢字の統一、「4章 さいごのちょうせん」と 5 章の関係） | 出荷ステージの中身（名前もステージ定義の一部） | F15、Open Question 4・5 |
| A5 | ステージ限定ルール（StageRule）を出荷面で使う、または仕組みごと消す | 規則の追加・削除 | GDD 3.1 |
| A6 | むげんの生成器の変更（使うルールの種類、難しさの曲線、上限の引き上げ） | 同じ番号の盤がすべて変わる（出荷済みのむげんの中身が変わる） | F12、F14 |
| A7 | 種の既定の性格（`SPECIES.conditions`。エディタの面でだけ効く）の変更 | 規則の変更 | GDD 3.1 |
| A8 | ステージのロック（順番に解かないと進めない）の導入 | 規則ではないが進行の作りが変わる。今は全面が最初から開いている | — |

> 2026-12-14 持ち主の決定: A1 は規則そのまま（ヘルプで説明）、A3・A4・A5 はおすすめどおり実施、A2・A6・A7・A8 は今のまま。詳しくは production/brushup-2026-12-13.md。

## Senior Verdict [creative-director]

**取得できなかった**（creative-director をサブエージェントとして起動できないため）。以下は本レビューとしての総括で、creative-director の判断の代わりではない。

`[main-review]` 総括: 規則の作りは堅い。唯一解・飾りのルールの排除・章と思考レベルの 1 対 1 対応がテストで守られていて、柱「答えは推理で 1 つにたどり着ける」をよく支えている。弱いのは**プレイヤーへの伝え方**の側で、(1) 「まだ決まらない」と「破っている」を見分けられない表示、(2) 条件語の意味の説明不足、(3) 仮定を立てて戻る推理を支える道具（1手もどす）の不在、の 3 点が、L2 以上の面で「なぜダメなのか分からない」詰まりを生みやすい。どれも規則と出荷面に触れずに直せる。

## Scope Signal

Rough scope signal: **M**（producer should verify before sprint planning）— 主な改善は UI 中心で 1 システム（条件の表示）に集中。式の追加は engine の判定ヘルパー 2 つ程度、依存は 3〜6（engine・カード・盤・ヘルプ・クリア画面・むげん）。新しい ADR は「表示用の 3 状態判定を engine に置く」判断で 1 本あるとよい。

## Verdict: NEEDS REVISION

GDD は 8 節すべてそろっており、内容は実装と一致している。ただし Required の 2 点（表示の 3 状態の定義、斜めの距離の扱いの決定）が未決のまま改善に入ると、プレイヤーに見える意味が実装者の解釈で決まるため、文書側の追記を先に行う。

---

## 自律モードでの判断の記録

`modes.automation: autonomous` のため、質問せずに次のとおり判断した（依頼で書き込み先がこのファイルと指定されたため、`production/session-logs/decision-log.md` には書いていない）。

| 判断点 | 選択肢 | 選んだもの | 理由 |
|---|---|---|---|
| reverse-document Phase 3/4 の意図確認 | 持ち主に聞く／推定で埋める／未確認として残す | 未確認として残す（`INTENT UNKNOWN`・`[推定・要確認]`） | スキルの決まり（答えの無い意図は推定で確定させない） |
| reverse-document Phase 6 の書き込み可否 | 待つ／書いて記録 | 書いて記録 | autonomous の規定 |
| design-review Phase 3b（専門エージェント） | 立てる／省いて明記 | 省いて明記 | Agent ツールが無く起動できない。専門家の意見を装わない |
| design-review の出力先 | `[doc]-review-log.md` に追記／指定ファイル | 依頼で指定された `design-review-2026-12-13.md` | 依頼の指定を優先。下の receipt は次回の鮮度チェック用に残す |
| systems-index の状態更新 | Needs Revision／In Review／更新しない | Needs Revision | 判定が NEEDS REVISION のため（スキルの Phase 5） |

## Review log entry（次回の `/design-review` の鮮度チェック用）

> 注: スキルの鮮度チェックは `design/gdd/reviews/placement-and-conditions-review-log.md` を読む。このファイルは依頼で指定された別名なので、次回の自動チェックはこの記録を見つけない。必要なら下の節をそのファイルへ写す。

```
## Review — 2026-12-13 — Verdict: NEEDS REVISION
Review mode: full (specialists not spawned — Agent tool unavailable; effective depth lean) · Workflow: full
Scope signal: M
Specialists: none
Blocking items: 2 | Recommended: 10
Summary: 規則と唯一解の保証は堅いが、条件の印が「未確定」と「違反」を区別しない、条件語の意味の説明が無い、仮定を戻す道具が無い、の 3 点がプレイヤーの詰まりを生む。いずれも規則と出荷面を変えずに直せる。表示の 3 状態の定義と、斜めの距離の扱いの決定を先に GDD に書く。
Prior verdict resolved: First review
Findings:
- [BLOCKING] Detailed Design 3.1 条件の表示: 3 状態（✓／✗／未確定）の目標定義が無い
- [BLOCKING] Edge Cases: 斜めにしか並ばない駒と距離条件の扱いが未決（持ち主判断）
- [RECOMMENDED] 条件の表示: 「必要」系の早すぎる ✗、位置関係系の早すぎる ✓ を直す
- [RECOMMENDED] 操作: 1手もどす・全体リセットの確認
- [RECOMMENDED] 条件文: exactDistance・上下左右・地形の呼び名の言い回し
- [RECOMMENDED] 導入: 新しい種類の条件の印とタップで説明
- [RECOMMENDED] ヘルプ: 今の面の条件語の定義
- [RECOMMENDED] フィードバック: 全部置いて未クリア時の一言と原因の相手の強調
- [RECOMMENDED] クリア: 章の進み具合・章クリア・本編の最後
- [RECOMMENDED] むげん: 未見の条件の印・とばす・先読み n+2
- [RECOMMENDED] Acceptance Criteria: 目視の条件を測れる形に
- [RECOMMENDED] 文書: README・AGENTS の 40 面・4 章の食い違い
Reviewed-Content-Hash: design/gdd/placement-and-conditions.md f88e848ec64a865552a7bdb66a7ee06bde5ecb0c
Reviewed-Content-Hash: design/registry/entities.yaml dfeacb02917f751cb1dfd88cf490c7ec3d8d2d0f
Reviewed-Content-Hash: .claude/skills/design-review/SKILL.md 4dcc8b81162613c757144532f1b72708ab3ba27f
Reviewed-Content-Hash: design/gdd/game-concept.md 63fb12d0b8ce33ffaba643a821fe50e1ae928fe0
```

## 次の手順

- 推奨: GDD に Required 1・2 を追記する（Required 2 は持ち主に A／B を聞く）。
- そのあと: 改善案 1（3 状態の表示）から実装。
- 専門エージェントを使える環境で `/design-review design/gdd/placement-and-conditions.md` を再実行し、ux-designer・qa-lead・creative-director の目を通す。
