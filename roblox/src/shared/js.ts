// A small JavaScript standard library for Roblox.
// The game's shared code (ported by tools/port-shared.mjs) calls these in place of
// Math, Object, string.slice, array.splice and friends, which roblox-ts does not have.
// Each one behaves like its JavaScript original for the inputs the game uses.

const HttpService = game.GetService("HttpService");

/** JavaScript's ToInt32 (and an unsigned twin) for 32-bit maths. */
function u32(n: number): number {
	return ((math.floor(n) % 4294967296) + 4294967296) % 4294967296;
}

function jsRound(x: number): number {
	return math.floor(x + 0.5);
}

function clampIndex(i: number | undefined, size: number, fallback: number): number {
	if (i === undefined) return fallback;
	i = math.floor(i);
	if (i < 0) return math.max(size + i, 0);
	return math.min(i, size);
}

function numberToString(n: number): string {
	if (n !== n) return "NaN";
	if (n === math.huge) return "Infinity";
	if (n === -math.huge) return "-Infinity";
	if (n === math.floor(n) && math.abs(n) < 1e15) return string.format("%d", n);
	// Shortest form that reads back as the same number, like JavaScript.
	for (let p = 1; p <= 17; p++) {
		const s = string.format(`%.${p}g`, n);
		if (tonumber(s) === n) return s;
	}
	return tostring(n);
}

function str(v: unknown): string {
	if (v === undefined) return "undefined";
	if (typeIs(v, "number")) return numberToString(v);
	if (typeIs(v, "boolean")) return v ? "true" : "false";
	if (typeIs(v, "string")) return v;
	return tostring(v);
}

/** Key order of objects whose order JavaScript would keep (see tools/port-shared.mjs). */
const ORDER = new WeakMap<object, string[]>();

/** o[k] for a key from orderedKeys (numeric keys are stored as numbers in Luau). */
function valueAt(o: object, k: string): unknown {
	const d = o as Record<string | number, unknown>;
	const v = d[k];
	if (v !== undefined) return v;
	const n = tonumber(k);
	return n !== undefined ? d[n] : undefined;
}

function orderedKeys(o: object): string[] {
	// JavaScript lists integer keys first (ascending), then string keys in insertion order.
	const ints: number[] = [];
	for (const [k] of pairs(o as Record<string | number, unknown>)) if (typeIs(k, "number")) ints.push(k);
	table.sort(ints);
	const out: string[] = ints.map((n) => numberToString(n));
	const seen = new Set<string>(out);
	const known = ORDER.get(o);
	if (known) {
		for (const k of known) {
			if (!seen.has(k) && (o as Record<string, unknown>)[k] !== undefined) {
				out.push(k);
				seen.add(k);
			}
		}
	}
	const extra: string[] = [];
	for (const [k] of pairs(o as Record<string, unknown>)) if (typeIs(k, "string") && !seen.has(k)) extra.push(k);
	table.sort(extra);
	for (const k of extra) out.push(k);
	return out;
}

const MathLib = {
	PI: math.pi,
	E: math.exp(1),
	abs: (x: number) => math.abs(x),
	floor: (x: number) => math.floor(x),
	ceil: (x: number) => math.ceil(x),
	round: jsRound,
	trunc: (x: number) => (x < 0 ? math.ceil(x) : math.floor(x)),
	sign: (x: number) => (x > 0 ? 1 : x < 0 ? -1 : x),
	sqrt: (x: number) => math.sqrt(x),
	sin: (x: number) => math.sin(x),
	cos: (x: number) => math.cos(x),
	tan: (x: number) => math.tan(x),
	asin: (x: number) => math.asin(x),
	acos: (x: number) => math.acos(x),
	atan: (x: number) => math.atan(x),
	atan2: (y: number, x: number) => math.atan2(y, x),
	exp: (x: number) => math.exp(x),
	log: (x: number) => math.log(x),
	pow: (x: number, y: number) => x ** y,
	random: () => math.random(),
	hypot: (...xs: number[]) => {
		let s = 0;
		for (const x of xs) s += x * x;
		return math.sqrt(s);
	},
	max: (...xs: number[]) => {
		let m = -math.huge;
		for (const x of xs) {
			if (x !== x) return 0 / 0;
			if (x > m) m = x;
		}
		return m;
	},
	min: (...xs: number[]) => {
		let m = math.huge;
		for (const x of xs) {
			if (x !== x) return 0 / 0;
			if (x < m) m = x;
		}
		return m;
	},
	imul: (a: number, b: number) => {
		a = u32(a);
		b = u32(b);
		const lo = (a % 65536) * b;
		const hi = (math.floor(a / 65536) * (b % 65536)) % 65536;
		return u32(lo + hi * 65536);
	},
};

