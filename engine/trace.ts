// Makes a script say where it is: a call of __line stands before each statement, with the line and what the names
// there stand for. Nothing moves to another line, so errors still name the right one.
import { parse, type AnyNode, type Pattern, type Statement } from 'acorn';

/** The script with its calls. Types have to be out already. A script that can't be read stays as it is. */
export function traced(code: string): string {
  let ast;
  try {
    ast = parse(code, { ecmaVersion: 'latest', sourceType: 'script', locations: true });
  } catch {
    return code;
  }
  const add: { at: number; text: string; end?: true }[] = [];

  const names = (p: Pattern | null | undefined, out: string[]) => {
    if (!p) return;
    if (p.type === 'Identifier') out.push(p.name);
    else if (p.type === 'ObjectPattern') for (const x of p.properties) names(x.type === 'Property' ? (x.value as Pattern) : x.argument, out);
    else if (p.type === 'ArrayPattern') for (const x of p.elements) names(x, out);
    else if (p.type === 'AssignmentPattern') names(p.left, out);
    else if (p.type === 'RestElement') names(p.argument, out);
  };
  const call = (s: Statement, known: string[]) => '__line(' + s.loc!.start.line + ',()=>({' + [...new Set(known)].join(',') + '}));';
  /** inside: in a function. What stands outside of one runs only once, when the script loads. */
  const block = (body: Statement[], known: string[], inside: boolean) => {
    let here = known;
    for (const s of body) {
      if (inside && s.type !== 'FunctionDeclaration' && !('directive' in s && s.directive)) add.push({ at: s.start, text: ';' + call(s, here) });
      walk(s, here, inside);
      if (s.type !== 'VariableDeclaration' || !inside) continue;
      const fresh: string[] = [];
      for (const d of s.declarations) names(d.id, fresh);
      here = [...here, ...fresh];
    }
  };
  /** The body of an if or a loop, which may have no braces. */
  const body = (s: Statement, known: string[], inside: boolean) => {
    if (s.type === 'BlockStatement') return block(s.body, known, inside);
    if (inside) add.push({ at: s.start, text: '{' + call(s, known) }, { at: s.end, text: '}', end: true });
    walk(s, known, inside);
  };
  const walk = (n: AnyNode | null | undefined, known: string[], inside: boolean): void => {
    if (!n) return;
    switch (n.type) {
      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression': {
        const args: string[] = [];
        for (const p of n.params) {
          names(p, args);
          walk(p, known, inside);
        }
        if (n.body.type === 'BlockStatement') block(n.body.body, [...known, ...args], true);
        else walk(n.body, [...known, ...args], true);
        return;
      }
      case 'BlockStatement':
        return block(n.body, known, inside);
      case 'IfStatement':
        walk(n.test, known, inside);
        body(n.consequent, known, inside);
        if (n.alternate?.type === 'IfStatement') walk(n.alternate, known, inside);
        else if (n.alternate) body(n.alternate, known, inside);
        return;
      case 'ForStatement':
      case 'ForInStatement':
      case 'ForOfStatement': {
        const first = n.type === 'ForStatement' ? n.init : n.left;
        const own: string[] = [];
        if (first?.type === 'VariableDeclaration') for (const d of first.declarations) names(d.id, own);
        const all = [...known, ...own];
        walk(first, known, inside);
        if (n.type === 'ForStatement') {
          walk(n.test, all, inside);
          walk(n.update, all, inside);
        } else walk(n.right, known, inside);
        return body(n.body, all, inside);
      }
      case 'WhileStatement':
      case 'DoWhileStatement':
        walk(n.test, known, inside);
        return body(n.body, known, inside);
      case 'SwitchCase':
        walk(n.test, known, inside);
        return block(n.consequent, known, inside);
    }
    for (const v of Object.values(n) as unknown[])
      for (const x of Array.isArray(v) ? v : [v]) if (x && typeof x === 'object' && 'type' in x) walk(x as AnyNode, known, inside);
  };
  block(ast.body as Statement[], [], false);

  // At the same place an end comes before a beginning, and of two beginnings the one that was found first.
  const order = add.map((a, i) => ({ ...a, i })).sort((a, b) => a.at - b.at || Number(!!b.end) - Number(!!a.end) || a.i - b.i);
  let out = '';
  let from = 0;
  for (const { at, text } of order) {
    out += code.slice(from, at) + text;
    from = at;
  }
  return out + code.slice(from);
}
