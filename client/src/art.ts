// Pixel art defined as text grids so it is easy to tweak without an image editor.
// Each character maps to a colour in the sprite's palette; "." is transparent.
// Replace these with Aseprite sprite sheets later (see README).

export interface PixelSprite {
  grid: string[];
  palette: Record<string, string>;
}

const OUTLINE = "#1a0f14";

// Marker colours for players 1-4 (shown under each hero's feet).
export const PLAYER_COATS = [
  ["#3b7dd8", "#24508f"],
  ["#d84b3b", "#8f2a24"],
  ["#3bd87a", "#248f4c"],
  ["#c93bd8", "#7d248f"],
];

// Hero sprites, drawn in the style of the reference pictures (chibi, big heads, bold outline).
export const HERO_SPRITES: Record<string, PixelSprite> = {
  superman: {
    grid: [
      "...kkkkkkk......",
      "..khhhHHhhk.....",
      ".khhhhhhhhhk....",
      ".khhssshhhhk....",
      ".kssssssshhk....",
      ".ksesssesshk....",
      ".kssssssssk.....",
      ".kSssmmsssk.....",
      "..kSssssskk.....",
      ".kRrbbbbbrRk....",
      "kRkbrbybrbkRk...",
      "kRkbbrrrbbkRRk..",
      "ksbbbbbbbbbsRk..",
      ".kyyoyyyyykRRk..",
      ".kbbbkkbbbkRRRk.",
      ".kbbk..kbbkkkk..",
      ".krrk..krrk.....",
      ".kkkk..kkkk.....",
    ],
    palette: {
      k: OUTLINE,
      h: "#262626",
      H: "#4a4a4a",
      s: "#eba57a",
      S: "#d98d64",
      e: "#1a0f14",
      m: "#7a2a1a",
      b: "#2f6fd6",
      r: "#d42020",
      R: "#9a1414",
      y: "#ffd400",
      o: "#f0a020",
    },
  },
  isekai: {
    grid: [
      "..k.k..k.k......",
      ".kykykkykyk.....",
      ".kyyyyyyyyyk....",
      "kyyyYyyyyYyyk...",
      ".kyysssssyyk....",
      ".kysgsssgsyk....",
      "..ksssssssk.....",
      "..kkSsssSkk.....",
      ".kCwwwowwwCk....",
      "kCCwwwowwwCCk...",
      "kCswwwwwwwsCCk..",
      "kCkWwwwwwWkCCk..",
      ".kkdooooodkCCCk.",
      "..kdddkdddkCCk..",
      "..kddk.kddkkk...",
      "..knnk.knnk.....",
      "..knnk.knnk.....",
      "..kkkk.kkkk.....",
    ],
    palette: {
      k: OUTLINE,
      y: "#f5d36b",
      Y: "#c8961e",
      s: "#f6c9a0",
      S: "#e0a982",
      g: "#2fa34f",
      w: "#f2f2f2",
      W: "#b9c0cc",
      o: "#d9a53a",
      C: "#2a4ea8",
      d: "#2a2a3a",
      n: "#6b4226",
    },
  },
  simo: {
    grid: [
      ".....kkkkk......",
      "....kwwwwwk.....",
      "...kwwwGwwwk....",
      "..kwwwGGGwwwk...",
      "..kwwkkkkkwwk...",
      "..kwkmemmemkwk..",
      "..kwkmmmmmmkwk..",
      "..kwWkMMMMkWwk..",
      ".kwwwWkkkkWwwwk.",
      "kwwwwwwwwwwwwWk.",
      "kwWwwwwwwwwwwWk.",
      "kwwwwwwwwwwwwWk.",
      ".kwwwWwwwwWwwk..",
      ".kwwwwwwwwwwwk..",
      "..kGwwwkwwwGk...",
      "..kddk...kddk...",
      "..kwwk...kwwk...",
      "..kkkk...kkkk...",
    ],
    palette: {
      k: OUTLINE,
      w: "#f4f6f8",
      W: "#c9d1d9",
      G: "#8f9aa6",
      m: "#5a6b3a",
      M: "#3e4a28",
      e: "#1a0f14",
      d: "#1f2440",
    },
  },
  killua: {
    grid: [
      "...k.k.kk.k.....",
      "..kwkwkwwkwk....",
      ".kwwwwwwwwwwk...",
      "kwwWwwwwwwWwwk..",
      ".kwwwwwwwwwwk...",
      ".kwWsssssWwk....",
      "..ksesssesk.....",
      "..ksssssssk.....",
      "...kssnssk......",
      "..knttnttnk.....",
      ".knntttttnnk....",
      ".ksntttttnsk....",
      "..kTtttttTk.....",
      "..kppppppk......",
      "..kppkkppk......",
      "..ksk..ksk......",
      "..khPk.khPk.....",
      "..kkkk.kkkk.....",
    ],
    palette: {
      k: OUTLINE,
      w: "#f0f0f5",
      W: "#b8b8c8",
      s: "#f6d2b0",
      e: "#4a5a8a",
      n: "#1f2a5a",
      t: "#f4f4f4",
      T: "#cfd3dc",
      p: "#6a6a9a",
      h: "#ffffff",
      P: "#7a4a8a",
    },
  },
  howl: {
    grid: [
      ".......k........",
      "......kyk.k.....",
      "...kkkyykkyk....",
      "..kyyyyyyyyyk...",
      ".kyyyYyyyYyyyk..",
      ".kyYsssssssYyk..",
      ".kyseesssseesyk.",
      ".kysbsssssbsyk..",
      "..kkssssssskk...",
      ".kcvkwwwwwkvck..",
      "kcvckwwdwwkcvck.",
      "kvcvckwwwkcvcvk.",
      "kcvcvkddddkvcvck",
      ".kkkkkddddkkkkk.",
      ".....kddkdk.....",
      ".....kddkdk.....",
      ".....kkkkkk.....",
      "................",
    ],
    palette: {
      k: OUTLINE,
      y: "#f7dc7a",
      Y: "#d9b44a",
      s: "#fbe0d0",
      b: "#f2a0a0",
      e: "#1a0f14",
      w: "#ffffff",
      d: "#222222",
      c: "#f4a6c4",
      v: "#b4a0dc",
    },
  },
  ricardo: {
    grid: [
      "....kkkkkk......",
      "...khhhhhhk.....",
      "..khhhhhhhhk....",
      "..khhssssshk....",
      "..ksesssesk.....",
      "..ksssssssk.....",
      "...kSsssSk......",
      "..kkssssskk.....",
      ".kRrksssskrRk...",
      ".krrkSsSskrrk...",
      ".kRrksssskrRk...",
      "..kkkSsSskkk....",
      "...kwwwwwk......",
      "...knnnnnk......",
      "...knnknnk......",
      "...ksk.ksk......",
      "...kbk.kbk......",
      "...kkk.kkk......",
    ],
    palette: {
      k: OUTLINE,
      h: "#2a1a14",
      s: "#c98a5a",
      S: "#a86c42",
      e: "#1a0f14",
      r: "#d42020",
      R: "#8a1010",
      n: "#1f2a6a",
      w: "#f4f4f4",
      b: "#222222",
    },
  },
  saitama: {
    grid: [
      "...kkkkkkkkk....",
      "..kssssssssSk...",
      "..kssssssssSk...",
      "..kssesssessk...",
      "..ksssssssssk...",
      "..ksssmmmsssk...",
      "...ksssssssk....",
      ".kwyyyyyyyyywk..",
      ".kwyyyyyyyyywk..",
      ".kwyybbbbbyywk..",
      ".kwryyyyyyyrwk..",
      ".kwwyyyyyyywwk..",
      "...kyyyk.kyyyk..",
      "...kyyyk.kyyyk..",
      "...krrrk.krrrk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, s: "#f2c49a", S: "#d9a479", e: "#1a0f14", m: "#a0604a", y: "#ffd21f", b: "#2a2a2a", r: "#d42020", w: "#f4f4f4" },
  },
  healer: {
    grid: [
      "...kkkkkkkkk....",
      "..krrrrrrrrrk...",
      "..khhhhhhhhhk...",
      "..khssssssshk...",
      "..khsessseshk...",
      "..kddsssssddk...",
      "...kdddwdddk....",
      ".krgwwdddwwgrk..",
      ".krgwwwywwwgrk..",
      ".krgwwyyywwgrk..",
      ".ksgwwwowwwgsk..",
      ".krrrrrrrrrrrk..",
      "...knnnk.knnnk..",
      "...knnnk.knnnk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, r: "#e2302e", h: "#b06d28", d: "#7a3a1c", s: "#f5d3b0", e: "#1a0f14", w: "#ffffff", g: "#ddd6d0", y: "#ffd54a", o: "#ef9550", n: "#3f3536" },
  },
  deku: {
    grid: [
      "..k.kkkkk.k.....",
      "..kGkGGGGkGk....",
      "..kGGGGGGGGGk...",
      "..kGsssssssGk...",
      "..kssesssessk...",
      "..ksfsssssfsk...",
      "...kssmmmssk....",
      ".kgggglllggggk..",
      ".kgglgggggglgk..",
      ".kgggnnnnngggk..",
      ".kwgggggggggwk..",
      ".kwgggggggggwk..",
      "...kgggk.kgggk..",
      "...kgggk.kgggk..",
      "...krrrk.krrrk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, G: "#1f4a35", s: "#f2c49a", e: "#1f6b45", f: "#c98a6a", m: "#8a4030", g: "#2f8a5a", l: "#57c48a", n: "#8a8f98", w: "#f4f4f4", r: "#d42020" },
  },
  zenitsu: {
    // Golden hair fading to orange tips, a yellow coat with white triangles over a dark uniform.
    grid: [
      "..k.kkkkkk.k....",
      "..kyykyyyykyk...",
      ".kyyyyyyyyyyyk..",
      "..kyyssssssyk...",
      "..kysesssesyk...",
      "..kyssssssyok...",
      "...kssmmssk.....",
      ".kyyynnnnyyyyk..",
      ".kywynnnnywyyk..",
      ".kwwwynnnywwwk..",
      ".ksyyynnnyyysk..",
      ".kwyywnnnwyywk..",
      "...knnnk.knnnk..",
      "...knnnk.knnnk..",
      "...kwwwk.kwwwk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, y: "#ffd23f", o: "#ff8a1f", s: "#f7d7bd", e: "#3a2a10", m: "#c06a5a", n: "#23202e", w: "#fff6d8" },
  },
  okita: {
    grid: [
      "...kkkkkkkkk....",
      "..kpppppppppk...",
      "..kpppbbppppk...",
      "..kppsssssppk...",
      "..kpsysssyspk...",
      "..kpssssssspk...",
      "...kpssssspk....",
      ".kpcccwwwcccpk..",
      ".kpcccwwwcccpk..",
      ".kpcWcwwwcWcpk..",
      ".kscWcnnncWcsk..",
      ".kcWcWnnnWcWck..",
      "...knnnk.knnnk..",
      "...knnnk.knnnk..",
      "...kbbbk.kbbbk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, p: "#f3dbe0", b: "#1a1a1a", s: "#f7d7bd", y: "#e8c040", c: "#7fc4ec", W: "#ffffff", w: "#f0f0f0", n: "#2a2a3a" },
  },
  gojo: {
    grid: [
      "..k.kk.kk.k.....",
      "..kwkwwkwwkwk...",
      "..kwwwwwwwwwk...",
      "..kwsssssssWk...",
      "..kbbbbbbbbbk...",
      "..ksssssssssk...",
      "...ksssmsssk....",
      ".knnnnnnnnnnnk..",
      ".knNnnnnnnnNnk..",
      ".knNnnnnnnnNnk..",
      ".ksNnnnnnnnNsk..",
      ".knnnnnnnnnnnk..",
      "...knnnk.knnnk..",
      "...knnnk.knnnk..",
      "...kNNNk.kNNNk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, w: "#f4f6ff", W: "#c9d2ea", s: "#f2d2b6", b: "#111111", m: "#a0604a", n: "#1c1f33", N: "#3a3f66" },
  },
  starplatinum: {
    grid: [
      "...kkkkkkkkk....",
      "..khhhhhhhhhk...",
      "..khyyyyyyyhk...",
      "..khuuuuuuuhk...",
      "..khucuuucuhk...",
      "..khuuuuuuuhk...",
      "...khuuuuuhk....",
      ".khrrrrrrrrrhk..",
      ".kuuyuuuuuyuuk..",
      ".kuuuUUUUUuuuk..",
      ".kyuuUUUUUuuyk..",
      ".kuuuwwwwwuuuk..",
      "...kuuuk.kuuuk..",
      "...kuuuk.kuuuk..",
      "...kyyyk.kyyyk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, h: "#151020", y: "#e8c040", u: "#7a6fd0", U: "#5c52b0", c: "#7ff0ff", r: "#d42040", w: "#f4f4f4" },
  },
  rudeus: {
    grid: [
      "...kkkkkkkkk....",
      "..khhhhhhhhhk...",
      "..khhhhhhhhhk...",
      "..khhssssshhk...",
      "..khsessseshk...",
      "..khssssssshk...",
      "...ksssmsssk....",
      ".kgggwwwwwgggk..",
      ".kggggwwwggggk..",
      ".kgggggbgggggk..",
      ".ksggggbggggsk..",
      ".kGGGGGGGGGGGk..",
      "...knnnk.knnnk..",
      "...knnnk.knnnk..",
      "...kbbbk.kbbbk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, h: "#6b4426", s: "#f2c9a5", e: "#2a6a4a", m: "#a0604a", g: "#5a6a8a", G: "#3f4b66", w: "#f0f0f0", b: "#c9a040", n: "#3a3a46" },
  },
  loki: {
    grid: [
      "..kk.......kk...",
      "..kyk.....kyk...",
      "...kyk...kyk....",
      "...kyykkkyyk....",
      "..kyyyyyyyyyk...",
      "..kyysssssyyk...",
      "..kyscsssscyk...",
      "..khssssssshk...",
      "...khsmmmshk....",
      ".kGyygggggyyGk..",
      ".kGygyyyyygyGk..",
      ".kGgggyyygggGk..",
      ".ksGgggggggGsk..",
      ".kGGgggyyggGGk..",
      "...kgggk.kgggk..",
      "...kyyyk.kyyyk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, y: "#e7b83a", s: "#f4d2b4", c: "#1d5a5a", h: "#151515", m: "#8a4030", G: "#1f5a28", g: "#3a8a3a" },
  },
  lawliet: {
    grid: [
      "..k.kkkkkk.k....",
      "..khkhhhhhkhk...",
      "..khhhhhhhhhk...",
      "..khhppppphhk...",
      "..khpeppppehk...",
      "..khpEpppEphk...",
      "...kppmmmppk....",
      ".kwwwwwwwwwwwk..",
      ".kwwwwwwwwwwwk..",
      ".kwwwwwwwwwwwk..",
      ".kpwwwwwwwwwpk..",
      ".kbbbbbbbbbbbk..",
      "...kbbbk.kbbbk..",
      "...kbbbk.kbbbk..",
      "...kpppk.kpppk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, h: "#141418", p: "#f4e4d8", E: "#4a3a4a", e: "#111111", m: "#9a7a70", w: "#f2f2f2", b: "#3d5e9e" },
  },
  thorfinn: {
    grid: [
      "..k.kkkkkk.k....",
      "..kykyyyyykyk...",
      "..kyyyyyyyyyk...",
      "..kyysssssyyk...",
      "..kyseSsseyyk...",
      "..kysssssssyk...",
      "...kssmmmssk....",
      ".ktttbbbbbtttk..",
      ".kttttbtbttttk..",
      ".kttttnnnttttk..",
      "dkstttnnntttskd.",
      "dkttttttttttttkd",
      "...knnnk.knnnk..",
      "...knnnk.knnnk..",
      "...kbbbk.kbbbk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, y: "#e8c86a", s: "#e9b48c", S: "#b05a4a", e: "#1a3a4a", m: "#8a4030", t: "#3f6f6a", b: "#7a5030", n: "#4a3a2a", d: "#d8dde8" },
  },
  // Retired Hitman: slicked-back hair, round glasses, white shirt and a shop apron.
  sakamoto: {
    grid: [
      "....kkkkkkk.....",
      "...khhhhhhhk....",
      "..khhhhhhhhhk...",
      "..khhssssshhk...",
      "..kgggsssgggk...",
      "..ksGgsssgGsk...",
      "..ksssssssssk...",
      "...kssmmmssk....",
      "..kwwwkkkwwwk...",
      ".kwwaaaaaaawwk..",
      ".kswaaaaaaawsk..",
      ".kswaaaaaaawsk..",
      "..kkaaaaaaakk...",
      "...kbbbkbbbk....",
      "...kbbbkbbbk....",
      "...knnnknnnk....",
      "...kkkkkkkkk....",
    ],
    palette: { k: OUTLINE, h: "#1e1e24", s: "#f0c8a0", g: "#2a2a2a", G: "#cfe8ff", m: "#a0645a", w: "#f2f2f2", a: "#d8b04a", b: "#3a3a4a", n: "#2a1a14" },
  },
  titan: {
    grid: [
      "...kkkkkkkkk....",
      "..khhhhhhhhhk...",
      "..khhhhhhhhhk...",
      "..khssssssshk...",
      "..kseGsssGesk...",
      "..ksssssssssk...",
      "...kssmmmssk....",
      ".kgjjjwwwjjjgk..",
      ".kgjjbwwwbjjgk..",
      ".kgjjbbbbbjjgk..",
      ".ksjjbwwwbjjsk..",
      ".kgwwwwwwwwwgk..",
      "...kwwwk.kwwwk..",
      "...kwwwk.kwwwk..",
      "...knnnk.knnnk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, h: "#4a2c18", s: "#f2c49a", e: "#1a4a2a", G: "#2fae6a", m: "#8a4030", g: "#2f6a3a", j: "#b08a5a", b: "#5a3a1a", w: "#efe8dc", n: "#3a2a1a" },
  },
  yaotsu: {
    grid: [
      ".kk.kkkkkk.kk...",
      "kwwkwwwwwwkwwk..",
      "kwwwwwwwwwwwwwk.",
      "kwwwsssssssswwk.",
      "kwwsesssssesswk.",
      "kwwssssssssswwk.",
      "kwwwssssmssswwk.",
      ".kwwksssssskwwk.",
      ".kbbbbswwwwbbk..",
      ".kbwbbbwwbwbbk..",
      ".kbbwbwbbwbbbk..",
      ".kbbbwbbwbwwbk..",
      ".ksbwbbwbbwbsk..",
      "..kbbbwbwbbbk...",
      "..kbwbk.kbwbk...",
      "..kbbwk.kwbbk...",
      "..kbbbk.kbwbk...",
      "..kkkkk.kkkkk...",
    ],
    palette: { k: OUTLINE, w: "#f6f6f6", s: "#dcd8d2", e: "#111111", m: "#6a6a6a", b: "#141414" },
  },
  joyboy: {
    grid: [
      "..kkkkkkkkkk....",
      ".kyyyyyyyyyyk...",
      ".kyrrrrrrrrrk...",
      "kyyyyyyyyyyyyk..",
      ".kwwwwwwwwwwk...",
      ".kwwssssssswk...",
      ".kwsesssessk....",
      ".kwssssssssk....",
      "..ksmwwwwmsk....",
      "..kksmmmmskk....",
      ".kswwkssskwwsk..",
      ".kswwsSsSswwsk..",
      "..kkwssssswkk...",
      "...krrrrrrrk....",
      "...kwwwkwwwk....",
      "...kwwwkwwwk....",
      "...ksskksskk....",
      "...kkk..kkk.....",
    ],
    palette: { k: OUTLINE, y: "#f2cf5a", r: "#d42020", w: "#f6f2ea", s: "#e8a878", S: "#cf8c5e", e: OUTLINE, m: "#7a2a1a" },
  },
  rick: {
    grid: [
      "..k.k.k.k.k.....",
      ".kHkHkHkHkHk....",
      "kHHHHHHHHHHHk...",
      ".kHHHHHHHHHk....",
      ".kHuuuuuuuHk....",
      ".ksesssssesk....",
      ".ksssssssssk....",
      "..ksmmmmmsk.....",
      "..kkssssskk.....",
      ".kwwkcccckwwk...",
      ".kwwkcccckwwk...",
      ".kswkcccckwsk...",
      "..kwkcccckwk....",
      "..kwwwwwwwwk....",
      "...knnnknnnk....",
      "...knnnknnnk....",
      "...kbbbkbbbk....",
      "...kkkkkkkkk....",
    ],
    palette: { k: OUTLINE, H: "#a8c4d8", u: "#7a94a8", s: "#f0d0b0", e: OUTLINE, m: "#8a6a5a", w: "#f4f4f4", c: "#8fd0e8", n: "#7a5a3a", b: "#2a2a2a" },
  },
  doraemon: {
    grid: [
      "...kkkkkkkk.....",
      "..kbbbbbbbbk....",
      ".kbbwwwwwwbbk...",
      ".kbwwekkewwbk...",
      "kbwwwwrrwwwwbk..",
      "kbwkkwwwwkkwbk..",
      "kbwwwwwwwwwwbk..",
      ".kbwwmmmmwwbk...",
      "..kbwwwwwwbk....",
      "..krrrryrrrrk...",
      ".kbbwwwwwwbbk...",
      "kwkbwkkkkwbkwk..",
      "kwkbwwwwwwbkwk..",
      "..kbbwwwwbbk....",
      "..kbbbbbbbbk....",
      "..kwwwkkwwwk....",
      "..kkkk..kkkk....",
    ],
    palette: { k: OUTLINE, b: "#2a8ad8", w: "#f6f6f6", e: OUTLINE, r: "#d42020", m: "#c43030", y: "#ffd400" },
  },
  trainer: {
    grid: [
      "...kkkkkkkk.....",
      "..krrrrrrrrk....",
      ".krrwwgwwrrrk...",
      ".krrrrrrrrrrkk..",
      "..kkkkkkkkkrrrk.",
      "..khsssssshk....",
      "..ksesssseskk...",
      "..kssssssssk....",
      "...kssmmssk.....",
      "..kbbkkkkbbk....",
      ".kbbbkdddkbbbk..",
      ".kgbbkdddkbbgk..",
      "..kbbkdddkbbk...",
      "...kjjjjjjjk....",
      "...kjjjkjjjk....",
      "...kjjjkjjjk....",
      "...krrrkrrrk....",
      "...kkkkkkkkk....",
    ],
    palette: { k: OUTLINE, r: "#e02a2a", w: "#f6f6f6", g: "#2fae6a", h: "#2a1a14", s: "#f0c8a0", e: OUTLINE, m: "#a0604a", b: "#3a6ad8", d: "#2a2a2a", j: "#4a5a8a" },
  },
  kid: {
    grid: [
      "....kkkkkkk.....",
      "....kwwwwwk.....",
      "....kwwwwwk.....",
      "....kbbbbbk.....",
      "..kkwwwwwwwkk...",
      "..kwwwwwwwwwk...",
      "...khsssssshk...",
      "...ksesssGGk....",
      "...ksssssGsk....",
      "....ksmmssk.....",
      "..kWkwwbwwkWk...",
      ".kWwwwbrbwwwWk..",
      ".kWwwwbrbwwwWk..",
      ".kWswwwrwwwsWk..",
      ".kWkwwwwwwwkWk..",
      "..kkwwwkwwwkk...",
      "....kwwkwwk.....",
      "....kbbkbbk.....",
      "....kkkkkkk.....",
    ],
    palette: { k: OUTLINE, w: "#f6f6f6", b: "#3a5ab8", h: "#5a4a3a", s: "#f0d0b0", e: OUTLINE, G: "#ffd400", m: "#a0604a", r: "#d42020", W: "#c8c8d8" },
  },
  hanuman: {
    grid: [
      "......kyk.......",
      ".....kyYyk......",
      "....kyYrYyk.....",
      "...kyyyyyyyk....",
      "..kwwwwwwwwwk...",
      "..kwsssssswwk...",
      "..kseesseeswk...",
      "..kssssssssk....",
      "...kssmmssk..kk.",
      "..kyywwwwyyk.kwk",
      ".kwyrrrrrryk.kwk",
      ".kwkyrrrryk..kwk",
      "..kkrrrrrrkk.kwk",
      "...kyyyyyykkkwk.",
      "...kwwwkwwwkwk..",
      "...kwwwkwwwkk...",
      "...kyyykyyyk....",
      "...kkkkkkkkk....",
    ],
    palette: { k: OUTLINE, y: "#ffc83a", Y: "#e09a1a", r: "#c42a2a", w: "#f6f6f6", s: "#f2c8b8", e: OUTLINE, m: "#a04040" },
  },
  badigadi: {
    grid: [
      ".k............k...",
      "kHk..kkkkkk..kHk..",
      "kHkkkhhhhhhkkkHk..",
      ".kkhhhhhhhhhhkk...",
      "...khddddddhk.....",
      "...kdrrddrrdk.....",
      "...kddddddddk.....",
      "....kdwwwwdk......",
      ".kkkkddddddkkkk...",
      "kdddkddddddkdddk..",
      "kddkkddddddkkddk..",
      "kdk.kddddddk.kdk..",
      "kkdkkddddddkkdkk..",
      ".kdddkyyyyykdddk..",
      ".kdk.kyyyyyk.kdk..",
      ".kk..knnnnnk..kk..",
      ".....knnknnk......",
      ".....kddkddk......",
      ".....kkkkkkk......",
    ],
    palette: { k: OUTLINE, H: "#d8c8a8", h: "#c8b0ff", d: "#5a3a7a", r: "#ff3a3a", w: "#f6f6f6", y: "#ffc83a", n: "#2a1a2a" },
  },
  agamemnon: {
    grid: [
      "......kkkk......",
      ".....krrrrk.....",
      "....kkrrrrkk....",
      "...kyyyyyyyyk...",
      "..kyYyyyyyyYyk..",
      "..kyYkkyykkYyk..",
      "..kyYsessesYyk..",
      "..kyyssssssyyk..",
      "...kyhhhhhhyk...",
      "..kRkhhhhhhkRk..",
      "..kRyyyyyyyyRk..",
      ".kRsyYyyyyYysRk.",
      ".kRskyyyyyykRRk.",
      ".kRRkbbbbbbkRRk.",
      ".kRRkbkbbkbkRRk.",
      "..kRksskssskRk..",
      "...kyyykyyyk....",
      "...kkkkkkkkk....",
    ],
    palette: { k: OUTLINE, r: "#c42a2a", y: "#d8a040", Y: "#a87020", s: "#d8a07a", e: OUTLINE, h: "#4a3020", R: "#8a1a1a", b: "#6a4a2a" },
  },
  vampire: {
    grid: [
      "....kkkkkkkk....",
      "...khhhhhhhhk...",
      "..khhhhkkhhhhk..",
      "..khhsskkssshk..",
      "..khsrssssrshk..",
      "..kssssssssssk..",
      "...kssmwwmssk...",
      ".kkRkksssskkRkk.",
      "kRRRkwwrrwwkRRRk",
      "kRRkkbwrrwbkkRRk",
      "kRRksbbbbbbskRRk",
      "kRRkkbbbbbbkkRRk",
      ".kRRkbbbbbbkRRk.",
      ".kRRkbbbkbbkRRk.",
      "..kkkbbbkbbbkk..",
      "....kkkkkkkk....",
    ],
    palette: { k: OUTLINE, h: "#1a1a2a", s: "#e8e0ec", r: "#e02a3a", m: "#6a1a2a", w: "#f6f6f6", R: "#8a1020", b: "#26222e" },
  },
  rider: {
    grid: [
      "....kkkkkkkk....",
      "...kggggggggk...",
      "..kgggrrrrgggk..",
      "..kgRRRggRRRgk..",
      "..kgRRRggRRRgk..",
      "..kggggggggggk..",
      "...kgsssssggk...",
      "...kgggggggk....",
      "..kwkkgggkkwk...",
      ".kggkbbrbbkggk..",
      ".kgskbbbbbksgk..",
      ".kgskbbybbksgk..",
      "..kkkbbbbbkkk...",
      "...kgggkgggk....",
      "...kgggkgggk....",
      "...kwwwkwwwk....",
      "...kkkkkkkkk....",
    ],
    palette: { k: OUTLINE, g: "#3aa83a", r: "#f0f0f0", R: "#e02a3a", s: "#c8c8d0", w: "#f6f6f6", b: "#1a1a1a", y: "#ffd400" },
  },
  taekwondo: {
    grid: [
      "....kkkkkkkk....",
      "...khhhhhhhhk...",
      "..khhhhhhhhhhk..",
      "..khrrrrrrrrhk..",
      "..kssesssseesk..",
      "..kssssssssssk..",
      "...kssskkssk....",
      ".kkwkksssskkwkk.",
      "kwwwkwwvvwwkwwwk",
      "kswkkwwvvwwkkwsk",
      "kssk.kbbbbk.kssk",
      ".kk..kwwwwk..kk.",
      ".....kwwkwwk....",
      ".....kwwkwwk....",
      ".....kssksssk...",
      ".....kkkkkkkk...",
    ],
    palette: { k: OUTLINE, h: "#1a1a22", r: "#d42020", s: "#e8b48a", e: OUTLINE, w: "#f6f6f6", v: "#c8c8d0", b: "#141414" },
  },
  theworld: {
    grid: [
      "...kkkkkkkkk....",
      "..kyyyyyyyyyk...",
      "..kygggggggyk...",
      "..kyyyyyyyyyk...",
      "..kyucyyycuyk...",
      "..kyyyyyyyyyk...",
      "...kyyggyyyk....",
      ".kGyyyyyyyyyGk..",
      ".kyyhyyyyyhyyk..",
      ".kyyyYYYYYyyyk..",
      ".kgyyYYYYYyygk..",
      ".kyyykkkkkyyyk..",
      "...kyyyk.kyyyk..",
      "...kyyyk.kyyyk..",
      "...kgggk.kgggk..",
      "...kkkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, y: "#e8c040", Y: "#c89a20", g: "#2a8a5a", G: "#1a5a3a", u: "#2a8a5a", c: "#c8ffe0", h: "#3ae08a" },
  },
  steve: {
    grid: [
      "...kkkkkkkkkk...",
      "...khhhhhhhhk...",
      "...khhhhhhhhk...",
      "...khsssssshk...",
      "...kswbssbwsk...",
      "...ksssmmsssk...",
      "...ksshhhhssk...",
      "...kkkkkkkkkk...",
      ".kkcccccccccckk.",
      "kssccccccccccssk",
      "kssccccccccccssk",
      "kssccccccccccssk",
      "kkkppppppppppkkk",
      "...pppppkppppp..",
      "...pppppkppppp..",
      "...gggggkggggg..",
      "...kkkkkkkkkkk..",
    ],
    palette: { k: OUTLINE, h: "#4a2e16", s: "#c8946a", w: "#f6f6f6", b: "#3a3ac8", m: "#7a4a32", c: "#2ab8b8", p: "#3a3a9a", g: "#6a6a72" },
  },
  // Summons
  gladiator: {
    grid: [
      "...kkkkk....",
      "..kGGGGGk...",
      ".kGGkkkGGk..",
      ".kGksesGk...",
      "..kssssk....",
      ".kRkhhkRk...",
      "kRsshhssRk..",
      "kRkhhhhkRk..",
      "..kbbbbk....",
      "..ksk.ksk...",
      "..kkk.kkk...",
    ],
    palette: { k: OUTLINE, G: "#a8acb4", s: "#d8a07a", e: OUTLINE, R: "#c4452a", h: "#8a5a3a", b: "#6a4a2a" },
  },
  gunbot: {
    grid: [
      "..kkkkk...",
      ".kGGGGGk..",
      ".kGeGeGk..",
      ".kGGGGGk..",
      "..kkkkk...",
      ".kgggggkkk",
      ".kgkkkgddd",
      ".kgggggkkk",
      "..kg.gk...",
      "..kk.kk...",
    ],
    palette: { k: OUTLINE, G: "#c8d0d8", e: "#ff3a3a", g: "#8a94a0", d: "#3a3d44" },
  },
  sparkmouse: {
    grid: [
      "k..........k.",
      "kk........kk.",
      ".ky......yk..",
      ".kyy....yyk..",
      "..kyyyyyyk...",
      ".kyeyyyyeyk..",
      ".krryyyyrrk.k",
      "..kyyyyyyk.ky",
      ".kyyyyyyyykyk",
      ".kyyyyyyyyk..",
      "..kyk..kyk...",
      "..kk....kk...",
    ],
    palette: { k: OUTLINE, y: "#ffd400", e: OUTLINE, r: "#e03a2a" },
  },
  flamedragon: {
    grid: [
      "......kkkk......",
      ".....koooook....",
      "....kooeooook...",
      "....koooookkk...",
      ".kk..kooook..kk.",
      "kggk.kocook.kggk",
      "kgggkoccccokgggk",
      ".kggkoccccokggk.",
      "..kkkoccccokkk..",
      "....koccccok..kk",
      "....kooooook.kyk",
      "....kook.kookryk",
      "....kook.kookrk.",
      "....kkkk.kkkkk..",
    ],
    palette: { k: OUTLINE, o: "#f08a2a", e: OUTLINE, c: "#f6e2a0", g: "#2a8a8a", y: "#ffd400", r: "#e03a2a" },
  },
  omni: {
    grid: [
      "....kkkkkkkk....",
      "...khhhhhhhhk...",
      "..khhhhhhhhhhk..",
      "..khhsssssshhk..",
      "..khseesseeshk..",
      "..kssssssssssk..",
      "...ksssmmsssk...",
      "....kksssskk....",
      "..kwwwwbbwwwwk..",
      ".kswwwwbbwwwwsk.",
      ".kswwwwbbwwwwsk.",
      ".kgkwwwbbwwwksk.",
      "..kkpppppppkk...",
      "...kpppkpppk....",
      "...kpppkpppk....",
      "...kBBBkBBBk....",
      "...kkkkkkkkk....",
    ],
    palette: { k: OUTLINE, h: "#6a3a1a", s: "#f0c8a0", e: "#2a8a3a", m: "#b06a50", w: "#f6f6f6", b: "#1a1a1a", g: "#3ad13a", p: "#7a8a5a", B: "#3a3a3a" },
  },
  blaze: {
    grid: [
      "...y..y...y.....",
      "...yo.yo.yo.....",
      "..kooyooyyok....",
      "..koooooooook...",
      "..kRyyRRRyyRk...",
      "..kRRRRRRRRRk...",
      "...kRRbbbRRk....",
      "....kkRRRkk.....",
      "..kRRRRooRRRRk..",
      ".kRRbRRooRRbRRk.",
      ".kRRkRRRRRRkRRk.",
      ".koykRRbRRRkyok.",
      "..kkkRRRbRRkkk..",
      "...kRRRkRRRk....",
      "...kRbRkRbRk....",
      "...kRRRkRRRk....",
      "...kkkkkkkkk....",
    ],
    palette: { k: OUTLINE, R: "#c0281a", b: "#4a1010", o: "#ff8a1a", y: "#ffe14a" },
  },
  quad: {
    grid: [
      "....kkkkkkkk....",
      "...kRRRRRRRRk...",
      "..kRyRyRRyRyRk..",
      "..kRRRRRRRRRRk..",
      "..kRRkbbbbkRRk..",
      "...kRRRRRRRRk...",
      "kkkkRRRRRRRRkkkk",
      "kRRkbbbbbbbbkRRk",
      "kRRkbbbbbbbbkRRk",
      "kRkkbbbbbbbbkkRk",
      "kRRkbbbbbbbbkRRk",
      "kRRkyyyyyyyykRRk",
      "kkkkRRRRRRRRkkkk",
      "....kRRRkRRRk...",
      "....kRRRkRRRk...",
      "....kbbbkbbbk...",
      "....kkkkkkkkk...",
    ],
    palette: { k: OUTLINE, R: "#d0302a", y: "#ffd400", b: "#1a1a1a" },
  },
  echo: {
    grid: [
      "................",
      "................",
      "................",
      "....kkkkkkkk....",
      "...kwwwwwwwwk...",
      "...kwbbbbbbwk...",
      "...kwbgbbgbwk...",
      "...kwbbbbbbwk...",
      "....kwwwwwwk....",
      "...kwwkkkkwwk...",
      "..kwwkwGGwkwwk..",
      "..kwkkwGGwkkwk..",
      "....kwwwwwwk....",
      "....kwwkkwwk....",
      "....kwwkkwwk....",
      "....kkkkkkkk....",
      "................",
    ],
    palette: { k: OUTLINE, w: "#f2f4f8", b: "#1a1a2a", g: "#3aff7a", G: "#8a8a9a" },
  },
  raptor: {
    grid: [
      "................",
      "......kkkkkk....",
      ".....kbbbbbbk...",
      "....kbbccccbbk..",
      "....kbcccccbk...",
      "...kbbbbbbbbk...",
      "..kbbwbbbbbk....",
      ".kbbkbbbbbbk....",
      "kbbk.kbbwbbbk...",
      "kbk..kbbbbbbbk..",
      ".k...kbbbbbbbbk.",
      "....kbbkkbbkbbbk",
      "....kbk..kbk.kbk",
      "...kbbk..kbbk.kk",
      "...kwwk..kwwk...",
      "...kkkk..kkkk...",
      "................",
    ],
    palette: { k: OUTLINE, b: "#1a3a8a", c: "#5af0ff", w: "#e8e8f0" },
  },
};

// Titan form: a 50m Attack Titan (drawn bigger and scaled up in game).
export const TITAN_FORM: PixelSprite = {
    grid: [
      "......kkkkkkkkkk........",
      ".....khhhhhhhhhhk.......",
      "....khhhhhhhhhhhhk......",
      "...khhhssssssssshhk.....",
      "...khhsSssssssSshhk.....",
      "...khhsGGsssssGGshk.....",
      "...khhsssssSssssshk.....",
      "...khhsrrrrrrrrrshk.....",
      "...khhswtwtwtwtwshk.....",
      "...khh.ssssssssshk......",
      "..kkk..kssssssskkkk.....",
      ".kssskkssSssSsskssk.....",
      "kssSsssssSssSssssSsk....",
      "kssSssSSsssssSSssSsk....",
      "kssSssSsssssssSssSsk....",
      "kssk.sSSSsSsSSSskssk....",
      "kssk.ssSsssssSsskssk....",
      "kssk.sssSSsSSssskssk....",
      "kRRk.ssssssssssskRRk....",
      "kRRk..ksssSsssk..RRk....",
      ".kk...kssskssssk..kk....",
      "......ksssk.sssk........",
      "......ksSsk.sSsk........",
      "......ksSsk.sSsk........",
      "......ksssk.sssk........",
      ".....kssssk.ssssk.......",
      ".....kkkkkk.kkkkk.......",
    ],
    palette: { k: OUTLINE, h: "#2a1a12", s: "#d9a07a", S: "#a8704e", G: "#4dff9a", r: "#7a2a1a", w: "#fff4e0", t: "#3a1a10", R: "#c97a5a" },
  };

// Jungle Temple enemies.
export const MONKEY: PixelSprite = {
  grid: [
    "..kkk..kkk..",
    ".kbbbkkbbbk.",
    ".kbttbbttbk.",
    "..kbtttttbk.",
    "..ktetttetk.",
    "..kbtmmmtbk.",
    "...kbbbbbk..",
    "..kbbttbbbk.",
    ".kbkbttbkbk.",
    ".kbkbbbbkbkk",
    "...kbkkbk.kb",
    "...kk..kk..k",
  ],
  palette: { k: OUTLINE, b: "#7a4a24", t: "#e2b07a", e: "#1a0f14", m: "#a0604a" },
};

export const BANANA_MONKEY: PixelSprite = {
  grid: [
    "..kkk..kkk...",
    ".kbbbkkbbbk..",
    ".kbttbbttbk..",
    "..kbtttttbk.y",
    "..ktetttetk.y",
    "..kbtmmmtbkyy",
    "...kbbbbbkyy.",
    "..kbbttbbbk..",
    ".kbkbttbbbk..",
    ".kbkbbbbbbk..",
    "...kbkkbk....",
    "...kk..kk....",
  ],
  palette: { k: OUTLINE, b: "#5a3a1c", t: "#d8a46a", e: "#1a0f14", m: "#a0604a", y: "#ffe14a" },
};

export const KINGKONG: PixelSprite = {
  grid: [
    ".......kkkkkkkk.........",
    "......kffffffffk........",
    ".....kffffffffffk.......",
    ".....kfggggggggfk.......",
    ".....kgeggggggeg k......".replace(" ", "k"),
    ".....kgggggggggk........",
    ".....kgmmmmmmmgk........",
    "...kkkkgwwwwwgkkkk......",
    "..kffffkgggggkffffk.....",
    ".kffffffkkkkkffffffk....",
    "kffffffgggggggffffffk...",
    "kfffffggggggggggffffk...",
    "kffffkgggggggggkffffk...",
    "kfffk.kgggggggk.kfffk...",
    "kfffk.kfffffffk.kfffk...",
    "kgggk.kfffffffk.kgggk...",
    ".kkk..kfffkfffk..kkk....",
    "......kfffkfffk.........",
    ".....kffffkffffk........",
    ".....kkkkkkkkkkk........",
  ],
  palette: { k: OUTLINE, f: "#2e2a2c", g: "#6a5a54", e: "#ffb000", m: "#3a1a1a", w: "#f2ead8" },
};

export const BANANA: PixelSprite = {
  grid: ["k.....k", "yk...ky", ".yyyyy.", "..kkk.."],
  palette: { k: "#5a4a10", y: "#ffe14a" },
};

export const BOULDER: PixelSprite = {
  grid: [".kkkk.", "kggGgk", "kgGggk", "kggggk", "kgggGk", ".kkkk."],
  palette: { k: "#1a1418", g: "#7a6e66", G: "#a09488" },
};

// An ordinary person: what monsters turn into under Yaotsu's REALITY CHANGE.
export const HUMAN: PixelSprite = {
  grid: [
    "..kkkkk...",
    ".khhhhhk..",
    ".khssssk..",
    ".ksesesk..",
    ".kssmssk..",
    "..kssskk..",
    ".kbbbbbbk.",
    "kbkbbbbkbk",
    "ksk bbbksk".replace(" ", "b"),
    "..kbbbbk..",
    "..kgggk...",
    "..kgkgk...",
    "..kgkgk...",
    "..kkkkk...",
  ],
  palette: { k: OUTLINE, h: "#5a3a22", s: "#e9b48c", e: "#1a0f14", m: "#8a4030", b: "#6a8ac8", g: "#5a5a64" },
};

// Projectiles for the newer casters: the same orb shape in their own colours.
const ORB_GRID = ["..kkk..", ".kpvpk.", "kpwwvpk", "kvwwwvk", "kpvwvpk", ".kpvpk.", "..kkk.."];
export const HOLY_ORB: PixelSprite = { grid: ORB_GRID, palette: { k: "#b8862a", p: "#ffe28a", v: "#fff4c0", w: "#ffffff" } };
export const WATER_ORB: PixelSprite = { grid: ORB_GRID, palette: { k: "#1f4a8a", p: "#4aa8ff", v: "#9fd8ff", w: "#ffffff" } };
export const GLITCH_ORB: PixelSprite = { grid: ORB_GRID, palette: { k: "#ff2a6a", p: "#141414", v: "#2affea", w: "#ffffff" } };
export const LOKI_ORB: PixelSprite = { grid: ORB_GRID, palette: { k: "#1f5a28", p: "#3a8a3a", v: "#e7b83a", w: "#fff4c0" } };

export const MAGIC_ORB: PixelSprite = {
  grid: ["..kkk..", ".kpvpk.", "kpwwvpk", "kvwwwvk", "kpvwvpk", ".kpvpk.", "..kkk.."],
  palette: { k: "#5a3a8a", p: "#f4a6c4", v: "#b4a0dc", w: "#ffffff" },
};

// Calcifer, the fire demon, used for Howl's skill.
export const CALCIFER: PixelSprite = {
  grid: [
    "....r.....r.",
    "...rr....rr.",
    "..rror..ror.",
    ".rooorrroor.",
    "rooyyyyyyoor",
    "royykyykyyor",
    "royyyyyyyyor",
    "royyykkyyyor",
    "rooyyyyyyoor",
    ".rooooooorr.",
    "..rrrrrrr...",
  ],
  palette: { r: "#d9531e", o: "#f5892a", y: "#ffd06a", k: "#1a0f14" },
};

export const SWORD: PixelSprite = {
  grid: [
    "kk..kkkkkkkkkkkk..",
    "kokkwwwwwwwwwwwwkk",
    "kooobbbbbbbbbbbbbk",
    "kokkwwwwwwwwwwwwkk",
    "kk..kkkkkkkkkkkk..",
  ],
  palette: { k: OUTLINE, o: "#d9a53a", w: "#e8eef7", b: "#3b5bc4" },
};

export const RIFLE: PixelSprite = {
  grid: [
    "....kk..............",
    "kkkkkkkkkkkkkkkkkkk.",
    "knnnnnnkGGGGGGGGGGGk",
    "knnnkkkkkkkkkkkkkkk.",
    "kkkk................",
  ],
  palette: { k: OUTLINE, n: "#7a4a26", G: "#8f9aa6" },
};

/** Frost Sniper's long rifle: wooden stock, scope on top, long dark barrel. Held at (8, 4). */
export const SNIPER_RIFLE: PixelSprite = {
  grid: [
    "...........kkkkkkkk.........",
    "..........kwssssssLk........",
    "kkkk.......kkmkkmkk.........",
    "knnnkkkkkkkkkkkkkkkkkkkkkkkk",
    "knlnnnnnnnddmmmmmmmmmmmmmmGk",
    "kknnnnkkkmkkkkkkkkkkkkkkkkkk",
    "..kkkk.kkk..................",
  ],
  palette: { k: OUTLINE, n: "#8a5a32", l: "#b57d48", d: "#5a3820", m: "#3a3f48", G: "#9aa6b4", s: "#4a505c", w: "#cfd8e4", L: "#7fd8ff" },
};

/** Frieren's staff: a long wooden shaft with a red orb in a gold ring at the head. Held at (6, 3). */
export const MAGE_STAFF: PixelSprite = {
  grid: [
    "...................kkkk..",
    "..................kyyyyk.",
    "kkkkkkkkkkkkkkkkkkyrRWryk",
    "knnnnnnnnnnnnnnnnmyrRRryk",
    "kkkkkkkkkkkkkkkkkkyrrrryk",
    "..................kyyyyk.",
    "...................kkkk..",
  ],
  palette: { k: OUTLINE, n: "#7a5232", m: "#e8c050", y: "#d8a838", r: "#a01828", R: "#e03040", W: "#ffd0d8" },
};

export const KNIFE: PixelSprite = {
  grid: [
    "kkk.kkkkkk..",
    "knnkwwwwwwkk",
    "kkk.kkkkkk..",
  ],
  palette: { k: OUTLINE, n: "#3a2a20", w: "#e8eef7" },
};

export const MACHINE_GUN: PixelSprite = {
  grid: [
    "......kk..........",
    "kkkkkkkkkkkkkkkkk.",
    "kddddddddGGGGGGGGk",
    "kddkkkkddkkkkkkkk.",
    "kkk..kddk.........",
    "......kkk.........",
  ],
  palette: { k: OUTLINE, d: "#3a3d44", G: "#8f9aa6" },
};

export const MG_SHOT: PixelSprite = {
  grid: ["oyyw"],
  palette: { o: "#f07a22", y: "#ffd23f", w: "#ffffff" },
};

export const SWORD_WAVE: PixelSprite = {
  grid: [
    "kk......",
    ".kbk....",
    "..kbk...",
    "..kwbk..",
    "...kwbk.",
    "...kwwbk",
    "...kwwbk",
    "...kwwbk",
    "...kwwbk",
    "...kwbk.",
    "..kwbk..",
    "..kbk...",
    ".kbk....",
    "kk......",
  ],
  palette: { k: "#1f3f8f", b: "#6fa8ff", w: "#ffffff" },
};

export const SNIPE_SHOT: PixelSprite = {
  grid: [".ooyyyyww.", "oyyyyywwww", ".ooyyyyww."],
  palette: { o: "#f07a22", y: "#ffd23f", w: "#ffffff" },
};

export const CINDERLING: PixelSprite = {
  grid: [
    "....y.....",
    "...yoy..y.",
    "..yooo.yo.",
    ".koooooook",
    "krrwrrwrrk",
    "krrrrrrrrk",
    "krrkrrkrrk",
    ".krrrrrrk.",
    "..krrrrk..",
    "...kkkk...",
  ],
  palette: { k: OUTLINE, r: "#c4361f", o: "#f07a22", y: "#ffd23f", w: "#fff6c2" },
};

export const BRUTE: PixelSprite = {
  grid: [
    "....kkkkkk....",
    "...knnnnnnk...",
    "..knmmmmmmnk..",
    "..kmyymmyymk..",
    "..knmmoommnk..",
    ".kknnnoonnnkk.",
    "knnmkmmmmkmnnk",
    "knmmonmmnommnk",
    "knmmmnooommmnk",
    ".kmmnmmmmnmmk.",
    ".knnkmoomknnk.",
    "..kkknmmnkkk..",
    "...knnkknnk...",
    "...kkk..kkk...",
  ],
  palette: { k: OUTLINE, n: "#3a3236", m: "#5e5257", o: "#ff7b1c", y: "#ffe14d" },
};

export const CASTER: PixelSprite = {
  grid: [
    ".....kk.....",
    "....kaak....",
    "...kaaaak...",
    "..kaddddak..",
    "..kdydydak..",
    "..kaddddak..",
    ".kaaaaaaaak.",
    "okaaaaaaaak.",
    "ookaaaaaak..",
    "oykaaaaaak..",
    ".kkaaaaaaak.",
    ".kaaaaaaaak.",
    ".kaaakaaaak.",
    ".kkkk.kkkk..",
  ],
  palette: { k: OUTLINE, a: "#7a6f78", d: "#241b22", y: "#ff9d2e", o: "#ffcf4a" },
};

export const WARDEN: PixelSprite = {
  grid: [
    ".k............k.",
    ".kk..........kk.",
    "..kk.kkkkkk.kk..",
    "...kknnnnnnkk...",
    "...knnnnnnnnk...",
    "..knnywnnwynnk..",
    "..knnnnnnnnnnk..",
    "..knnoooooonnk..",
    ".kknnnooooonnkk.",
    "knnnknnnnnnknnnk",
    "knoonknoonknoonk",
    "knnnknnnnnnknnnk",
    ".kk.knnoonnk.kk.",
    "....knnnnnnk....",
    "....knnkknnk....",
    "....kkk..kkk....",
  ],
  palette: { k: OUTLINE, n: "#4a1d1d", o: "#ff6a00", y: "#ffe14d", w: "#ffffff" },
};

// Godzilla, the boss of the Boss Room (drawn facing right, shown at about 2x).
export const GODZILLA: PixelSprite = {
  grid: [
    ".............kkkkk......",
    "....k.......kgggggk.....",
    "...kpk.....kggggggGk....",
    "...kpk.k...kgggyggggk...",
    "..kppkpk...kggggggggwk..",
    "..kppkppk..kgggggkwkwk..",
    ".kppkppk..kGgggggggkk...",
    ".kpkppkpk.kGggggggk.....",
    "..kpkppkkkGgggggbk......",
    "..kkpkkgggggggggbbk.....",
    "...kkggggggggggbbbgk....",
    "...kgggggggggggbbbggk...",
    "..kGgggggggggggbbbgggk..",
    "..kGggggggggggbbbggkgk..",
    ".kGGgggggggggbbbbgk.kk..",
    ".kGgggggggggggbbbgk.....",
    "kGGggggggggggggbgk......",
    "kGgggkkGggggggggk.......",
    "kGgk..kGgggkGgggk.......",
    "kGk...kGggk.kGggk.......",
    "kk....kGggk.kGggk.......",
    "......kGGgk.kGGgk.......",
    "......kkkkk.kkkkk.......",
    "........................",
  ],
  palette: { k: "#0f1412", g: "#3f5a4a", G: "#2a3d32", b: "#6f8a6a", p: "#a8d8ff", y: "#ffe14d", w: "#f4f4f4" },
};

export const ENEMY_SHOT: PixelSprite = {
  grid: [".rrr.", "royor", "ryyyr", "royor", ".rrr."],
  palette: { r: "#c4361f", o: "#f07a22", y: "#ffd23f" },
};

export const SPARK: PixelSprite = {
  grid: ["y.y", ".w.", "y.y"],
  palette: { y: "#ffd23f", w: "#ffffff" },
};

/** Draw a pixel grid onto a new canvas. */
export function renderPixelSprite(sprite: PixelSprite): HTMLCanvasElement {
  const h = sprite.grid.length;
  const w = Math.max(...sprite.grid.map((r) => r.length));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  sprite.grid.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = sprite.palette[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    });
  });
  return canvas;
}
// Sword Dojo: a sword student in a white training uniform.
export const SWORDSMAN: PixelSprite = {
  grid: [
    "....kkkk...d..",
    "...khhhhk..d..",
    "...khsshk..d..",
    "...kseesk.....",
    "....kssk..dd..",
    "..kwwwwwwk.d..",
    ".kwWwwwwWwkd..",
    ".kswwwwwwsnk..",
    "..kbbbbbbk.k..",
    "..kwwwwwwk....",
    "..kWwwkwwWk...",
    "..kWWk.kWWk...",
    "..kssk.kssk...",
    "..kkkk.kkkk...",
  ],
  palette: { k: OUTLINE, h: "#2a1a14", s: "#f0c8a0", e: "#1a1a1a", w: "#f4f4f4", W: "#c8ccd4", b: "#222222", d: "#d8dde8", n: "#3a2a20" },
};

// Sword Dojo: a senior student (red headband, dark hakama) who throws flying slashes.
export const SWORDMASTER: PixelSprite = {
  grid: [
    "....kkkk...d..",
    "...khhhhk..d..",
    "...krrrrk..d..",
    "...kseesk.....",
    "....kssk..dd..",
    "..kwwwwwwk.d..",
    ".kwWwwwwWwkd..",
    ".kswwwwwwsnk..",
    "..kbbbbbbk.k..",
    "..kggggggk....",
    "..kgGggkggGk..",
    "..kGGk.kGGk...",
    "..kssk.kssk...",
    "..kkkk.kkkk...",
  ],
  palette: { k: OUTLINE, h: "#2a1a14", s: "#f0c8a0", e: "#1a1a1a", w: "#f4f4f4", W: "#c8ccd4", b: "#222222", d: "#d8dde8", n: "#3a2a20", r: "#d83a3a", g: "#2a2f4a", G: "#1c2034" },
};

// The Sword God, boss of the Sword Dojo: blue hair, fur-collared coat, a curved blade over his shoulder.
export const SWORD_GOD: PixelSprite = {
  grid: [
    "dd....k.k.k.....",
    "ddd..kbkbkbk....",
    ".ddd.kbBbbBbk...",
    "..ddkbbbbbbbbk..",
    "...dkbsssssbbk..",
    "...dkseSsseskk..",
    "...nksSsssssk...",
    "..nnkssgggssk...",
    ".kffkkggsggkk...",
    "kffffkkkkkkffk..",
    "kcFffwrwwrwfFck.",
    "kccFwwrwrwwFcck.",
    "kcccwwwrwwwccck.",
    "kcccwwrwrwwccsk.",
    "kcccLLLnLLLccck.",
    "kcccpppppppccck.",
    ".kccpppkpppcck..",
    ".kccppk.kppcck..",
    "..kkook.kookk...",
    "...kook.kook....",
    "...kkkk.kkkk....",
  ],
  palette: { k: OUTLINE, b: "#3a6ad8", B: "#7aa8ff", s: "#c8946a", S: "#8a3a2a", e: "#1a1a1a", g: "#3a6ad8", f: "#f0f0f0", F: "#c8c8c8", c: "#3a3a44", w: "#e8e8e8", r: "#7a4a2a", L: "#6a4428", p: "#2a2a30", o: "#151012", d: "#e0e6f0", n: "#c9a24a" },
};

// A flying sword slash thrown by dojo fighters.
export const SLASH_SHOT: PixelSprite = {
  grid: [
    "kk......",
    ".krk....",
    "..krk...",
    "..kwrk..",
    "...kwrk.",
    "...kwwrk",
    "...kwwrk",
    "...kwrk.",
    "..kwrk..",
    "..krk...",
    ".krk....",
    "kk......",
  ],
  palette: { k: "#6a1010", r: "#ff4a4a", w: "#ffffff" },
};

// A straw training dummy on a wooden post: the obstacles of the Sword Dojo.
export const DUMMY: PixelSprite = {
  grid: [
    "......kkkk......",
    ".....kTTTTk.....",
    ".....kTttTk.....",
    "......kkkk......",
    "kkkkkkkWWkkkkkkk",
    "kWWWWWkTTkWWWWWk",
    "kkkkkkTTTTkkkkkk",
    ".....kTttTk.....",
    ".....kTTTTk.....",
    ".....krrrrk.....",
    ".....kTTTTk.....",
    ".....kTttTk.....",
    "......kWWk......",
    "......kWWk......",
    "......kWWk......",
    ".....kkWWkk.....",
    "....kWWWWWWk....",
    "....kkkkkkkk....",
  ],
  palette: { k: OUTLINE, T: "#d8b86a", t: "#b8944a", W: "#8a5a32", r: "#6a3a1a" },
};

// Weapons and shots for the newer heroes.
export const TRIDENT: PixelSprite = {
  grid: ["...........kyyy", "...........ky..", "knnnnnnnnnkyyyy", "...........ky..", "...........kyyy"],
  palette: { k: OUTLINE, n: "#a0602a", y: "#ffc83a" },
};
export const RAYGUN: PixelSprite = {
  grid: [".kkkkk...", "kGGGGGkgk", "kGkkkGggg", ".kddk.kgk", ".kkk....."],
  palette: { k: OUTLINE, G: "#c8d0d8", g: "#4aff7a", d: "#5a5a64" },
};
export const PISTOL: PixelSprite = {
  grid: ["kkkkkkk.", "kwwwwwwk", "kwkkkkk.", "kwk.....", "kk......"],
  palette: { k: OUTLINE, w: "#f6f6f6" },
};
export const AIR_CANNON: PixelSprite = {
  grid: [".kkkkkkkk.", "kbbbbbbbbk", "kbwwwwwwbk", "kbbbbbbbbk", ".kkkkkkkk."],
  palette: { k: OUTLINE, b: "#8a94a0", w: "#c8d0d8" },
};
export const LASER_SHOT: PixelSprite = { grid: [".ggggww.", "gggwwwww", ".ggggww."], palette: { g: "#2aff6a", w: "#e8ffe8" } };
export const MISSILE: PixelSprite = {
  grid: ["oy.kkkk..", "yoykGGGrk", "oy.kkkk.."],
  palette: { k: OUTLINE, G: "#c8d0d8", r: "#e03a2a", o: "#f07a22", y: "#ffd23f" },
};
export const AIR_ORB: PixelSprite = { grid: ORB_GRID, palette: { k: "#6a9ac8", p: "#c8e8ff", v: "#eaf6ff", w: "#ffffff" } };
export const DRAGON_FIRE: PixelSprite = { grid: ORB_GRID, palette: { k: "#c4361f", p: "#f07a22", v: "#ffd23f", w: "#fff6c2" } };

const DIGITS: Record<number, string[]> = {
  1: [".r.", "rr.", ".r.", ".r.", "rrr"],
  2: ["rr.", "..r", ".r.", "r..", "rrr"],
  3: ["rr.", "..r", ".r.", "..r", "rr."],
  4: ["r.r", "r.r", "rrr", "..r", "..r"],
  5: ["rrr", "r..", "rr.", "..r", "rr."],
  6: [".rr", "r..", "rr.", "r.r", ".r."],
  7: ["rrr", "..r", ".r.", ".r.", ".r."],
  8: [".r.", "r.r", ".r.", "r.r", ".r."],
  9: [".r.", "r.r", ".rr", "..r", "rr."],
};

/** DRAW CARD: a playing card with its number (1-9) on it. */
export function cardSprite(n: number): PixelSprite {
  const d = DIGITS[n] ?? DIGITS[1];
  return {
    grid: ["kkkkkkk", "kwwwwwk", ...d.map((row) => `kw${row.replace(/\./g, "w")}wk`), "kwwwwwk", "kkkkkkk"],
    palette: { k: "#3a2a4a", w: "#ffffff", r: "#d42020" },
  };
}
export const BRONZE_SWORD: PixelSprite = {
  grid: ["..k........", ".kbk.......", "kbnkkkkkkk.", "kbnkyyyyyyk", "kbnkkkkkkk.", ".kbk.......", "..k........"],
  palette: { k: OUTLINE, b: "#c89a3a", n: "#6a4a2a", y: "#e8c060" },
};
export const GLADIUS: PixelSprite = {
  grid: [".k......", "knkkkkk.", "knkwwwwk", "knkkkkk.", ".k......"],
  palette: { k: OUTLINE, n: "#6a4a2a", w: "#d8dde8" },
};
export const DIAMOND_SWORD: PixelSprite = {
  grid: [
    "..k.............",
    ".kbk............",
    "kbnkkkkkkkkkkk..",
    "kbnkddddddddddk.",
    "kbnkdDDDDDDDDdDk",
    "kbnkddddddddddk.",
    "kbnkkkkkkkkkkk..",
    ".kbk............",
    "..k.............",
  ],
  palette: { k: OUTLINE, b: "#2ab8b8", n: "#5a3a1a", d: "#5aeaff", D: "#c8ffff" },
};
export const DIRT_BLOCK: PixelSprite = {
  grid: [
    "kkkkkkkkkkkkkk",
    "kgGggGggggGggk",
    "kgggggGgggggGk",
    "kdgdDdgddgdDdk",
    "kddDddddDdddDk",
    "kdDdddDdddDddk",
    "kddddDddddddDk",
    "kDdddddDddDddk",
    "kddDdddddDdddk",
    "kddddDdddddDdk",
    "kdDddddDdddddk",
    "kkkkkkkkkkkkkk",
  ],
  palette: { k: OUTLINE, g: "#4aa83a", G: "#6ad04a", d: "#8a5a32", D: "#6a4222" },
};
export const TNT_BLOCK: PixelSprite = {
  grid: [
    "kkkkkkkkkkkkkk",
    "krrRrrrrRrrrrk",
    "krrRrrrrRrrrrk",
    "kbbbwbwwbwbbbk",
    "kwbwwbbwbwwbwk",
    "kwbwwbwbbwwbwk",
    "kwbwwbwwbwwbwk",
    "kwwwwwwwwwwwwk",
    "krrRrrrrRrrrrk",
    "krrRrrrrRrrrrk",
    "krrRrrrrRrrrrk",
    "kkkkkkkkkkkkkk",
  ],
  palette: { k: OUTLINE, r: "#d42a2a", R: "#9a1a1a", w: "#f0f0f0", b: "#1a1a1a" },
};
export const CRAFT_BLOCK: PixelSprite = {
  grid: [
    "kkkkkkkkkkkkkk",
    "kWWWWWWWWWWWWk",
    "kWnnWnnWnnWnnk",
    "kWnnWnnWnnWnnk",
    "kWWWWWWWWWWWWk",
    "kppppppppppppk",
    "kpPsspppPsspPk",
    "kpPsspppPsspPk",
    "kpppppppppppPk",
    "kPpppPpppPpppk",
    "kpppppppppppPk",
    "kkkkkkkkkkkkkk",
  ],
  palette: { k: OUTLINE, W: "#a8763a", n: "#6a4422", p: "#b8844a", P: "#8a5a2a", s: "#c8c8d0" },
};
export const TRUCK: PixelSprite = {
  grid: [
    "kkkkkkkkkkkkkkkkkkkkk.......",
    "kwwwwwwwwwwwwwwwwwwwk.......",
    "kwwrrrrrrrrrrrrrrwwwkkkkkk..",
    "kwwrrrrrrrrrrrrrrwwwkbbbbk..",
    "kwwwwwwwwwwwwwwwwwwwkbbbbbk.",
    "kwwwwwwwwwwwwwwwwwwwkbbbbbbk",
    "kwwwwwwwwwwwwwwwwwwwkrrrrrrk",
    "kwwwwwwwwwwwwwwwwwwwkrrrrrrk",
    "kssssssssssssssssssskrrrrryk",
    "kkkkkkkkkkkkkkkkkkkkkkkkkkkk",
    "..kggk.kggk......kggk..kggk.",
    "..kkkk.kkkk......kkkk..kkkk.",
  ],
  palette: { k: OUTLINE, w: "#e8e8ec", r: "#2a6ad4", b: "#9fd8ff", s: "#8a8a92", g: "#3a3a42", y: "#ffd23f" },
};

// The Sword God, now a playable hero, looks just like the dojo boss.
HERO_SPRITES.swordgod = SWORD_GOD;

/** MOVING CASTLE: a ramshackle walking castle on bird legs. */
export const MOVING_CASTLE: PixelSprite = {
  grid: [
    "......kk......kk........",
    ".....kssk....kssk.......",
    ".....kssk..kkkssk..kk...",
    "....kkbbkkkrrkbbk.kssk..",
    "...kbbbbbbkrrkbbbkkssk..",
    "..kbbmmbbbbkkbbbbbbbbk..",
    ".kbbmmmmbbbbbbbbmmbbbbk.",
    ".kbbbmmbbbwwwwbbmmbbbbk.",
    "kbbgbbbbbwwyywwbbbbgbbbk",
    "kbgggbbbbwyooywbbbbggbbk",
    "kbbgbbbbbwwyywwbbbbbbbbk",
    "kbbbbbbmmbwwwwbbmmbbbbk.",
    ".kbbbbbmmbbbbbbbmmbbbk..",
    "..kbbbbbbbbbbbbbbbbbk...",
    "...kkbbbbbbbbbbbbbkk....",
    ".....kkkbbbbbbbkkk......",
    "......k.kk..kk.k........",
    ".....kl.kl..kl.lk.......",
    "....kl..kl..kl..lk......",
    "...kl...kl..kl...lk.....",
    "..kffk.kffk.kffk.kffk...",
    "..kkkk.kkkk.kkkk.kkkk...",
  ],
  palette: { k: OUTLINE, s: "#5a5a64", b: "#8a7a6a", m: "#6a5a4a", r: "#c4452a", w: "#3a2a20", y: "#ffd23f", o: "#ff7a1a", g: "#4a8a5a", l: "#c8a45a", f: "#e8b84a" },
};

/** TROJAN HORSE: a big wooden horse on a wheeled platform. */
export const TROJAN_HORSE: PixelSprite = {
  grid: [
    "..................kkk.....",
    ".................kbbbk....",
    "................kbbbbbk...",
    "...............kbbwbbbbk..",
    "...............kbbbbbbbbk.",
    "..............kbbbbkkbbbbk",
    ".............kbbbbk..kkkk.",
    ".............kbbbk........",
    "............kbbbbk........",
    ".kkk.......kbbbbbk........",
    "kddk......kbbbbbbk........",
    "kdk.kkkkkkbbbbbbbk........",
    "kdkkbbbbbbbbbbbbbk........",
    ".kkbbbbbbbbbbbbbbk........",
    "..kbbdbbbbdbbbbdbk........",
    "..kbbbbbbbbbbbbbbk........",
    "..kbbbbbbbbbbbbbbk........",
    "..kbbdbbbbdbbbbdbk........",
    "...kbbbbbbbbbbbbk.........",
    "...kbbk.kbbk.kbbk.........",
    "...kbbk.kbbk.kbbk.........",
    "...kbbk.kbbk.kbbk.........",
    ".kkkkkkkkkkkkkkkkkk.......",
    ".kssssssssssssssssk.......",
    ".kkkkkkkkkkkkkkkkkk.......",
    "..kgk..kgk..kgk..kgk......",
    "...k....k....k....k.......",
  ],
  palette: { k: OUTLINE, b: "#a8743a", d: "#7a4e22", w: "#f2e6c8", s: "#6a5a4a", g: "#3a3a42" },
};

/** HEAL TOTEM: a wooden crucifix on a rocky mound: Christ with a crown of thorns, loincloth and
 * nailed hands and feet, a golden halo behind his head and the INRI plaque on top. */
export const HEAL_TOTEM: PixelSprite = {
  grid: [
    "...........kkkkkkk...........",
    "..........kpppppppk..........",
    "..........kprprrrpk..........",
    "..........kpppppppk..........",
    "..........klwGggwdk..........",
    "..........kGGGggggk..........",
    ".........kGGTwTdTggk.........",
    ".........kGTtTtttTgk.........",
    "........kGklhSsShdkgk........",
    ".kkkkkkkkgklhzszhdkgkkkkkkkk.",
    "kdsdlllllgllhsSshllgllllldsdk",
    "kdnsdddwdgwlhbzbhdwgwwddksndk",
    "kdSSsssdddglhbbbhdgdkdsssSSdk",
    "kwddSSSsssgghhbhhggsssSSSddwk",
    "kdddkkkSSSsSsssssSsSSSkkkdddk",
    ".kkkkkkkkkSSsssssSSkkkkkkkkk.",
    "..........kdsSsSSkk..........",
    "..........kdSsssSkk..........",
    "..........kdssSzSkk..........",
    "..........kdSsssSkk..........",
    "..........kdsSssSkk..........",
    "..........kdcCcCcck..........",
    "..........kdccCccCk..........",
    "..........kdcCcCcck..........",
    "..........kdcCCCcCk..........",
    "..........kldszSdkk..........",
    "..........kldsSSddk..........",
    "..........kldsdSddk..........",
    "..........kldssSddk..........",
    "..........kldssSddk..........",
    "..........kldSsSddk..........",
    "..........klwdsdwdk..........",
    "..........kldsnsddk..........",
    "..........klldddldk..........",
    ".........kklddddddkk.........",
    "......kkkmMmmmmmmMmmkkk......",
    "....kkmmmmmmMmmMmmmmmmmkk....",
    "..kkmmmmMmmmmmmmmmmmMmmmmkk..",
    ".kmmmMmmmmmmmMmmmmmmmmmMmmmk.",
    "..kkkkkkkkkkkkkkkkkkkkkkkkk..",
  ],
  palette: {
    k: OUTLINE, l: "#a8743a", w: "#7e5230", d: "#56361c", p: "#efe2bc", r: "#9a2a20", g: "#ffd23f", G: "#fff3b0",
    h: "#4a2e1c", b: "#5a3822", s: "#f0c49a", S: "#c89068", z: "#8e5a40", t: "#6e7034", T: "#8c8a44",
    c: "#f4eedc", C: "#c8bc9c", n: "#8a8a92", m: "#8c8a94", M: "#5e5c68",
  },
};

/** GIANT PALM: Hanuman's huge golden hand, coming down palm first. */
export const GIANT_PALM: PixelSprite = {
  grid: [
    ".....kk.kk.kk.......",
    "....kyykyykyyk......",
    "....kyykyykyyk.kk...",
    "....kyykyykyykkyyk..",
    "....kyykyykyykyyk...",
    ".kk.kyykyykyykyyk...",
    "kyyk.kyyyyyyyyyyk...",
    "kyyykkyyyyyyyyyyk...",
    ".kyyyyyyyyyyyyyyk...",
    "..kyyyyyyoyyyyyk....",
    "...kyyyyyyyyyyyk....",
    "....kyyyyyyyyyk.....",
    ".....kyyyyyyyyk.....",
    ".....krrrrrrrrk.....",
    ".....kyyyyyyyyk.....",
    ".....kyyyyyyyyk.....",
  ],
  palette: { k: OUTLINE, y: "#f2c23a", o: "#d89a2a", r: "#d0402a" },
};

/** BAT FORM: the vampire as a big red-eyed bat. */
export const BAT_FORM: PixelSprite = {
  grid: [
    "k..............k",
    "kk....k..k....kk",
    "kbk...kkkk...kbk",
    "kbbk.kbbbbk.kbbk",
    "kbbbkbrbbrbkbbbk",
    "kbbbbbbbbbbbbbbk",
    ".kbbbbbwwbbbbbk.",
    ".kbbkbbbbbbkbbk.",
    "..kbk.kbbk.kbk..",
    "...k...kk...k...",
  ],
  palette: { k: OUTLINE, b: "#3a2440", r: "#ff2a3a", w: "#f2f2f2" },
};

/** MOTORCYCLE: the Hopper Rider's bike (drawn under him). */
export const MOTORBIKE: PixelSprite = {
  grid: [
    "...........kk.......",
    "..........kssk......",
    ".kkk.....kggk.......",
    "kgggkkkkkgggkkk.....",
    "kgrrrrrrrrrrrrrk....",
    ".kkrrrrrrrrrrrrrk...",
    ".kkkkkkkkkkkkkkkkk..",
    "kkkk..........kkkk..",
    "ksskk........ksskk..",
    "kswsk........kswsk..",
    "ksskk........ksskk..",
    ".kkk..........kkk...",
  ],
  palette: { k: OUTLINE, g: "#3aa84a", r: "#d0402a", s: "#5a5a62", w: "#c8c8d0" },
};

/** KNIFE STORM: a thrown knife (points right). */
export const KNIFE_SHOT: PixelSprite = {
  grid: [
    "kk.......",
    "bbkwwwwk.",
    "kk.kkkkwk",
  ],
  palette: { k: OUTLINE, b: "#7a4e22", w: "#e8e8ec" },
};

/** RUBBER PUNCH: a big fist. */
export const FIST_SHOT: PixelSprite = {
  grid: [
    ".kkkkk.",
    "kssssk.",
    "ksksksk",
    "ksssssk",
    "ksksssk",
    "kssssk.",
    ".kkkk..",
  ],
  palette: { k: OUTLINE, s: "#f0b88a" },
};

/** STAR SHOT: a small glowing star. */
/** The Echo Mite's sonic blast: rings of sound. */
export const SONIC_SHOT: PixelSprite = {
  grid: [
    ".ww....",
    "..ww.c.",
    "...w..c",
    "...w..c",
    "...w..c",
    "..ww.c.",
    ".ww....",
  ],
  palette: { w: "#f2f4f8", c: "#3aff7a" },
};

export const STAR_SHOT: PixelSprite = {
  grid: [
    "..y..",
    ".ywy.",
    "ywwwy",
    ".ywy.",
    "..y..",
  ],
  palette: { y: "#ffd23f", w: "#fff8d0" },
};

export const ARROW_SHOT: PixelSprite = {
  grid: [
    "f.......",
    ".fwwwwwa",
    "f.......",
  ],
  palette: { f: "#e8e0c8", w: "#8a5a2b", a: "#c8d0d8" },
};

export const BIG_ARROW: PixelSprite = {
  grid: [
    "ff.........y.",
    ".ffwwwwwwwyay",
    "ff.........y.",
  ],
  palette: { f: "#fff4a8", w: "#b07a3b", a: "#ffffff", y: "#ffd23f" },
};

export const SHURIKEN: PixelSprite = {
  grid: [
    "..s..",
    "..ss.",
    "sssss",
    ".ss..",
    "..s..",
  ],
  palette: { s: "#b8c4d0" },
};

export const LEAF_SHOT: PixelSprite = {
  grid: [
    "..gg.",
    ".gLgg",
    "gLgg.",
    ".gg..",
  ],
  palette: { g: "#3fbf4a", L: "#a8f07a" },
};

export const LEAF_STORM: PixelSprite = {
  grid: [
    ".g..L..",
    "..gg..g",
    "L.gLg..",
    "..gg.L.",
    "g..L.g.",
  ],
  palette: { g: "#2fa83a", L: "#b8f08a" },
};

export const BLUE_BOLT: PixelSprite = {
  grid: [
    ".bb.",
    "bwwb",
    "bwwb",
    ".bb.",
  ],
  palette: { b: "#2a8aff", w: "#d8f0ff" },
};

export const TREE: PixelSprite = {
  grid: [
    "....gggg....",
    "..ggLgggggg.",
    ".gggggLggggg",
    "ggLggggggLgg",
    "gggggggggggg",
    ".ggggLgggggg",
    "..gggggggLg.",
    "....gttg....",
    ".....tt.....",
    ".....tt.....",
    "....tttt....",
  ],
  palette: { g: "#2f9e3a", L: "#7fdc5a", t: "#7a4a22" },
};

export const JUGGLE_BALL: PixelSprite = {
  grid: [
    ".rr.",
    "rwry",
    "ryyy",
    ".yy.",
  ],
  palette: { r: "#e83a5a", y: "#ffd23f", w: "#ffffff" },
};

export const PEBBLE: PixelSprite = {
  grid: [
    ".bb.",
    "bLbb",
    "bbbd",
    ".dd.",
  ],
  palette: { b: "#8a6a4a", L: "#b8946a", d: "#5a4030" },
};

export const ICE_SHARD: PixelSprite = {
  grid: [
    "....bb.",
    "bbwwwwb",
    "....bb.",
  ],
  palette: { b: "#5ab8ff", w: "#e8f8ff" },
};

export const AXE_SPIN: PixelSprite = {
  grid: [
    ".ss...",
    "sssw..",
    "ssswb.",
    ".s..b.",
    "....b.",
    "....b.",
  ],
  palette: { s: "#c8d0d8", w: "#ffffff", b: "#7a4a22" },
};

export const FIRE_BOLT: PixelSprite = {
  grid: [
    "..rr..",
    ".roor.",
    "royyor",
    "royyor",
    ".roor.",
    "..rr..",
  ],
  palette: { r: "#e8341a", o: "#ff8a1a", y: "#fff07a" },
};

export const EMBER: PixelSprite = {
  grid: [
    ".o.",
    "oyo",
    ".o.",
  ],
  palette: { o: "#ff6a1a", y: "#fff07a" },
};

// STONE WALL rocks: a standing slab seen from the front-top (lit top face, shaded front), 12x16.
// Three looks, picked by the rock's HP: whole, cracked, and chipped/crumbling (fix 2026-12-12).
const ROCK_PAL = { k: OUTLINE, T: "#c4b394", t: "#e2d6b4", L: "#a8946f", b: "#86735a", m: "#9c8869", d: "#5e4d3a", c: "#2a1d14", g: "#6f8f3e" };
export const ROCK_WALL: PixelSprite = {
  grid: [
    "..kkkkkkkk..",
    ".kTTtTTTTTk.",
    "kTTTTTTtTTTk",
    "kTtTTTTTTTTk",
    "kLLLLLLLLLLk",
    "kbbmbbbbbbdk",
    "kbbbbbbmbbdk",
    "kbbbbbbbbbdk",
    "kbmbbbbbbbdk",
    "kbbbbbmbbbdk",
    "kbbbbbbbbbdk",
    "kbbbmbbbbmdk",
    "kbbbbbbbbbdk",
    "kgdbbbbbbddk",
    ".kddddddddk.",
    "..kkkkkkkk..",
  ],
  palette: ROCK_PAL,
};
export const ROCK_WALL_CRACKED: PixelSprite = {
  grid: [
    "..kkkkkkkk..",
    ".kTTtTTcTTk.",
    "kTTTTTTcTTTk",
    "kTtTTTcTTTTk",
    "kLLLLLcLLLLk",
    "kbbmbbcbbbdk",
    "kbbbbcbmbbdk",
    "kbbbbcbbbbdk",
    "kbmbbbcbbbdk",
    "kbcbbbcbbbdk",
    "kbbcbcbbbbdk",
    "kbbbcbbbbmdk",
    "kbbbcbbbbbdk",
    "kgdbbbbbbddk",
    ".kddddddddk.",
    "..kkkkkkkk..",
  ],
  palette: ROCK_PAL,
};
export const ROCK_WALL_BROKEN: PixelSprite = {
  grid: [
    "............",
    "....kkkk....",
    "..kkTTtTk...",
    ".kTTTTcTTkk.",
    "kLLLLLcLLLLk",
    "kbbmbcbbcbdk",
    "kbbbbcbmcbdk",
    "kbcbcbbbcbdk",
    "kbmcbbcbbcdk",
    "kbcbbbcbbbdk",
    "kcbcbcbbcbdk",
    "kbbbcbbbcmdk",
    "kbcbcbbcbbdk",
    "kgdbbcbbbddk",
    ".kddddddddk.",
    "..kkkkkkkk..",
  ],
  palette: ROCK_PAL,
};

export const ANVIL: PixelSprite = {
  grid: [
    "dddddddddd.",
    ".gggggggggg",
    "..ggLgggg..",
    "...ggggg...",
    "...ggggg...",
    "..ggggggg..",
    ".ddddddddd.",
  ],
  palette: { g: "#5a5a68", L: "#9a9aa8", d: "#2a2a34" },
};

export const METEOR: PixelSprite = {
  grid: [
    "....yyoo",
    "...yoorr",
    ".ddddorr",
    "dbbbbdr.",
    "dbLbbbd.",
    "dbbbbbd.",
    "dbbbbd..",
    ".dddd...",
  ],
  palette: { d: "#3a2a2a", b: "#6a4a3a", L: "#9a6a4a", o: "#ff8a1a", y: "#fff07a", r: "#e8341a" },
};

export const JACK_BOX: PixelSprite = {
  grid: [
    "pppppppp",
    "pyyyyyyp",
    "pyrpprpp",
    "pyprrpyp",
    "pyprrpyp",
    "pyrpprpp",
    "pyyyyyyp",
    "pppppppp",
  ],
  palette: { p: "#8a3ad8", y: "#ffd23f", r: "#e83a5a" },
};

export const ROCK_STATUE: PixelSprite = {
  grid: [
    "...dddd...",
    "..dbbLbd..",
    ".dbLbbbbd.",
    "dbbbbbbLbd",
    "dbbLbbbbbd",
    "dbbbbbbbbd",
    ".dbbbbLbd.",
    "..dddddd..",
  ],
  palette: { d: "#4a4a50", b: "#8a8a90", L: "#b8b8c0" },
};
