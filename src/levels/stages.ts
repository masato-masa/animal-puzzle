import type { AnimalInstance, CellTerrain, Species, Stage } from '@/engine';

let uid = 0;
const animals = (spec: Array<[Species, number]>): AnimalInstance[] => {
  const list: AnimalInstance[] = [];
  for (const [species, count] of spec) {
    for (let i = 0; i < count; i++) list.push({ instanceId: `${species}-${uid++}`, species });
  }
  return list;
};

const TERRAIN_CHARS: Record<string, CellTerrain> = { '.': 'land', '~': 'water', T: 'tree', '#': 'wall', x: 'void' };
/** 1文字1マスの見取り図から地形グリッドを作る（.=平地 ~=水ブロック T=木ブロック #=壁 x=void）。 */
const terrain = (rows: string[]): CellTerrain[][] => rows.map((row) => row.split('').map((ch) => TERRAIN_CHARS[ch] ?? 'wall'));

/**
 * 全ステージはscripts/generate-open-stages.ts(開けた土地+animalRulesで唯一解に絞る方式、
 * 2026-09-04導入)で生成され、engine/solver.tsのcountSolutionsで唯一解であることと、
 * lib/stage-difficulty.tsのgradeStage/meetsChapterBarで章ごとの合格ラインを満たすことが
 * 検証済み（__tests__/engine.test.ts の「shipped stage content」回帰テストで継続的に
 * チェックされる）。壁で通り道を1本に絞る旧方式とは異なり、幾何学的な置き方は多数
 * 存在し、唯一解への絞り込みはanimalRules(動物1種につきルール1つ)だけで行っている。
 * 1章の最初の3面(stage-1〜3)は駒数2〜3体の入門用、それ以降は駒数4〜8体。
 * 2026-11-08（AP-7）: 外しても唯一解・思考レベルが変わらない「飾りのルール」を全面から
 * 取り除いた（220 → 126 個）。ルールの無い種は「とくに条件なし」で、どこに置いてもよい。
 * 2026-11-08（AP-8）: 序盤 1〜8 面は「新しい種類のルールを 1 面に 1 つだけ」導入する順に作り直した
 * （水のとなり→となりに置けない→上下→左右→同じ行→ななめ→距離以上→ちょうどの距離）。
 * 導入するルールはその面の唯一解を支える（テストで保証）。
 * 2026-11-08（AP-9）: 9〜14 面も同じ考え方で作り直した（同じ列→ちがう行/列→となりが必要→まわり8マス→木のそば→なかまと並ぶ。
 * 駒 6,6,7,7,7,7 / ルール 2,3,3,3,3,3）。

 * 2026-11-08（AP-10）: 17〜19 面を作り直した（前は 8 駒→5→5→3 と急な下り坂）。17 面「水から離れる」・18 面「木から離れる」を 1 面 1 つ導入。
 * 駒 8,7,7 / ルール 4,4,4。
 * 2026-11-22（AP-13）: 新しい種類のルールは 14 面までに出尽くしている（15 面以降は組み合わせ）。
 * 20〜30 面・31〜39 面は章の中で「駒数＋手数×1.5＋効いている条件」の小さい順に並べ替えた（前は章の終わりが 4 駒で最も易しかった）。40 面は最終面で動かさない。
 * 2026-11-22（AP-16）: 20〜30 面・31〜39 面を、「探索の節点数（分岐）の対数＋手数×0.5」の小さい順に並べ直した（節点数は素朴な全探索で置けた手の数。20 面 84 … 29 面 63,952）。40 面は最終面で固定。
 * 2026-11-22（AP-17）: 40 面のあと（むげんの前）に 5 章（41〜45 面）を足した。むげんの生成器（endless.ts）で 80〜200 面を作り、
 * 唯一解・L4・警告なしのものから、駒 7〜8 体・ルール手数 2・使うルールの組が重ならない 5 面を選んで固定した（駒 7,7,8,8,8、効いている条件 4,4,4,5,5）。
 * 2026-12-14（A3）: 新しい種類のルールを 1 面に 1 つずつ出すため、入門の面を 3 つ足した（4 面「下」、11 面「左」、13 面「違う列」。
 * 前は 4 面が「右」と「下」、10 面が「左」と「違う行」、11 面が「となりが必要」と「違う列」を同時に出していた）。全 48 面。
 * 足した面は scripts/generate-intro-stage.ts の探索で作り、唯一解・章のバー・飾りのルールなしをテストで確かめている。
 * 同じ日（A4）: 面名・章名を条件文と同じ漢字の表記にそろえた。4 章は 5 章があるので「さいごのちょうせん」から「試練のサバンナ」へ。
 * 手動で編集した場合は、その保証が失われる点に注意。
 */
