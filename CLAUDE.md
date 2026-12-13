# 動物パズル（animal-puzzle）

条件を手がかりに、動物を盤の平地へぴったり詰めるパズル。構成と設計上の約束は AGENTS.md が正本（下で読み込む）。

## このゲームの決まりごと（Game Studios より優先）

- 公開: https://masato-masa.github.io/animal-puzzle/ （`npm run deploy` で gh-pages へ）。直したら確認を待たずに公開まで行う。持ち主は公開ページで遊んで確かめる。
- ゲーム棚（masato-masa/all-game）に載せる。タイトル・説明・絵が変わったら棚の項目も合わせる。
- パズルなので、画面の作り（ホーム・ステージ選択・ボタン・シート・素材）は ニャンドク（masato-masa/nyandoku）と masato-masa/shared-ui に合わせる。`src/ui/shared/` は shared-ui の写し（直接編集しない）。
- 規則（平地を空きなく埋める・種ごとの条件・駒の形・全面が唯一解）を変えるときは、必ず持ち主に聞く。出荷ステージの中身も同じ。
- 絵と音は今あるものを使う。コードで描いた絵や合成した音は持ち主が好まない。新しい絵が要るときは /art-bible と /asset-spec で仕様を書き、絵は ChatGPT で 1 枚のシートとして作る。
- 直したら `npm test` と `npm run build` を通し、スマホ幅（390×844 と 320×568）で見て確かめる。
- コミットは日本語で、何を変えたかが分かる一行。

@AGENTS.md

## コマンド

- `npm run dev`（5180 番）/ `npm run build` / `npm test` / `npm run typecheck` / `npm run deploy`

---

# Claude Code Game Studios -- Game Studio Agent Architecture

Indie game development managed through 49 coordinated Claude Code subagents.
Each agent owns a specific domain, enforcing separation of concerns and quality.

## Technology Stack

- **Engine**: Web（React 19 の DOM ＋ CSS。Canvas なし。アニメは motion）
- **Language**: TypeScript（strict）
- **Version Control**: Git with trunk-based development
- **Build System**: Vite 6（`npm run build` = `tsc --noEmit && vite build`）。テストは Vitest（`__tests__/`）
- **Asset Pipeline**: ChatGPT で 1 枚のシートに描いた `assets-src/*.png` を `node scripts/slice-sprites.mjs` で `src/assets/sprites/` に切り出す。音は `src/assets/`（録音・生成済み）

> **Note**: Engine-specialist agents exist for Godot, Unity, and Unreal with
> dedicated sub-specialists. Use the set matching your engine.

## Project Structure

@.claude/docs/directory-structure.md

## Engine Version Reference

<!-- ENGINE-REFERENCE-IMPORT: the line under this comment is engine-specific,
     and there is none until an engine is set. /setup-engine, the grow's record
     step and /project-settings (engine.name) write
     @docs/engine-reference/<engine>/VERSION.md here for the chosen engine. Skills
     that need the pinned version read that file on demand either way. -->


## Technical Preferences

`project.yaml` at the repo root is the primary config store — engine, specialists,
naming, platform, performance, modes. Skills resolve it via `resolve_config`
(see `.claude/docs/config-resolution.md`).

`.claude/docs/technical-preferences.md` is the **legacy fallback**, read on demand
when a key is absent from `project.yaml`. It is not imported here: before
`/setup-engine` runs it is almost entirely `[TO BE CONFIGURED]` placeholders, and
after it runs `project.yaml` holds the real values.

## Coordination Rules

@.claude/docs/coordination-rules.md

## Collaboration Protocol

**User-driven collaboration, not autonomous execution.**
Every task follows: **Question -> Options -> Decision -> Draft -> Approval**

- Agents MUST ask "May I write this to [filepath]?" before using Write/Edit tools
  (exempt: `active.md` appends, agent memory, a subagent's new file at the path
  its orchestrating skill named; see `.claude/rules/agent-memory.md`)
- Agents MUST show drafts or summaries before requesting approval
- Multi-file changes require explicit approval for the full changeset
- No commits without user instruction
- A skipped or dismissed question is not an answer: act on nothing, re-ask in
  plain text and wait
- Started outside this file's folder? Warn first: hooks, deny rules and the
  ask-first mode load only when Claude Code starts here

See `docs/COLLABORATIVE-DESIGN-PRINCIPLE.md` for full protocol and examples.

> **First session?** Say "make me a game" (`/prototype`), or run `/start` to begin
> the guided onboarding flow.

## Coding Standards

@.claude/docs/coding-standards.md

## Context Management

Read `.claude/docs/context-management.md` on demand — it is a reference, not
session context. Two of its conventions are load-bearing and cited by name
elsewhere in the repo, so they are restated here rather than lost:

- **`production/session-state/active.md` is the session checkpoint.** The file is
  the memory, not the conversation. Read it first after any compaction, crash, or
  `/clear`.
- **Helpers in `.claude/scripts/` emit observations, never verdicts.** A script
  that scores or judges will eventually contradict a mode or override it cannot
  see. (Cited by `artifact-check.sh` and `adr-dep-graph.sh`.)
