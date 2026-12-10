// Ports the game's shared TypeScript (../shared/*.ts: hero data, rules, the whole
// RiftSim simulation) to roblox-ts, so Roblox runs the very same game code.
//
// roblox-ts compiles TypeScript to Luau, but it has no JavaScript standard library:
// no Math, no string.slice, arrays use .size() instead of .length, and so on.
// This script reads the original files with the TypeScript type checker and
// rewrites only those spots into calls to src/shared/js.ts, a small JavaScript
// compatibility layer written for Roblox. The game logic itself is untouched.
//
// Output: src/shared/gen/*.ts (generated, do not edit; edit ../shared instead).
// Run: node tools/port-shared.mjs   (npm run build runs it first)

import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SHARED = path.resolve(here, "../../shared");
const OUT = path.resolve(here, "../src/shared/gen");

const STAGE = path.resolve(here, "web/stage");
const sharedFiles = fs.readdirSync(SHARED).filter((f) => f.endsWith(".ts")).map((f) => path.join(SHARED, f));
// The web game's effect code, copied out by tools/port-web.mjs (phaser.ts there is only types).
const webFiles = fs.existsSync(STAGE) ? ["webscene.ts", "fx.ts", "herofx.ts"].map((f) => path.join(STAGE, f)).filter((f) => fs.existsSync(f)) : [];
const files = [...sharedFiles, ...webFiles];
const outName = (file) => (file.startsWith(STAGE) ? "web_" + path.basename(file) : path.basename(file));
const fixWebImports = (text) =>
  text
    .replace(/from "(\.\.\/)+shared\/([a-zA-Z0-9]+)"/g, 'from "./$2"')
    .replace(/from "\.\/phaser"/g, 'from "../webphaser"')
    .replace(/from "\.\/(fx|herofx|webscene)"/g, 'from "./web_$1"');
const program = ts.createProgram(files, {
  target: ts.ScriptTarget.ES2022,
  lib: ["lib.es2022.d.ts"],
  strict: true,
  noEmit: true,
  skipLibCheck: true,
});
const checker = program.getTypeChecker();
const f = ts.factory;

// Array methods roblox-ts lacks (or whose behaviour differs, like sort's comparator).
const ARRAY_SHIM = new Set(["slice", "splice", "reverse", "fill", "at", "concat", "lastIndexOf", "entries", "keys", "values", "sort", "flat", "flatMap", "findLast", "findLastIndex", "toString", "join", "indexOf", "includes"]);
const LUA_RESERVED = new Set(["and", "elseif", "end", "local", "nil", "not", "or", "repeat", "then", "until", "next", "self", "TS", "error", "pairs", "ipairs", "select", "tostring", "tonumber", "unpack", "rawget", "rawset", "require", "game", "script", "workspace", "math", "string", "table", "typeIs", "typeOf"]);
const isLocalBinding = (sym) => !!sym?.declarations?.some((d) => ts.isVariableDeclaration(d) || ts.isParameter(d) || ts.isBindingElement(d) || ts.isFunctionDeclaration(d));
const PREDICATES = new Set(["filter", "some", "every", "find", "findIndex"]);
const COLLECTION_SHIM = new Set(["keys", "values", "entries"]);
const GLOBAL_OBJECTS = new Set(["Math", "Infinity", "NaN", "Number", "Object", "JSON", "Array", "String", "Date", "console", "Boolean"]);
const TYPED_ARRAYS = new Set(["Uint8Array", "Int8Array", "Uint16Array", "Int16Array", "Int32Array", "Uint32Array", "Float32Array", "Float64Array"]);

const fromLib = (sym) => !!sym?.declarations?.length && sym.declarations.every((d) => d.getSourceFile().isDeclarationFile);