export const STAGES: Stage[] = [
  // ==== 1章 ====
  {
    id: 'stage-1',
    name: '1. サルは水のそば',
    rows: 3,
    cols: 4,
    terrain: terrain(['.###','.#~#','...#']),
    animals: animals([['zebra', 1], ['lion', 1], ['monkey', 1]]),
    animalRules: {
      monkey: { kind: 'blockAdjacentRequired', block: 'water' },
    },
  },
  {
    id: 'stage-2',
    name: '2. シマウマはサイが苦手',
    rows: 3,
    cols: 4,
    terrain: terrain(['.#..','.#..','...#']),
    animals: animals([['oxpecker', 1], ['rhino', 1], ['leopard', 1], ['zebra', 1]]),
    animalRules: {
      zebra: { kind: 'adjacentForbidden', with: 'rhino' },
    },
  },
  {
    id: 'stage-3',
    name: '3. ヒョウはゴリラの上',
    rows: 4,
    cols: 4,
    terrain: terrain(['#...','#.##','#...','##..']),
    animals: animals([['oxpecker', 1], ['crocodile', 1], ['leopard', 1], ['gorilla', 1]]),
    animalRules: {
      leopard: { kind: 'above', with: 'gorilla' },
    },
  },
  {
    id: 'stage-4',
    name: '4. ウシツツキはゴリラの下',
    rows: 3,
    cols: 4,
    terrain: terrain(['..##', '....', '.#.#']),
    animals: animals([['gorilla', 1], ['monkey', 1], ['leopard', 1], ['oxpecker', 1]]),
    animalRules: {
      oxpecker: { kind: 'below', with: 'gorilla' },
    },
  },
  {
    id: 'stage-5',
    name: '5. サルはキリンの右',
    rows: 3,
    cols: 4,
    terrain: terrain(['#...','..#.','.###']),
    animals: animals([['leopard', 1], ['monkey', 1], ['giraffe', 1], ['lion', 1]]),
    animalRules: {
      monkey: { kind: 'rightOf', with: 'giraffe' },
      lion: { kind: 'below', with: 'monkey' },
    },
  },
  {
    id: 'stage-6',
    name: '6. ワニとサルは同じ行',
    rows: 5,
    cols: 4,
    terrain: terrain(['..##','...#','.#..','.###','.###']),
    animals: animals([['rhino', 1], ['crocodile', 1], ['monkey', 1], ['squirrel', 1], ['giraffe', 1]]),
    animalRules: {
      crocodile: { kind: 'sameRow', with: 'monkey' },
    },
  },
  {
    id: 'stage-7',
    name: '7. ゴリラはヒョウのななめが苦手',
    rows: 4,
    cols: 4,
    terrain: terrain(['#...','##..','...#','.#.#']),
    animals: animals([['leopard', 1], ['gorilla', 1], ['giraffe', 1], ['squirrel', 1], ['oxpecker', 1]]),
    animalRules: {
      gorilla: { kind: 'diagonalForbidden', with: 'leopard' },
      giraffe: { kind: 'below', with: 'squirrel' },
    },
  },
  {
    id: 'stage-8',
    name: '8. サイはシマウマから離れて',
    rows: 5,
    cols: 5,
    terrain: terrain(['#####','#....','#..##','#.###','#....']),
    animals: animals([['rhino', 1], ['zebra', 1], ['leopard', 1], ['oxpecker', 1], ['crocodile', 1]]),
    animalRules: {
      rhino: { kind: 'minDistance', from: 'zebra', distance: 2 },
    },
  },
  {
    id: 'stage-9',
    name: '9. ゴリラとサルの間',
    rows: 4,
    cols: 5,
    terrain: terrain(['#..##','#.###','..###','.....']),
    animals: animals([['oxpecker', 1], ['monkey', 1], ['zebra', 1], ['lion', 1], ['gorilla', 1]]),
    animalRules: {
      gorilla: { kind: 'exactDistance', with: 'monkey', distance: 2 },
    },
  },
  {
    id: 'stage-10',
    name: '10. ゾウはサルと同じ列',
    rows: 4,
    cols: 5,
    terrain: terrain(['#...#', '#.#.#', '##..#', '.....']),
    animals: animals([['monkey', 1], ['squirrel', 1], ['zebra', 1], ['giraffe', 1], ['crocodile', 1], ['elephant', 1]]),
    animalRules: {
      elephant: { kind: 'sameCol', with: 'monkey' },
      monkey: { kind: 'adjacentForbidden', with: 'zebra' },
    },
  },
  {
    id: 'stage-11',
    name: '11. キリンはゾウの左',
    rows: 4,
    cols: 5,
    terrain: terrain(['..#.#', '.##.#', '.#...', '....#']),
    animals: animals([['monkey', 1], ['zebra', 1], ['lion', 1], ['crocodile', 1], ['elephant', 1], ['giraffe', 1]]),
    animalRules: {
      giraffe: { kind: 'leftOf', with: 'elephant' },
      lion: { kind: 'sameRow', with: 'zebra' },
    },
  },
  // ==== 2章 ====
  {
    id: 'stage-12',
    name: '12. リスはキリンと違う行',
    rows: 4,
    cols: 4,
    terrain: terrain(['....', '.#..', '.#.#', '.#..']),
    animals: animals([['giraffe', 1], ['monkey', 1], ['squirrel', 1], ['lion', 1], ['gorilla', 1], ['crocodile', 1]]),
    animalRules: {
      lion: { kind: 'leftOf', with: 'crocodile' },
      monkey: { kind: 'sameCol', with: 'crocodile' },
      squirrel: { kind: 'differentRow', with: 'giraffe' },
    },
  },
  {
    id: 'stage-13',
    name: '13. シマウマはサイと違う列',
    rows: 5,
    cols: 4,
    terrain: terrain(['....', '....', '..#.', '##..', '#..#']),
    animals: animals([['squirrel', 1], ['elephant', 1], ['rhino', 1], ['zebra', 1], ['giraffe', 1], ['lion', 1]]),
    animalRules: {
      zebra: { kind: 'differentCol', with: 'rhino' },
      squirrel: { kind: 'below', with: 'giraffe' },
      elephant: { kind: 'minDistance', from: 'giraffe', distance: 2 },
    },
  },
  {
    id: 'stage-14',
    name: '14. サイはシマウマのとなり',
    rows: 5,
    cols: 4,
    terrain: terrain(['....', '.#..', '#...', '.#..', '...#']),
    animals: animals([['squirrel', 1], ['zebra', 1], ['oxpecker', 1], ['gorilla', 1], ['crocodile', 1], ['lion', 1], ['rhino', 1]]),
    animalRules: {
      rhino: { kind: 'adjacentRequired', with: 'zebra' },
      oxpecker: { kind: 'sameRow', with: 'gorilla' },
      lion: { kind: 'differentCol', with: 'zebra' },
    },
  },
  {
    id: 'stage-15',
    name: '15. ヒョウはサイのまわりにいない',
    rows: 5,
    cols: 4,
    terrain: terrain(['..#.', '.#..', '....', '...#', '##..']),
    animals: animals([['rhino', 1], ['leopard', 1], ['giraffe', 1], ['monkey', 1], ['squirrel', 1], ['oxpecker', 1], ['elephant', 1]]),
    animalRules: {
      leopard: { kind: 'surroundForbidden', with: 'rhino' },
      monkey: { kind: 'differentRow', with: 'leopard' },
      squirrel: { kind: 'minDistance', from: 'rhino', distance: 2 },
    },
  },
  {
    id: 'stage-16',
    name: '16. ワニは木のそば',
    rows: 4,
    cols: 5,
    terrain: terrain(['.....', '..#..', '..#..', '..T.#']),
    animals: animals([['crocodile', 1], ['gorilla', 1], ['oxpecker', 1], ['lion', 1], ['zebra', 1], ['rhino', 1], ['squirrel', 1]]),
    animalRules: {
      oxpecker: { kind: 'sameRow', with: 'gorilla' },
      crocodile: { kind: 'blockAdjacentRequired', block: 'tree' },
      gorilla: { kind: 'minDistance', from: 'zebra', distance: 3 },
    },
  },
  {
    id: 'stage-17',
    name: '17. サルは2匹で寄り添う',
    rows: 5,
    cols: 4,
    terrain: terrain(['##.#', '##..', '#.#.', '#...', '..#.']),
    animals: animals([['monkey', 2], ['oxpecker', 1], ['lion', 1], ['zebra', 1], ['leopard', 1], ['crocodile', 1]]),
    animalRules: {
      monkey: { kind: 'flockRequired' },
      zebra: { kind: 'adjacentForbidden', with: 'monkey' },
      lion: { kind: 'leftOf', with: 'zebra' },
    },
  },
  {
    id: 'stage-18',
    name: '18. 8匹の仲間たち',
    rows: 5,
    cols: 6,
    terrain: terrain(['#...T#', '..#..#', '...#..', '#.###.', '#.###~']),
    animals: animals([
      ['lion', 1],
      ['crocodile', 1],
      ['squirrel', 1],
      ['giraffe', 1],
      ['oxpecker', 1],
      ['zebra', 1],
      ['gorilla', 1],
      ['monkey', 1],
    ]),
    animalRules: {
      squirrel: { kind: 'sameCol', with: 'gorilla' },
      oxpecker: { kind: 'surroundForbidden', with: 'lion' },
      gorilla: { kind: 'adjacentForbidden', with: 'oxpecker' },
      crocodile: { kind: 'minDistance', from: 'gorilla', distance: 3 },
    },
  },
  {
    id: 'stage-19',
    name: '19. 森のシマウマ',
    rows: 5,
    cols: 5,
    terrain: terrain(['.....', '..##.', '.##..', '...##', '#T.##']),
    animals: animals([
      ['giraffe', 1],
      ['leopard', 1],
      ['squirrel', 1],
      ['gorilla', 1],
      ['monkey', 1],
      ['lion', 1],
      ['zebra', 1],
      ['oxpecker', 1],
    ]),
    animalRules: {
      giraffe: { kind: 'exactDistance', with: 'leopard', distance: 3 },
      leopard: { kind: 'sameCol', with: 'zebra' },
      lion: { kind: 'differentRow', with: 'squirrel' },
      oxpecker: { kind: 'minDistance', from: 'gorilla', distance: 3 },
    },
  },
  {
    id: 'stage-20',
    name: '20. 水から離れたいシマウマ',
    rows: 5,
    cols: 4,
    terrain: terrain(['.~..', '....', '....', '....', '.##.']),
    animals: animals([['crocodile', 1], ['elephant', 1], ['oxpecker', 1], ['zebra', 1], ['leopard', 1], ['squirrel', 1], ['gorilla', 1], ['monkey', 1]]),
    animalRules: {
      gorilla: { kind: 'minDistance', from: 'elephant', distance: 3 },
      squirrel: { kind: 'exactDistance', with: 'gorilla', distance: 1 },
      elephant: { kind: 'below', with: 'oxpecker' },
      zebra: { kind: 'blockAdjacentForbidden', block: 'water' },
    },
  },
  {
    id: 'stage-21',
    name: '21. 木から離れたいライオン',
    rows: 5,
    cols: 5,
    terrain: terrain(['T....', '#.#..', '###.#', '##...', '#..##']),
    animals: animals([['oxpecker', 1], ['gorilla', 1], ['lion', 1], ['giraffe', 1], ['squirrel', 1], ['leopard', 1], ['monkey', 1]]),
    animalRules: {
      leopard: { kind: 'minDistance', from: 'lion', distance: 3 },
      lion: { kind: 'blockAdjacentForbidden', block: 'tree' },
      oxpecker: { kind: 'surroundForbidden', with: 'giraffe' },
      monkey: { kind: 'exactDistance', with: 'giraffe', distance: 2 },
    },
  },
  {
    id: 'stage-22',
    name: '22. 7匹の知恵比べ',
    rows: 5,
    cols: 4,
    terrain: terrain(['...#', '.###', '.##.', '....', '...#']),
    animals: animals([['crocodile', 1], ['oxpecker', 1], ['elephant', 1], ['leopard', 1], ['squirrel', 1], ['monkey', 1], ['zebra', 1]]),
    animalRules: {
      oxpecker: { kind: 'below', with: 'crocodile' },
      squirrel: { kind: 'minDistance', from: 'leopard', distance: 3 },
      elephant: { kind: 'adjacentForbidden', with: 'leopard' },
      crocodile: { kind: 'rightOf', with: 'elephant' },
    },
  },
  // ==== 3章 ====
  {
    id: 'stage-23',
    name: '23. 最初の挑戦',
    rows: 4,
    cols: 2,
    terrain: terrain(['.#', '.#', '.#', '..']),
    animals: animals([['squirrel', 1], ['oxpecker', 1], ['leopard', 1], ['monkey', 1]]),
    animalRules: {
      squirrel: { kind: 'adjacentForbidden', with: 'leopard' },
      oxpecker: { kind: 'rightOf', with: 'monkey' },
      monkey: { kind: 'diagonalForbidden', with: 'oxpecker' },
    },
  },
  {
    id: 'stage-24',
    name: '24. 4匹の謎',
    rows: 5,
    cols: 2,
    terrain: terrain(['#.', '#.', '..', '.#', '.#']),
    animals: animals([['lion', 1], ['oxpecker', 1], ['squirrel', 1], ['giraffe', 1]]),
    animalRules: {
      oxpecker: { kind: 'sameRow', with: 'giraffe' },
      lion: { kind: 'above', with: 'squirrel' },
    },
  },
  {
    id: 'stage-25',
    name: '25. キリンとライオン',
    rows: 3,
    cols: 4,
    terrain: terrain(['###.', '.##.', '....']),
    animals: animals([['giraffe', 1], ['lion', 1], ['oxpecker', 1], ['monkey', 1], ['squirrel', 1]]),
    animalRules: {
      oxpecker: { kind: 'minDistance', from: 'giraffe', distance: 2 },
      giraffe: { kind: 'leftOf', with: 'squirrel' },
      squirrel: { kind: 'sameRow', with: 'lion' },
      lion: { kind: 'diagonalForbidden', with: 'monkey' },
    },
  },
  {
    id: 'stage-26',
    name: '26. ななめの秘密',
    rows: 5,
    cols: 4,
    terrain: terrain(['..##', '..##', '#.#.', '#...', '###.']),
    animals: animals([['zebra', 1], ['giraffe', 1], ['leopard', 1], ['lion', 1], ['oxpecker', 1], ['squirrel', 1]]),
    animalRules: {
      leopard: { kind: 'exactDistance', with: 'squirrel', distance: 1 },
      giraffe: { kind: 'above', with: 'squirrel' },
      zebra: { kind: 'leftOf', with: 'squirrel' },
    },
  },
  {
    id: 'stage-27',
    name: '27. シマウマの列',
    rows: 5,
    cols: 3,
    terrain: terrain(['##.', '##.', '...', '##.', '##.']),
    animals: animals([['zebra', 1], ['oxpecker', 1], ['monkey', 1], ['squirrel', 1], ['giraffe', 1]]),
    animalRules: {
      giraffe: { kind: 'minDistance', from: 'squirrel', distance: 3 },
      monkey: { kind: 'above', with: 'zebra' },
      oxpecker: { kind: 'diagonalForbidden', with: 'zebra' },
    },
  },
  {
    id: 'stage-28',
    name: '28. サイとサル',
    rows: 4,
    cols: 5,
    terrain: terrain(['###..', '..##.', '..#..', '~....']),
    animals: animals([['squirrel', 1], ['elephant', 1], ['oxpecker', 1], ['rhino', 1], ['crocodile', 1], ['monkey', 1]]),
    animalRules: {
      squirrel: { kind: 'below', with: 'rhino' },
      rhino: { kind: 'minDistance', from: 'monkey', distance: 3 },
    },
  },
  {
    id: 'stage-29',
    name: '29. ライオンとゾウ',
    rows: 5,
    cols: 4,
    terrain: terrain(['..#.', '....', '.#..', '.###', '.~##']),
    animals: animals([['monkey', 1], ['squirrel', 1], ['lion', 1], ['elephant', 1], ['leopard', 1], ['crocodile', 1]]),
    animalRules: {
      squirrel: { kind: 'adjacentForbidden', with: 'elephant' },
      lion: { kind: 'rightOf', with: 'elephant' },
    },
  },
  {
    id: 'stage-30',
    name: '30. サルとキリンの推理',
    rows: 4,
    cols: 5,
    terrain: terrain(['#....', '~..#.', '#.##.', '#.###']),
    animals: animals([['monkey', 1], ['giraffe', 1], ['crocodile', 1], ['oxpecker', 1], ['lion', 1], ['leopard', 1]]),
    animalRules: {
      leopard: { kind: 'sameCol', with: 'crocodile' },
      crocodile: { kind: 'exactDistance', with: 'giraffe', distance: 1 },
      lion: { kind: 'diagonalForbidden', with: 'crocodile' },
      monkey: { kind: 'above', with: 'oxpecker' },
    },
  },
  {
    id: 'stage-31',
    name: '31. ゾウとワニ',
    rows: 4,
    cols: 4,
    terrain: terrain(['.#..', '.#.~', '....', '..##']),
    animals: animals([['crocodile', 1], ['oxpecker', 1], ['squirrel', 1], ['leopard', 1], ['monkey', 1], ['elephant', 1]]),
    animalRules: {
      elephant: { kind: 'surroundForbidden', with: 'crocodile' },
      oxpecker: { kind: 'adjacentRequired', with: 'squirrel' },
      monkey: { kind: 'above', with: 'elephant' },
      squirrel: { kind: 'exactDistance', with: 'elephant', distance: 1 },
    },
  },
  {
    id: 'stage-32',
    name: '32. サイとゾウの試練',
    rows: 6,
    cols: 5,
    terrain: terrain(['#...#', '###..', '.##.#', '.#..#', '....#', '#~#.#']),
    animals: animals([
      ['oxpecker', 1],
      ['squirrel', 1],
      ['giraffe', 1],
      ['lion', 1],
      ['crocodile', 1],
      ['elephant', 1],
      ['zebra', 1],
      ['monkey', 1],
    ]),
    animalRules: {
      zebra: { kind: 'diagonalForbidden', with: 'lion' },
      giraffe: { kind: 'minDistance', from: 'zebra', distance: 3 },
      squirrel: { kind: 'rightOf', with: 'giraffe' },
      monkey: { kind: 'diagonalForbidden', with: 'elephant' },
    },
  },
  {
    id: 'stage-33',
    name: '33. 木と草の知恵比べ',
    rows: 6,
    cols: 6,
    terrain: terrain(['#..###', '~#....', '....#.', '..##..', '#T##..', '#####.']),
    animals: animals([
      ['oxpecker', 1],
      ['giraffe', 1],
      ['gorilla', 1],
      ['monkey', 1],
      ['zebra', 1],
      ['leopard', 1],
      ['crocodile', 1],
      ['rhino', 1],
    ]),
    animalRules: {
      gorilla: { kind: 'minDistance', from: 'zebra', distance: 3 },
      rhino: { kind: 'blockAdjacentRequired', block: 'tree' },
      monkey: { kind: 'exactDistance', with: 'zebra', distance: 1 },
      giraffe: { kind: 'differentRow', with: 'gorilla' },
    },
  },
  // ==== 4章 ====
  {
    id: 'stage-34',
    name: '34. キリンとワニの一直線',
    rows: 2,
    cols: 4,
    terrain: terrain(['.~.#', '....']),
    animals: animals([['giraffe', 1], ['crocodile', 1], ['oxpecker', 1], ['squirrel', 1]]),
    animalRules: {
      squirrel: { kind: 'leftOf', with: 'oxpecker' },
      giraffe: { kind: 'adjacentRequired', with: 'crocodile' },
      crocodile: { kind: 'rightOf', with: 'giraffe' },
    },
  },
  {
    id: 'stage-35',
    name: '35. 3つの水辺',
    rows: 3,
    cols: 3,
    terrain: terrain(['...', '.~#', '...']),
    animals: animals([['monkey', 1], ['oxpecker', 1], ['zebra', 1], ['squirrel', 1], ['crocodile', 1]]),
    animalRules: {
      crocodile: { kind: 'exactDistance', with: 'squirrel', distance: 1 },
      monkey: { kind: 'adjacentRequired', with: 'zebra' },
      squirrel: { kind: 'above', with: 'crocodile' },
    },
  },
  {
    id: 'stage-36',
    name: '36. ワニとヒョウの約束',
    rows: 3,
    cols: 4,
    terrain: terrain(['..##', '.#~.', '....']),
    animals: animals([['crocodile', 1], ['leopard', 1], ['monkey', 1], ['oxpecker', 1], ['zebra', 1]]),
    animalRules: {
      monkey: { kind: 'above', with: 'zebra' },
      zebra: { kind: 'minDistance', from: 'monkey', distance: 3 },
      leopard: { kind: 'adjacentRequired', with: 'crocodile' },
      oxpecker: { kind: 'differentCol', with: 'zebra' },
    },
  },
  {
    id: 'stage-37',
    name: '37. 水辺のライオン',
    rows: 4,
    cols: 5,
    terrain: terrain(['..###', '#.##.', '~....', '#.###']),
    animals: animals([['lion', 1], ['monkey', 1], ['zebra', 1], ['crocodile', 1], ['leopard', 1]]),
    animalRules: {
      lion: { kind: 'minDistance', from: 'crocodile', distance: 3 },
      monkey: { kind: 'above', with: 'leopard' },
    },
  },
  {
    id: 'stage-38',
    name: '38. 水辺のヒョウとキリン',
    rows: 5,
    cols: 5,
    terrain: terrain(['##..#', '##.##', '.....', '##~#.', '####.']),
    animals: animals([['leopard', 1], ['giraffe', 1], ['monkey', 1], ['zebra', 1], ['crocodile', 1], ['oxpecker', 1]]),
    animalRules: {
      oxpecker: { kind: 'minDistance', from: 'leopard', distance: 2 },
      zebra: { kind: 'rightOf', with: 'monkey' },
      crocodile: { kind: 'adjacentForbidden', with: 'zebra' },
      monkey: { kind: 'minDistance', from: 'oxpecker', distance: 2 },
    },
  },
  {
    id: 'stage-39',
    name: '39. サイなきサバンナ',
    rows: 5,
    cols: 4,
    terrain: terrain(['...#', '.#.#', '.#..', '###.', '###.']),
    animals: animals([['lion', 1], ['zebra', 1], ['squirrel', 1], ['giraffe', 1], ['leopard', 1], ['monkey', 1]]),
    animalRules: {
      zebra: { kind: 'below', with: 'monkey' },
      leopard: { kind: 'minDistance', from: 'squirrel', distance: 2 },
      giraffe: { kind: 'above', with: 'lion' },
      monkey: { kind: 'adjacentForbidden', with: 'squirrel' },
    },
  },
  {
    id: 'stage-40',
    name: '40. シマウマとキリンの決着',
    rows: 5,
    cols: 4,
    terrain: terrain(['.###', '.#..', '....', '###.', '###.']),
    animals: animals([['zebra', 1], ['lion', 1], ['oxpecker', 1], ['giraffe', 1], ['monkey', 1], ['leopard', 1]]),
    animalRules: {
      leopard: { kind: 'sameCol', with: 'giraffe' },
      zebra: { kind: 'sameRow', with: 'giraffe' },
      oxpecker: { kind: 'exactDistance', with: 'lion', distance: 1 },
      monkey: { kind: 'rightOf', with: 'zebra' },
    },
  },
  {
    id: 'stage-41',
    name: '41. ライオンとキリンの絆',
    rows: 4,
    cols: 5,
    terrain: terrain(['..#..', '#...#', '#.###', '#.###']),
    animals: animals([['oxpecker', 1], ['giraffe', 1], ['squirrel', 1], ['zebra', 1], ['monkey', 1], ['lion', 1]]),
    animalRules: {
      zebra: { kind: 'differentRow', with: 'monkey' },
      monkey: { kind: 'minDistance', from: 'lion', distance: 3 },
      giraffe: { kind: 'rightOf', with: 'lion' },
      oxpecker: { kind: 'below', with: 'squirrel' },
      lion: { kind: 'below', with: 'giraffe' },
    },
  },
  {
    id: 'stage-42',
    name: '42. サイとゴリラの大試練',
    rows: 7,
    cols: 5,
    terrain: terrain(['..#.#', '..#..', '#....', '###.#', '##~.T', '....#', '##.##']),
    animals: animals([
      ['leopard', 1],
      ['gorilla', 1],
      ['lion', 1],
      ['zebra', 1],
      ['crocodile', 1],
      ['oxpecker', 1],
      ['rhino', 1],
      ['squirrel', 1],
    ]),
    animalRules: {
      gorilla: { kind: 'leftOf', with: 'rhino' },
      lion: { kind: 'sameRow', with: 'squirrel' },
      crocodile: { kind: 'adjacentRequired', with: 'gorilla' },
    },
  },
  {
    id: 'stage-43',
    name: '43. 限界への挑戦',
    rows: 5,
    cols: 5,
    terrain: terrain(['###.#', '~...#', '...##', '.#...', '.####']),
    animals: animals([['elephant', 1], ['monkey', 1], ['oxpecker', 1], ['crocodile', 1], ['giraffe', 1], ['lion', 1]]),
    animalRules: {
      lion: { kind: 'adjacentRequired', with: 'oxpecker' },
      crocodile: { kind: 'rightOf', with: 'monkey' },
      monkey: { kind: 'below', with: 'oxpecker' },
    },
  },
  // ==== 5章 ====
  {
    id: 'stage-44',
    name: '44. かくれんぼの島',
    rows: 4,
    cols: 5,
    terrain: terrain(['....#', '.....', '.....', '..##.']),
    animals: animals([['elephant', 2], ['monkey', 2], ['squirrel', 1], ['gorilla', 1], ['zebra', 1]]),
    animalRules: {"zebra":{"kind":"below","with":"gorilla"},"gorilla":{"kind":"surroundForbidden","with":"squirrel"},"elephant":{"kind":"flockRequired"},"monkey":{"kind":"surroundForbidden","with":"squirrel"}},
  },
  {
    id: 'stage-45',
    name: '45. 並んだ足跡',
    rows: 3,
    cols: 6,
    terrain: terrain(['..#...', '......', '.#.#..']),
    animals: animals([['giraffe', 1], ['lion', 1], ['gorilla', 1], ['squirrel', 1], ['zebra', 1], ['leopard', 2]]),
    animalRules: {"zebra":{"kind":"differentRow","with":"giraffe"},"giraffe":{"kind":"adjacentRequired","with":"zebra"},"squirrel":{"kind":"below","with":"giraffe"},"lion":{"kind":"adjacentForbidden","with":"leopard"}},
  },
  {
    id: 'stage-46',
    name: '46. 見晴らしの台',
    rows: 4,
    cols: 6,
    terrain: terrain(['......', '#.....', '...#..', '......']),
    animals: animals([['oxpecker', 1], ['elephant', 2], ['giraffe', 1], ['squirrel', 1], ['rhino', 2], ['crocodile', 1]]),
    animalRules: {"giraffe":{"kind":"surroundForbidden","with":"squirrel"},"elephant":{"kind":"adjacentRequired","with":"rhino"},"squirrel":{"kind":"adjacentRequired","with":"rhino"},"rhino":{"kind":"rightOf","with":"crocodile"}},
  },
  {
    id: 'stage-47',
    name: '47. 入り組んだ小道',
    rows: 5,
    cols: 5,
    terrain: terrain(['.#...', '.....', '##.##', '#....', '.....']),
    animals: animals([['monkey', 2], ['giraffe', 1], ['elephant', 2], ['zebra', 1], ['gorilla', 1], ['oxpecker', 1]]),
    animalRules: {"oxpecker":{"kind":"adjacentForbidden","with":"gorilla"},"zebra":{"kind":"above","with":"gorilla"},"elephant":{"kind":"surroundForbidden","with":"zebra"},"giraffe":{"kind":"leftOf","with":"elephant"},"monkey":{"kind":"surroundForbidden","with":"giraffe"}},
  },
  {
    id: 'stage-48',
    name: '48. 夕焼けの決着',
    rows: 5,
    cols: 5,
    terrain: terrain(['...##', '.....', '#....', '...#.', '..#..']),
    animals: animals([['leopard', 2], ['oxpecker', 1], ['elephant', 1], ['monkey', 1], ['rhino', 2], ['lion', 1]]),
    animalRules: {"oxpecker":{"kind":"minDistance","from":"lion","distance":2},"leopard":{"kind":"differentCol","with":"rhino"},"rhino":{"kind":"surroundForbidden","with":"elephant"},"lion":{"kind":"below","with":"elephant"},"elephant":{"kind":"adjacentForbidden","with":"lion"}},
  },
];

