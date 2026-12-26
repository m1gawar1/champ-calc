// Pokémon Showdown の data/*.ts を「実行せずに」読むためのパーサ。
// export const X = { ... } のオブジェクトリテラルを TypeScript の構文木から取り出す。
// 関数（onModifyAtk など）は値を持たないので true に置き換える（有無だけ分かる）。
import ts from 'typescript';
import { readFileSync } from 'node:fs';

function literal(node) {
  if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node) || ts.isSatisfiesExpression(node)) return literal(node.expression);
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) return -literal(node.operand);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (ts.isIdentifier(node) && node.text === 'undefined') return undefined;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  if (ts.isObjectLiteralExpression(node)) {
    const out = {};
    for (const p of node.properties) {
      if (ts.isMethodDeclaration(p)) { out[keyOf(p.name)] = true; continue; }
      if (ts.isPropertyAssignment(p)) out[keyOf(p.name)] = literal(p.initializer);
    }
    return out;
  }
  return true; // 関数・式
}

function keyOf(name) {
  return ts.isComputedPropertyName(name) ? name.expression.getText() : name.text;
}

export function readTable(path) {
  const src = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  for (const st of src.statements) {
    if (!ts.isVariableStatement(st)) continue;
    const init = st.declarationList.declarations[0]?.initializer;
    if (init && ts.isObjectLiteralExpression(init)) return literal(init);
  }
  throw new Error(`テーブルが見つかりません: ${path}`);
}

// mod のテーブルを本体に重ねる（inherit: true は差分、それ以外は置き換え）
export function mergeMod(base, mod) {
  const out = { ...base };
  for (const [id, entry] of Object.entries(mod)) {
    if (!entry.inherit) { out[id] = entry; continue; }
    const { inherit: _inherit, ...patch } = entry;
    out[id] = { ...base[id], ...patch };
  }
  return out;
}