export const JS = {
	Math: MathLib,
	Infinity: math.huge,
	NaN: 0 / 0,

	Number: {
		isFinite: (x: unknown) => typeIs(x, "number") && x === x && x !== math.huge && x !== -math.huge,
		isInteger: (x: unknown) => typeIs(x, "number") && x === math.floor(x) && x !== math.huge && x !== -math.huge,
		MAX_SAFE_INTEGER: 9007199254740991,
		EPSILON: 2.220446049250313e-16,
	},

	Object: {
		keys: <T extends object>(o: T) => orderedKeys(o) as Array<Extract<keyof T, string>>,
		values: <T extends defined>(o: { [k: string]: T } | Record<string, T> | Partial<Record<string, T>>) => {
			const out: T[] = [];
			for (const k of orderedKeys(o as object)) out.push(valueAt(o as object, k) as T);
			return out;
		},
		entries: <T extends defined>(o: { [k: string]: T } | Record<string, T> | Partial<Record<string, T>>) => {
			const out: [string, T][] = [];
			for (const k of orderedKeys(o as object)) out.push([k, valueAt(o as object, k) as T]);
			return out;
		},
		assign: <T extends object, U extends defined>(target: T, ...sources: U[]): T & U => {
			for (const s of sources) if (s !== undefined) for (const k of orderedKeys(s as unknown as object)) JS.put(target as Record<string, unknown>, k, valueAt(s as unknown as object, k));
			return target as T & U;
		},
		fromEntries: <T extends defined>(entries: ReadonlyArray<readonly [string, T]>) => {
			const out: Record<string, T> = {};
			const order: string[] = [];
			for (const [k, v] of entries) {
				if (out[k] === undefined) order.push(k);
				out[k] = v;
			}
			ORDER.set(out, order);
			return out;
		},
	},

	JSON: {
		stringify: (v: unknown) => HttpService.JSONEncode(v),
		parse: (s: string) => HttpService.JSONDecode(s) as unknown,
	},

	mod: (a: number, b: number) => math.fmod(a, b),
	/** An object literal, with its keys' JavaScript order: literal keys and spread objects, in source order. */
	ordered: <T extends object>(o: T, plan: unknown[]): T => {
		const order: string[] = [];
		const seen = new Set<string>();
		const add = (k: string) => {
			if (!seen.has(k)) {
				seen.add(k);
				order.push(k);
			}
		};
		for (const step of plan) {
			if (typeIs(step, "string")) add(step);
			else if (typeIs(step, "number")) add(tostring(step));
			else if (typeIs(step, "table")) for (const k of orderedKeys(step)) add(k);
		}
		ORDER.set(o, order);
		return o;
	},
	/** obj[key] = value, keeping track of where a new key goes in the key order. */
	put: <V>(o: object, k: unknown, v: V): V => {
		const dict = o as Record<string, unknown>;
		if (typeIs(k, "string") && dict[k] === undefined && v !== undefined) {
			const order = ORDER.get(o);
			if (order) order.push(k);
			else ORDER.set(o, [...orderedKeys(o), k]);
		}
		// "1" and 1 are the same key in JavaScript; Luau keeps integer keys as numbers.
		const n = typeIs(k, "string") ? tonumber(k) : undefined;
		const key = n !== undefined && n === math.floor(n) && numberToString(n) === k ? n : k;
		(dict as Record<string | number, unknown>)[key as string] = v;
		return v;
	},
	toNumber: (v: unknown): number => {
		if (typeIs(v, "number")) return v;
		if (typeIs(v, "boolean")) return v ? 1 : 0;
		if (v === undefined) return 0 / 0;
		if (typeIs(v, "string")) {
			const t = v.match("^%s*(.-)%s*$")[0] as string;
			if (t === "") return 0;
			return tonumber(t) ?? 0 / 0;
		}
		return 0 / 0;
	},
	toStr: str,
	toBool: (v: unknown) => !!v,
	typeOf: (v: unknown) => {
		const t = typeOf(v);
		return t === "nil" ? "undefined" : t === "table" ? "object" : t;
	},
	isNaN: (v: number) => v !== v,
	parseInt: (v: unknown, radix = 10): number => {
		const t = tostring(v);
		const pat = radix === 16 ? "^%s*([-+]?)0?[xX]?(%x+)" : "^%s*([-+]?)(%d+)";
		const [sign, digits] = t.match(pat) as LuaTuple<[string?, string?]>;
		if (digits === undefined) return 0 / 0;
		const n = tonumber(digits, radix) ?? 0 / 0;
		return sign === "-" ? -n : n;
	},
	parseFloat: (v: unknown): number => {
		const [m] = tostring(v).match("^%s*([-+]?%d*%.?%d+[eE]?[-+]?%d*)");
		return tonumber(m) ?? 0 / 0;
	},
	arrayFrom: <T extends defined>(x: ReadonlyArray<T> | JSSet<T>, fn?: (v: T, i: number) => T) => {
		const arr = x instanceof JSSet ? x.values() : [...(x as ReadonlyArray<T>)];
		return fn ? arr.map((v, i) => fn(v, i)) : arr;
	},
	isArray: (v: unknown): v is unknown[] => {
		if (!typeIs(v, "table")) return false;
		if ((v as unknown[])[0] !== undefined) return true;
		const [k] = next(v as Record<string, unknown>);
		return k === undefined;
	},
	zeros: (n = 0) => {
		const out: number[] = [];
		for (let i = 0; i < n; i++) out.push(0);
		return out;
	},
	filled: <const T extends defined>(n: number, v: T) => {
		const out: T[] = [];
		for (let i = 0; i < n; i++) out.push(v);
		return out;
	},
	newArray: (n = 0): never => {
		error(`Array(${n}) with holes is not supported on Roblox; use Array(n).fill(v)`);
	},
	setLength: <T extends defined>(a: T[], n: number) => {
		while (a.size() > n) a.pop();
	},

	// ---------- arrays ----------
	arr_pushAll: <T extends defined>(a: T[], items: T[]) => {
		for (const it of items) a.push(it);
		return a.size();
	},
	arr_unshiftAll: <T extends defined>(a: T[], items: T[]) => {
		for (let i = items.size() - 1; i >= 0; i--) a.unshift(items[i]);
		return a.size();
	},
	arr_includes: <T extends defined>(a: ReadonlyArray<T>, v: T) => a.includes(v),
	arr_indexOf: <T extends defined>(a: ReadonlyArray<T>, v: T, from = 0) => {
		for (let i = math.max(from, 0); i < a.size(); i++) if (a[i] === v) return i;
		return -1;
	},
	arr_join: <T extends defined>(a: ReadonlyArray<T>, sep = ",") => {
		const parts: string[] = [];
		for (let i = 0; i < a.size(); i++) parts.push(a[i] === undefined ? "" : str(a[i]));
		return parts.join(sep);
	},
	arr_slice: <T extends defined>(a: ReadonlyArray<T>, s?: number, e?: number) => {
		const n = a.size();
		const from = clampIndex(s, n, 0);
		const to = clampIndex(e, n, n);
		const out: T[] = [];
		for (let i = from; i < to; i++) out.push(a[i]);
		return out;
	},
	arr_splice: <T extends defined>(a: T[], start: number, count?: number, ...items: T[]) => {
		const n = a.size();
		const from = clampIndex(start, n, 0);
		const del = count === undefined ? n - from : math.max(0, math.min(math.floor(count), n - from));
		const removed: T[] = [];
		for (let i = 0; i < del; i++) removed.push(a[from + i]);
		const tail: T[] = [];
		for (let i = from + del; i < n; i++) tail.push(a[i]);
		while (a.size() > from) a.pop();
		for (const it of items) a.push(it);
		for (const it of tail) a.push(it);
		return removed;
	},
	arr_reverse: <T extends defined>(a: T[]) => {
		const n = a.size();
		for (let i = 0; i < math.floor(n / 2); i++) {
			const t = a[i];
			a[i] = a[n - 1 - i];
			a[n - 1 - i] = t;
		}
		return a;
	},
	arr_fill: <T extends defined>(a: T[], v: T, s?: number, e?: number) => {
		const n = a.size();
		const from = clampIndex(s, n, 0);
		const to = clampIndex(e, n, n);
		for (let i = from; i < to; i++) a[i] = v;
		return a;
	},
	arr_sort: <T extends defined>(a: T[], cmp?: (x: T, y: T) => number) => {
		// Stable merge sort, like modern JavaScript (table.sort is not stable).
		const n = a.size();
		const compare = cmp ?? ((x: T, y: T) => (str(x) < str(y) ? -1 : str(x) > str(y) ? 1 : 0));
		let src = [...a];
		let dst: T[] = [];
		for (let width = 1; width < n; width *= 2) {
			dst = [];
			for (let lo = 0; lo < n; lo += 2 * width) {
				const mid = math.min(lo + width, n);
				const hi = math.min(lo + 2 * width, n);
				let i = lo;
				let j = mid;
				while (i < mid && j < hi) {
					if (compare(src[j], src[i]) < 0) dst.push(src[j++]);
					else dst.push(src[i++]);
				}
				while (i < mid) dst.push(src[i++]);
				while (j < hi) dst.push(src[j++]);
			}
			src = dst;
		}
		for (let i = 0; i < n; i++) a[i] = src[i];
		return a;
	},

	// ---------- strings (0-based, like JavaScript) ----------
	str_slice: (s: string, from?: number, to?: number) => {
		const n = s.size();
		const a = clampIndex(from, n, 0);
		const b = clampIndex(to, n, n);
		return b > a ? string.sub(s, a + 1, b) : "";
	},
	str_startsWith: (s: string, p: string) => string.sub(s, 1, p.size()) === p,
	str_endsWith: (s: string, p: string) => p.size() === 0 || string.sub(s, -p.size()) === p,
	str_includes: (s: string, p: string) => string.find(s, p, 1, true)[0] !== undefined,
	str_indexOf: (s: string, p: string) => {
		const [i] = string.find(s, p, 1, true);
		return i === undefined ? -1 : i - 1;
	},
	str_toUpperCase: (s: string) => string.upper(s),
	str_toLowerCase: (s: string) => string.lower(s),
	str_trim: (s: string) => s.match("^%s*(.-)%s*$")[0] as string,
	str_split: (s: string, sep: string) => string.split(s, sep),
	str_padStart: (s: string, n: number, pad = " ") => {
		while (s.size() < n) s = pad + s;
		return string.sub(s, s.size() - n + 1);
	},
	str_repeat: (s: string, n: number) => string.rep(s, n),
	str_charAt: (s: string, i: number) => string.sub(s, i + 1, i + 1),
	str_charCodeAt: (s: string, i: number) => string.byte(s, i + 1)[0] ?? 0,

	// ---------- numbers ----------
	num_toFixed: (n: number, digits = 0) => string.format(`%.${digits}f`, n),
	num_toString: (n: number, radix = 10) => {
		if (radix === 10) return numberToString(n);
		const digits = "0123456789abcdefghijklmnopqrstuvwxyz";
		let int = math.floor(math.abs(n));
		let frac = math.abs(n) - int;
		let out = "";
		do {
			out = string.sub(digits, (int % radix) + 1, (int % radix) + 1) + out;
			int = math.floor(int / radix);
		} while (int > 0);
		if (frac > 0) {
			out += ".";
			for (let i = 0; i < 12 && frac > 0; i++) {
				frac *= radix;
				const d = math.floor(frac);
				out += string.sub(digits, d + 1, d + 1);
				frac -= d;
			}
		}
		return n < 0 ? "-" + out : out;
	},
};


