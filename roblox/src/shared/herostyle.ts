// Each hero's effect colours and pictures: heroFx.ts heroFxStyle, with its regular expressions as Lua patterns.
import { heroOf } from "shared/gen/game";
// ------------------------------------------------------------------ hero styles (heroFx.ts)

export interface HeroFxStyle {
	color: number;
	core: number;
	attack: string;
	bits: string[];
	ring: string;
}

// The web game reads a hero's element from words in its name, skills and blurb. Words starting with
// "=" must be whole words, "<" must start a word, ">" must end one.
const ELEMENTS: { words: string[]; color: number; core: number; bits: string[]; ring: string; attack?: string }[] = [
	{ words: ["=heal", "=healer", "=medic", "=holy", "=angel", "=saint", "=priest", "=paladin", "=cherry"], color: 0xffe27a, core: 0xfffbe0, bits: ["fx_star_06", "fx_symbol_01"], ring: "fx_light_02" },
	{ words: ["=fire", "flame", "burn", "blaze", "magma", "pyro", "ember", "meteor", "phoenix", "lava", "inferno", "akainu", "rengoku", "=ace"], color: 0xff6a1a, core: 0xffe0a0, bits: ["fx_flame_05", "fx_fire_01"], ring: "fx_circle_02", attack: "fx_scorch_01" },
	{ words: ["=ice", "frost", "cryo", "snow", "freez", "blizzard", "glacier", "aokiji"], color: 0x7ae0ff, core: 0xeafcff, bits: ["fx_star_06", "fx_flare_01"], ring: "fx_circle_02" },
	{ words: ["lightning", "thunder", "volt", "<bolt", "electric", "zap", "static", "kirin"], color: 0xffe23a, core: 0xffffd0, bits: ["fx_spark_01", "fx_spark_05"], ring: "fx_circle_02", attack: "fx_spark_01" },
	{ words: ["blood", "vampire", "crimson"], color: 0xff2a3a, core: 0xffb0b0, bits: ["fx_scorch_01", "fx_star_06"], ring: "fx_magic_01" },
	{ words: ["shadow", "dark", "curse", "demon", "void", "death", "soul", "reaper", "ghoul", "necro", "abyss", "hollow", "ninja"], color: 0xa04aff, core: 0xe8c8ff, bits: ["fx_twirl_01", "fx_smoke_07"], ring: "fx_magic_01" },
	{ words: ["water", "=sea", "wave", "ocean", "rain", "tide", "fishman", "jinbe"], color: 0x3a9aff, core: 0xd0f0ff, bits: ["fx_circle_05", "fx_star_06"], ring: "fx_circle_02" },
	{ words: ["tree", "leaf", "plant", "druid", "moss", "nature", "jungle", "forest", "flower", "vine", "wood style", "toad", "sage"], color: 0x5ae05a, core: 0xe0ffd0, bits: ["fx_star_06", "fx_magic_05"], ring: "fx_magic_01" },
	{ words: ["wind", "storm", "hurricane", "tornado", "=air", "=sky", "gale", "cyclone"], color: 0xa8fff0, core: 0xffffff, bits: ["fx_twirl_01", "fx_trace_04"], ring: "fx_twirl_01" },
	{ words: ["rock", "stone", "earth", "sand", "golem", "quake", "titan", "geo", "mountain", "iron", "anvil", "smith"], color: 0xd0a060, core: 0xfff0d0, bits: ["fx_dirt_02", "fx_smoke_07"], ring: "fx_circle_02" },
	{ words: ["robot", "laser", "cyber", "plasma", "tech", "hacker", "machine", "mecha", "cyborg", "android", "gadget", "beam", "genos"], color: 0x3affd0, core: 0xe0fff8, bits: ["fx_spark_05", "fx_flare_01"], ring: "fx_circle_02" },
	{ words: ["time", "chrono", "portal", "space", "cosmic", "galaxy", "star>", "gravity", "dimension", "world"], color: 0x9a8aff, core: 0xf0eaff, bits: ["fx_star_08", "fx_magic_03"], ring: "fx_magic_01" },
	{ words: ["poison", "venom", "toxic", "insect", "snake", "acid"], color: 0xb0ff3a, core: 0xf0ffd0, bits: ["fx_smoke_07", "fx_circle_05"], ring: "fx_magic_01" },
	{ words: ["light>", "sun", "solar", "radiant", "glow"], color: 0xfff07a, core: 0xffffff, bits: ["fx_star_09", "fx_flare_01"], ring: "fx_light_02" },
];