function eachPart(type, test) {
  if (type.isUnion()) {
    const parts = type.types.filter((t) => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
    return parts.length > 0 && parts.every((t) => eachPart(t, test));
  }
  if (type.isIntersection()) return type.types.some((t) => eachPart(t, test));
  return test(type);
}
const isArrayish = (t) => eachPart(t, (p) => checker.isArrayType(p) || checker.isTupleType(p) || TYPED_ARRAYS.has(p.getSymbol()?.getName()) || (p.flags & ts.TypeFlags.TypeParameter && !!checker.getBaseConstraintOfType(p) && isArrayish(checker.getBaseConstraintOfType(p))));
const isStringish = (t) => eachPart(t, (p) => !!(p.flags & ts.TypeFlags.StringLike));
const isNumberish = (t) => eachPart(t, (p) => !!(p.flags & ts.TypeFlags.NumberLike));
const collectionName = (t) => {
  let name;
  const ok = eachPart(t, (p) => {
    const n = p.getSymbol()?.getName();
    if (n === "Map" || n === "ReadonlyMap" || n === "Set" || n === "ReadonlySet") return (name = n.replace("Readonly", "")), true;
    return false;
  });
  return ok ? name : undefined;
};

const js = (name) => f.createPropertyAccessExpression(f.createIdentifier("__js"), name);
const call = (name, args) => f.createCallExpression(js(name), undefined, args);

const ORDERED = { Map: "JSMap", Set: "JSSet", ReadonlyMap: "JSMap", ReadonlySet: "JSSet" };
/** A Map or Set used where JavaScript iterates it: its entries / values as an array. */
function iterable(expr, origExpr) {
  const coll = collectionName(checker.getTypeAtLocation(origExpr));
  if (!coll) return expr;
  return f.createCallExpression(f.createPropertyAccessExpression(expr, coll === "Map" ? "entries" : "values"), undefined, []);
}

let loopId = 0;
const insideFunction = (n) => {
  for (let p = n.parent; p; p = p.parent) if (ts.isFunctionLike(p) || ts.isClassLike(p)) return true;
  return false;
};
/** A plain object used as a dictionary (Record<K, V> or an index signature), not an array, class or Map. */
const isDictionary = (t) => eachPart(t, (p) => !!(p.flags & ts.TypeFlags.Object) && !isArrayish(p) && !collectionName(p) && (checker.getIndexInfosOfType(p).length > 0 || !!(p.objectFlags & ts.ObjectFlags.Mapped)) && !p.getCallSignatures().length);
function transformer(ctx) {
  return (sf) => {
    const visit = (node) => {
      const orig = node;

      // Local names that are Luau keywords or globals get a trailing underscore.
      if (ts.isShorthandPropertyAssignment(node) && LUA_RESERVED.has(node.name.text))
        return f.createPropertyAssignment(node.name.text, f.createIdentifier(node.name.text + "_"));
      if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent) && !node.propertyName && ts.isIdentifier(node.name) && LUA_RESERVED.has(node.name.text))
        return f.updateBindingElement(node, node.dotDotDotToken, f.createIdentifier(node.name.text), f.createIdentifier(node.name.text + "_"), ts.visitNode(node.initializer, visit));
      if (ts.isIdentifier(node) && LUA_RESERVED.has(node.text) && isLocalBinding(checker.getSymbolAtLocation(node)))
        return f.createIdentifier(node.text + "_");

      // for (const x of arr): JavaScript reads arr.length on every step (and sees items pushed
      // during the loop); Luau's `for _, x in arr` does not promise that. Use an index loop.
      if (ts.isForOfStatement(node) && !node.awaitModifier && isArrayish(checker.getTypeAtLocation(node.expression)) && ts.isVariableDeclarationList(node.initializer)) {
        const n = ++loopId;
        const iName = f.createIdentifier(`__i${n}`);
        const aName = f.createIdentifier(`__a${n}`);
        const decl = node.initializer.declarations[0];
        const binding = ts.visitNode(decl.name, visit);
        const body = ts.visitNode(node.statement, visit);
        const item = f.createVariableStatement(undefined, f.createVariableDeclarationList([f.createVariableDeclaration(binding, undefined, undefined, f.createElementAccessExpression(aName, iName))], node.initializer.flags & (ts.NodeFlags.Const | ts.NodeFlags.Let)));
        const block = f.createBlock([item, ...(ts.isBlock(body) ? body.statements : [body])], true);
        return f.createForStatement(
          f.createVariableDeclarationList([f.createVariableDeclaration(iName, undefined, undefined, f.createNumericLiteral(0)), f.createVariableDeclaration(aName, undefined, undefined, ts.visitNode(node.expression, visit))], ts.NodeFlags.Let),
          f.createParenthesizedExpression(f.createLessThan(iName, f.createCallExpression(f.createPropertyAccessExpression(aName, "size"), undefined, []))),
          f.createPostfixIncrement(iName),
          block,
        );
      }

      // roblox-ts turns simple for loops into Luau numeric for loops, whose end is read only once
      // (JavaScript re-checks `i < arr.length` every time, and the loop may push to arr) and
      // which 3.0.0 also gets wrong for `k + 1 < n`. Parentheses keep the exact JavaScript loop.
      if (ts.isForStatement(node) && node.condition) {
        const updated = ts.visitEachChild(node, visit, ctx);
        return f.updateForStatement(updated, updated.initializer, f.createParenthesizedExpression(updated.condition), updated.incrementor, updated.statement);
      }

      // Getters become methods: get ring() {...} / this.ring -> ring() {...} / this.ring()
      if (ts.isGetAccessorDeclaration(node))
        return f.createMethodDeclaration(node.modifiers, undefined, node.name, undefined, undefined, node.parameters, node.type, ts.visitNode(node.body, visit));
      if (ts.isPropertyAccessExpression(node) && (checker.getSymbolAtLocation(node.name)?.flags ?? 0) & ts.SymbolFlags.GetAccessor && !fromLib(checker.getSymbolAtLocation(node.name)))
        return f.createCallExpression(f.createPropertyAccessExpression(ts.visitNode(node.expression, visit), node.name.text), undefined, []);

      // arr.push(...xs) / arr.unshift(...xs): roblox-ts macros cannot take spreads.
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ["push", "unshift"].includes(node.expression.name.text) && node.arguments.some(ts.isSpreadElement) && isArrayish(checker.getTypeAtLocation(node.expression.expression)))
        return call("arr_" + node.expression.name.text + "All", [ts.visitNode(node.expression.expression, visit), f.createArrayLiteralExpression(node.arguments.map((a) => ts.visitNode(a, visit)))]);

      // Map / Set -> JSMap / JSSet (insertion-ordered like JavaScript; Luau tables are not).
      if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && ORDERED[node.typeName.text] && fromLib(checker.getSymbolAtLocation(node.typeName)))
        return f.createTypeReferenceNode(ORDERED[node.typeName.text], node.typeArguments?.map((a) => ts.visitNode(a, visit)));
      if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && (node.expression.text === "Map" || node.expression.text === "Set") && fromLib(checker.getSymbolAtLocation(node.expression)))
        return f.createNewExpression(f.createIdentifier(ORDERED[node.expression.text]), node.typeArguments?.map((a) => ts.visitNode(a, visit)), node.arguments?.map((a) => iterable(ts.visitNode(a, visit), a)));
      if (ts.isForOfStatement(node) && collectionName(checker.getTypeAtLocation(node.expression))) {
        const updated = ts.visitEachChild(node, visit, ctx);
        return f.updateForOfStatement(updated, updated.awaitModifier, updated.initializer, iterable(updated.expression, node.expression), updated.statement);
      }
      if (ts.isSpreadElement(node) && collectionName(checker.getTypeAtLocation(node.expression)))
        return f.createSpreadElement(iterable(ts.visitNode(node.expression, visit), node.expression));

      // Object literals whose key order JavaScript keeps (Object.keys/values/entries follow it, and
      // Luau tables do not): module-level data tables (HEROES, STAGES, waves...) and spreads.
      if (ts.isObjectLiteralExpression(node) && (!insideFunction(node) || node.properties.some(ts.isSpreadAssignment)) && node.properties.length > 0) {
        const plan = [];
        for (const prop of node.properties) {
          if (ts.isSpreadAssignment(prop)) plan.push(ts.visitNode(prop.expression, visit));
          else if (prop.name && (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) || ts.isNumericLiteral(prop.name))) plan.push(f.createStringLiteral(prop.name.text));
          else if (prop.name && ts.isComputedPropertyName(prop.name) && (ts.isIdentifier(prop.name.expression) || ts.isStringLiteral(prop.name.expression))) plan.push(ts.visitNode(prop.name.expression, visit));
          else return ts.visitEachChild(node, visit, ctx);
        }
        return call("ordered", [ts.visitEachChild(node, visit, ctx), f.createArrayLiteralExpression(plan)]);
      }
      // dict[key] = value on a Record / index-signature object: remember the new key's place.
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isElementAccessExpression(node.left) && !ts.isOptionalChain(node.left) && isDictionary(checker.getTypeAtLocation(node.left.expression)))
        return call("put", [ts.visitNode(node.left.expression, visit), ts.visitNode(node.left.argumentExpression, visit), ts.visitNode(node.right, visit)]);

      // null -> undefined (Luau has only nil).
      if (node.kind === ts.SyntaxKind.NullKeyword) return f.createIdentifier("undefined");
      if (ts.isLiteralTypeNode(node) && node.literal.kind === ts.SyntaxKind.NullKeyword) return f.createKeywordTypeNode(ts.SyntaxKind.UndefinedKeyword);

      // Typed arrays become plain number arrays.
      if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && TYPED_ARRAYS.has(node.typeName.text))
        return f.createArrayTypeNode(f.createKeywordTypeNode(ts.SyntaxKind.NumberKeyword));
      if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
        const n = node.expression.text;
        const args = (node.arguments ?? []).map((a) => ts.visitNode(a, visit));
        if (TYPED_ARRAYS.has(n)) return call("zeros", args);
        if (n === "Array") return call("newArray", args);
        if (n === "Error") return args[0] ?? f.createStringLiteral("error");
      }

      // typeof x === "object" -> typeIs(x, "table"), which TypeScript narrows on too.
      if (ts.isBinaryExpression(node) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken].includes(node.operatorToken.kind)) {
        const [t, lit] = ts.isTypeOfExpression(node.left) ? [node.left, node.right] : [node.right, node.left];
        if (ts.isTypeOfExpression(t) && ts.isStringLiteral(lit)) {
          const neg = node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken || node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsToken;
          const v = ts.visitNode(t.expression, visit);
          const LUA = { object: "table", number: "number", string: "string", boolean: "boolean", function: "function" };
          const test = lit.text === "undefined"
            ? f.createStrictEquality(v, f.createIdentifier("undefined"))
            : f.createCallExpression(f.createIdentifier("typeIs"), undefined, [v, f.createStringLiteral(LUA[lit.text] ?? lit.text)]);
          return neg ? f.createLogicalNot(f.createParenthesizedExpression(test)) : test;
        }
      }
      // typeof x -> JavaScript type names
      if (ts.isTypeOfExpression(node)) return call("typeOf", [ts.visitNode(node.expression, visit)]);

      // a % b -> JavaScript's remainder (Luau's % floors negatives).
      if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.PercentToken || node.operatorToken.kind === ts.SyntaxKind.PercentEqualsToken)) {
        const l = ts.visitNode(node.left, visit);
        const r = ts.visitNode(node.right, visit);
        const m = call("mod", [l, r]);
        return node.operatorToken.kind === ts.SyntaxKind.PercentToken ? m : f.createAssignment(l, m);
      }

      // "abc"[i] -> one character
      if (ts.isElementAccessExpression(node) && isStringish(checker.getTypeAtLocation(node.expression)) && !ts.isOptionalChain(node))
        return call("str_charAt", [ts.visitNode(node.expression, visit), ts.visitNode(node.argumentExpression, visit)]);

      // Predicate callbacks must return a real boolean in roblox-ts (Luau treats 0 and "" as true).
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && PREDICATES.has(node.expression.name.text) && isArrayish(checker.getTypeAtLocation(node.expression.expression))) {
        const cb = node.arguments[0];
        if (cb && ts.isArrowFunction(cb) && !ts.isBlock(cb.body) && !(checker.getTypeAtLocation(cb.body).flags & ts.TypeFlags.BooleanLike)) {
          const body = f.createPrefixUnaryExpression(ts.SyntaxKind.ExclamationToken, f.createPrefixUnaryExpression(ts.SyntaxKind.ExclamationToken, f.createParenthesizedExpression(ts.visitNode(cb.body, visit))));
          const newCb = f.updateArrowFunction(cb, cb.modifiers, cb.typeParameters, cb.parameters.map((p) => ts.visitNode(p, visit)), cb.type, cb.equalsGreaterThanToken, body);
          const callee = ts.visitNode(node.expression, visit);
          return f.updateCallExpression(node, callee, node.typeArguments, [newCb, ...node.arguments.slice(1).map((a) => ts.visitNode(a, visit))]);
        }
      }

      // Array(n).fill(v) -> a real array (Luau tables cannot hold n holes).
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "fill") {
        const inner = node.expression.expression;
        if ((ts.isCallExpression(inner) || ts.isNewExpression(inner)) && ts.isIdentifier(inner.expression) && inner.expression.text === "Array")
          return call("filled", [...(inner.arguments ?? []), ...node.arguments].map((a) => ts.visitNode(a, visit)));
      }

      // Calls on arrays, strings, numbers, maps and sets.
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const target = node.expression.expression;
        const method = node.expression.name.text;
        const type = checker.getTypeAtLocation(target);
        // Inside an optional chain (t?.key.startsWith(...)) the call short-circuits to undefined.
        const chained = ts.isOptionalChain(orig);
        const shim = (name) => {
          const t = ts.visitNode(target, visit);
          const c = call(name, [t, ...node.arguments.map((a) => ts.visitNode(a, visit))]);
          if (!chained) return c;
          return f.createParenthesizedExpression(f.createConditionalExpression(f.createStrictEquality(t, f.createIdentifier("undefined")), undefined, f.createIdentifier("undefined"), undefined, c));
        };
        const args = () => [ts.visitNode(target, visit), ...node.arguments.map((a) => ts.visitNode(a, visit))];
        if (ts.isIdentifier(target) && GLOBAL_OBJECTS.has(target.text) && fromLib(checker.getSymbolAtLocation(target))) {
          if (target.text === "Array" && method === "isArray") return call("isArray", node.arguments.map((a) => ts.visitNode(a, visit)));
          if (target.text === "Array" && method === "from") return call("arrayFrom", node.arguments.map((a) => ts.visitNode(a, visit)));
        } else if (isStringish(type)) return shim("str_" + method);
        else if (isArrayish(type) && ARRAY_SHIM.has(method)) return shim("arr_" + method);
        else if (isNumberish(type)) return shim("num_" + method);
      }

      // Number(x), String(x), Array(n), Boolean(x)
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && fromLib(checker.getSymbolAtLocation(node.expression))) {
        const n = node.expression.text;
        const map = { Number: "toNumber", String: "toStr", Array: "newArray", Boolean: "toBool", isNaN: "isNaN", parseInt: "parseInt", parseFloat: "parseFloat" };
        if (map[n]) return call(map[n], node.arguments.map((a) => ts.visitNode(a, visit)));
      }

      // arr.length = n
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left) && node.left.name.text === "length" && isArrayish(checker.getTypeAtLocation(node.left.expression)))
        return call("setLength", [ts.visitNode(node.left.expression, visit), ts.visitNode(node.right, visit)]);

      // .length on arrays and strings, .size on maps and sets.
      if (ts.isPropertyAccessExpression(node) && !(ts.isCallExpression(node.parent) && node.parent.expression === orig)) {
        const name = node.name.text;
        const type = checker.getTypeAtLocation(node.expression);
        if ((name === "length" && (isArrayish(type) || isStringish(type))) || (name === "size" && collectionName(type))) {
          const target = ts.visitNode(node.expression, visit);
          if (ts.isOptionalChain(orig)) return f.createCallChain(f.createPropertyAccessChain(target, orig.questionDotToken, "size"), undefined, undefined, []);
          return f.createCallExpression(f.createPropertyAccessExpression(target, "size"), undefined, []);
        }
      }

      // Global JavaScript objects -> the compatibility layer.
      if (ts.isIdentifier(node) && GLOBAL_OBJECTS.has(node.text) && !ts.isTypeNode(node.parent) && !ts.isTypeReferenceNode(node.parent) && !ts.isQualifiedName(node.parent)) {
        const isName = ts.isPropertyAccessExpression(node.parent) && node.parent.name === orig;
        const isKey = (ts.isPropertyAssignment(node.parent) || ts.isPropertyDeclaration(node.parent)) && node.parent.name === orig;
        if (!isName && !isKey && fromLib(checker.getSymbolAtLocation(node))) return js(node.text);
      }

      return ts.visitEachChild(node, visit, ctx);
    };
    return ts.visitNode(sf, visit);
  };
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed });
for (const file of files) {
  const sf = program.getSourceFile(file);
  const result = ts.transform(sf, [transformer]);
  const text = printer.printFile(result.transformed[0]);
  const web = file.startsWith(STAGE);
  const header = `// GENERATED by roblox/tools/port-shared.mjs from ${web ? "the web client (tools/port-web.mjs)" : "shared/" + path.basename(file)}. Do not edit; edit the original.\nimport { JS as __js, JSMap, JSSet } from "../js";\n`;
  fs.writeFileSync(path.join(OUT, outName(file)), header + (web ? fixWebImports(text) : text));
  result.dispose();
}
console.log(`ported ${files.length} files to ${path.relative(process.cwd(), OUT)}`);