/**
 * JavaScript's Map: remembers insertion order (Luau tables do not), and forEach sees
 * entries added during the loop and skips ones deleted. keys/values/entries return
 * arrays (a snapshot) instead of iterators.
 */
export class JSMap<K extends defined, V> {
	private order: K[] = [];
	private live: boolean[] = [];
	private slot = new Map<K, number>();
	private vals = new Map<K, V>();
	private count = 0;
	private holes = 0;
	private looping = 0;

	constructor(entries?: ReadonlyArray<readonly [K, V]>) {
		if (entries) for (const [k, v] of entries) this.set(k, v);
	}
	size() {
		return this.count;
	}
	has(k: K) {
		return this.slot.has(k);
	}
	get(k: K): V | undefined {
		return this.vals.get(k);
	}
	set(k: K, v: V) {
		if (!this.slot.has(k)) {
			this.slot.set(k, this.order.size());
			this.order.push(k);
			this.live.push(true);
			this.count++;
		}
		if (v === undefined) this.vals.delete(k);
		else this.vals.set(k, v);
		return this;
	}
	delete(k: K) {
		const i = this.slot.get(k);
		if (i === undefined) return false;
		this.slot.delete(k);
		this.vals.delete(k);
		this.live[i] = false;
		this.count--;
		this.holes++;
		if (this.looping === 0 && this.holes > 16 && this.holes * 2 > this.order.size()) this.compact();
		return true;
	}
	clear() {
		this.order = [];
		this.live = [];
		this.slot.clear();
		this.vals.clear();
		this.count = 0;
		this.holes = 0;
	}
	forEach(cb: (v: V, k: K, m: JSMap<K, V>) => void) {
		this.looping++;
		const order = this.order;
		let i = -1;
		while (++i < order.size()) {
			if (!this.live[i] || this.order !== order) continue;
			const k = order[i];
			cb(this.vals.get(k) as V, k, this);
		}
		this.looping--;
	}
	keys() {
		const out: K[] = [];
		for (let i = 0; i < this.order.size(); i++) if (this.live[i]) out.push(this.order[i]);
		return out;
	}
	values() {
		const out: V[] = [];
		for (let i = 0; i < this.order.size(); i++) if (this.live[i]) out[out.size()] = this.vals.get(this.order[i]) as V;
		return out;
	}
	entries() {
		const out: [K, V][] = [];
		for (let i = 0; i < this.order.size(); i++) if (this.live[i]) out.push([this.order[i], this.vals.get(this.order[i]) as V]);
		return out;
	}
	private compact() {
		const order: K[] = [];
		for (let i = 0; i < this.order.size(); i++) if (this.live[i]) order.push(this.order[i]);
		this.order = order;
		this.live = order.map(() => true);
		this.slot.clear();
		for (let i = 0; i < order.size(); i++) this.slot.set(order[i], i);
		this.holes = 0;
	}
}

/** JavaScript's Set (insertion-ordered), built on JSMap. */
export class JSSet<T extends defined> {
	private m = new JSMap<T, true>();
	constructor(items?: ReadonlyArray<T>) {
		if (items) for (const it of items) this.m.set(it, true);
	}
	size() {
		return this.m.size();
	}
	has(v: T) {
		return this.m.has(v);
	}
	add(v: T) {
		this.m.set(v, true);
		return this;
	}
	delete(v: T) {
		return this.m.delete(v);
	}
	clear() {
		this.m.clear();
	}
	forEach(cb: (v: T, v2: T, s: JSSet<T>) => void) {
		this.m.forEach((_, k) => cb(k, k, this));
	}
	values() {
		return this.m.keys();
	}
	keys() {
		return this.m.keys();
	}
	entries() {
		return this.m.keys().map((k) => [k, k] as [T, T]);
	}
}