const BY_ATTACK: Record<string, { attack: string; bits: string[]; ring: string }> = {
	punch: { attack: "fx_star_08", bits: ["fx_star_06", "fx_dirt_02"], ring: "fx_circle_02" },
	sword: { attack: "fx_slash_03", bits: ["fx_star_06", "fx_scratch_01"], ring: "fx_circle_02" },
	rifle: { attack: "fx_muzzle_02", bits: ["fx_flare_01", "fx_smoke_07"], ring: "fx_circle_02" },
	lightning: { attack: "fx_spark_01", bits: ["fx_spark_05", "fx_star_06"], ring: "fx_circle_02" },
	magic: { attack: "fx_magic_05", bits: ["fx_star_06", "fx_magic_03"], ring: "fx_magic_01" },
	flame: { attack: "fx_scorch_01", bits: ["fx_flame_05", "fx_fire_01"], ring: "fx_circle_02" },
};

const OVERRIDES: Record<string, Partial<HeroFxStyle>> = {
	bakugo: { color: 0xff8a2a, core: 0xfff0c0, bits: ["fx_fire_01", "fx_smoke_07"], ring: "fx_circle_02" },
	deku: { color: 0x5aff7a, core: 0xe8ffe8, bits: ["fx_spark_01", "fx_spark_05"] },
	killua: { color: 0x7ad8ff, core: 0xffffff },
	gojo: { color: 0x4aa8ff, core: 0xe0f4ff },
	gaara: { color: 0xd8b070, core: 0xe6c88a, bits: ["fx_dirt_02", "fx_smoke_07"], ring: "fx_circle_02" },
	piarre: { color: 0x3a9aff, core: 0xdff0ff, bits: ["fx_spark_01", "fx_star_06"], ring: "fx_circle_02" },
	omni: { color: 0x5aff6a, core: 0xe8ffe8, bits: ["fx_spark_05", "fx_star_06"], ring: "fx_circle_02" },
};

function hasWord(text: string, w: string): boolean {
	const first = w.sub(1, 1);
	if (first === "=") return string.find(text, `%f[%w]${w.sub(2)}%f[%W]`)[0] !== undefined;
	if (first === "<") return string.find(text, `%f[%w]${w.sub(2)}`)[0] !== undefined;
	if (w.sub(-1) === ">") return string.find(text, `${w.sub(1, -2)}%f[%W]`)[0] !== undefined;
	return string.find(text, w, 1, true)[0] !== undefined;
}


const fromColor = (c: Color3) => (math.round(c.R * 255) << 16) | (math.round(c.G * 255) << 8) | math.round(c.B * 255);

const styles = new Map<string, HeroFxStyle>();
export function heroFxStyle(id: string): HeroFxStyle {
	const cached = styles.get(id);
	if (cached) return cached;
	const hero = heroOf(id);
	const texts = [`${id} ${hero.name}`, `${hero.skill?.name ?? ""} ${hero.skill2?.name ?? ""}`, hero.blurb ?? ""].map((t) => t.lower());
	const base = BY_ATTACK[hero.attack] ?? BY_ATTACK.magic;
	let el: (typeof ELEMENTS)[number] | undefined;
	for (const t of texts) {
		el = ELEMENTS.find((e) => e.words.some((w) => hasWord(t, w)));
		if (el) break;
	}
	let s: HeroFxStyle;
	if (el) s = { color: el.color, core: el.core, attack: hero.attack === "sword" || hero.attack === "punch" || hero.attack === "rifle" ? base.attack : el.attack ?? base.attack, bits: el.bits, ring: el.ring };
	else {
		let h = 0;
		for (let i = 1; i <= id.size(); i++) h = (h * 31 + string.byte(id, i)[0]) % 4294967296;
		const hue = (h % 360) / 360;
		s = { color: fromColor(Color3.fromHSV(hue, 0.65, 1)), core: fromColor(Color3.fromHSV(hue, 0.15, 1)), ...base };
	}
	const over = OVERRIDES[id];
	if (over) s = { ...s, ...over };
	styles.set(id, s);
	return s;
}