// The rewrites above turn property reads into calls, and TypeScript cannot narrow
// through a call (`if (list?.length) use(list)` becomes `if (list?.size()) use(list)`).
// The original code was already type-checked, so where the checker now says
// "possibly undefined" we add a `!` assertion, which changes nothing at run time.
const NARROWING = new Set([18048, 2532, 2684, 2345, 2322, 18047, 2531]);
const rbxOptions = {
  ...ts.parseJsonConfigFileContent(ts.readConfigFile(path.resolve(here, "../tsconfig.json"), ts.sys.readFile).config, ts.sys, path.resolve(here, "..")).options,
  noEmit: true,
  incremental: false,
};
const genFiles = fs.readdirSync(OUT).map((n) => path.join(OUT, n));
for (let round = 0; round < 12; round++) {
  const prog = ts.createProgram([...genFiles, path.resolve(here, "../src/shared/js.ts")], rbxOptions);
  const edits = new Map();
  for (const d of ts.getPreEmitDiagnostics(prog)) {
    if (!d.file || !path.resolve(d.file.fileName).startsWith(OUT) || !NARROWING.has(d.code)) continue;
    const msg = ts.flattenDiagnosticMessageText(d.messageText, "\n");
    let node = findNode(d.file, d.start, d.start + d.length);
    if (!node) continue;
    // For "Type X | undefined is not assignable" on a declaration, assert the initializer.
    if (ts.isIdentifier(node) && ts.isVariableDeclaration(node.parent) && node.parent.name === node && node.parent.initializer) node = node.parent.initializer;
    else if (d.code === 2322 && ts.isIdentifier(node) && ts.isPropertyAssignment(node.parent)) node = node.parent.initializer;
    if (ts.isNonNullExpression(node) || ts.isAsExpression(node)) continue;
    const list = edits.get(d.file.fileName) ?? [];
    // __js.ordered({...}) is generic, so literal types inside it ("punch") widen to string. The
    // original literal was checked against its declared type already: just assert it.
    const isOrdered = (n) => ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "ordered";
    if ((d.code === 2322 || d.code === 2345) && isOrdered(node)) {
      list.push([node.getStart(d.file), node.getEnd(), "as never"]);
      edits.set(d.file.fileName, list);
      continue;
    }
    if ((d.code === 2345 || d.code === 2322 || d.code === 2684) && !/undefined/.test(msg)) continue;
    // An array literal that may hold undefined ([a.skill, a.skill2].some(...)): Luau skips the nils anyway.
    if (d.code === 2684 && /defined\[\]/.test(msg)) {
      const pc = prog.getTypeChecker();
      const t = pc.getTypeAtLocation(node);
      const el = pc.isArrayType(t) ? pc.getNonNullableType(pc.getTypeArguments(t)[0]) : undefined;
      if (el) list.push([node.getStart(d.file), node.getEnd(), `as unknown as (${pc.typeToString(el)})[]`]);
    } else list.push([node.getStart(d.file), node.getEnd()]);
    edits.set(d.file.fileName, list);
  }
  if (edits.size === 0) break;
  for (const [file, spans] of edits) {
    let text = fs.readFileSync(file, "utf8");
    const uniq = [...new Map(spans.map((s) => [s.join(":"), s])).values()].sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [s, e, cast] of uniq) text = text.slice(0, s) + "(" + text.slice(s, e) + (cast ? " " + cast + ")" : ")!") + text.slice(e);
    fs.writeFileSync(file, text);
  }
}

function findNode(sf, start, end) {
  let best;
  const walk = (n) => {
    if (n.getStart(sf) <= start && n.getEnd() >= end) {
      if (n.getStart(sf) === start && n.getEnd() === end && ts.isExpression(n)) best = n;
      ts.forEachChild(n, walk);
    }
  };
  walk(sf);
  return best;
}