const stageIdsFrom = (fromId: string, toId: string): string[] => {
  const from = STAGES.findIndex((s) => s.id === fromId);
  const to = STAGES.findIndex((s) => s.id === toId);
  return STAGES.slice(from, to + 1).map((s) => s.id);
};

export const CHAPTERS: { id: string; name: string; stageIds: string[] }[] = [
  { id: 'savanna-basics', name: '1章 サバンナの基本', stageIds: stageIdsFrom('stage-1', 'stage-11') },
  { id: 'savanna-thinking', name: '2章 考えるサバンナ', stageIds: stageIdsFrom('stage-12', 'stage-22') },
  { id: 'wisdom-challenge', name: '3章 知恵比べ', stageIds: stageIdsFrom('stage-23', 'stage-33') },
  { id: 'final-challenge', name: '4章 試練のサバンナ', stageIds: stageIdsFrom('stage-34', 'stage-43') },
  { id: 'afterglow', name: '5章 夕焼けの旅', stageIds: stageIdsFrom('stage-44', 'stage-48') },
];

export const getStage = (id: string): Stage | undefined => STAGES.find((s) => s.id === id);

export const getStageIndex = (id: string): number => STAGES.findIndex((s) => s.id === id);

export const getNextStage = (id: string): Stage | undefined => {
  const index = getStageIndex(id);
  return index === -1 ? undefined : STAGES[index + 1];
};
