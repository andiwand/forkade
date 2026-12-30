// The code editor, loaded only when somebody opens it. It knows the API of the games. Only the parts that a game
// needs are in it: one language, and no features that nobody finds.
import * as monaco from 'monaco-editor/editor/editor.api';
import { ScriptTarget, typescriptDefaults as ts } from 'monaco-editor/languages/features/typescript/register';
import 'monaco-editor/languages/definitions/typescript/register';
import { language } from 'monaco-editor/languages/definitions/typescript/typescript';
import 'monaco-editor/features/bracketMatching/register';
import 'monaco-editor/features/caretOperations/register';
import 'monaco-editor/features/clipboard/register';
import 'monaco-editor/features/codeAction/register';
import 'monaco-editor/features/codeEditor/register';
import 'monaco-editor/features/codicon/register';
import 'monaco-editor/features/codelens/register';
import 'monaco-editor/features/comment/register';
import 'monaco-editor/features/contextmenu/register';
import 'monaco-editor/features/cursorUndo/register';
import 'monaco-editor/features/diffEditor/register';
import 'monaco-editor/features/documentSymbols/register';
import 'monaco-editor/features/dropOrPasteInto/register';
import 'monaco-editor/features/find/register';
import 'monaco-editor/features/folding/register';
import 'monaco-editor/features/format/register';
import 'monaco-editor/features/gotoError/register';
import 'monaco-editor/features/gotoLine/register';
import 'monaco-editor/features/gotoSymbol/register';
import 'monaco-editor/features/hover/register';
import 'monaco-editor/features/iPadShowKeyboard/register';
import 'monaco-editor/features/indentation/register';
import 'monaco-editor/features/lineSelection/register';
import 'monaco-editor/features/linesOperations/register';
import 'monaco-editor/features/multicursor/register';
import 'monaco-editor/features/parameterHints/register';
import 'monaco-editor/features/quickCommand/register';
import 'monaco-editor/features/readOnlyMessage/register';
import 'monaco-editor/features/referenceSearch/register';
import 'monaco-editor/features/rename/register';
import 'monaco-editor/features/semanticTokens/register';
import 'monaco-editor/features/smartSelect/register';
import 'monaco-editor/features/snippet/register';
import 'monaco-editor/features/suggest/register';
import 'monaco-editor/features/tokenization/register';
import 'monaco-editor/features/wordHighlighter/register';
import 'monaco-editor/features/wordOperations/register';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import types from '../../../games/forkade.d.ts?raw';

self.MonacoEnvironment = { getWorker: (_, label) => (label === 'javascript' || label === 'typescript' ? new TsWorker() : new EditorWorker()) };

ts.setCompilerOptions({
  target: ScriptTarget.ESNext,
  allowNonTsExtensions: true,
  // Like games/tsconfig.json.
  strict: true,
  noImplicitAny: false,
  strictNullChecks: false,
  erasableSyntaxOnly: true,
  lib: ['es2023'],
});
ts.setDiagnosticsOptions({ noSemanticValidation: false, noSyntaxValidation: false });
ts.addExtraLib(types, 'file:///forkade.d.ts');
monaco.editor.defineTheme('forkade', {
  base: 'vs-dark',
  inherit: true,
  rules: [],
  colors: { 'editor.background': '#17122a', 'editor.lineHighlightBackground': '#241c3d' },
});

// An older version to compare with only gets its colours: checked as well, all its names would be there twice.
monaco.languages.register({ id: 'old' });
monaco.languages.setMonarchTokensProvider('old', language);

const LOOK = {
  theme: 'forkade',
  automaticLayout: true,
  fontSize: 13.5,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  fixedOverflowWidgets: true,
};
/** One change made to `from`, put into another text that also comes from it. null: it is not clear where. */
function both(from: string, code: string, other: string): string | null {
  const [a, b, c] = [from.split('\n'), code.split('\n'), other];
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0;
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  // With some lines around it, as many as it takes to find one place only.
  for (const more of [0, 1, 3, 8]) {
    const [x, y] = [Math.max(0, s - more), Math.max(0, e - more)];
    const was = a.slice(x, a.length - y).join('\n');
    const parts = was ? c.split(was) : [];
    if (parts.length === 2) return parts.join(b.slice(x, b.length - y).join('\n'));
    if (parts.length === 1) return null;
  }
  return null;
}

const SAVE = monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS;

/** What is wrong, and where. from: 'game' when it happened while it was played, 'types' when the code alone tells. */
export interface Problem {
  line: number;
  text: string;
  from: 'game' | 'types';
  bad: boolean;
}

/** stops: one can click beside a line, and the match stops there. */
export function open(el: HTMLElement, code: string, onChange: () => void, onSave: () => void, stops?: (lines: number[]) => void) {
  const editor = monaco.editor.create(el, { ...LOOK, value: code, language: 'typescript', tabSize: 2, glyphMargin: !!stops });
  const model = editor.getModel()!;
  const marks = editor.createDecorationsCollection();
  const here = editor.createDecorationsCollection();
  const at = () => [...new Set(marks.getRanges().map((r) => r.startLineNumber))].sort((a, b) => a - b);
  const put = (lines: number[]) =>
    marks.set(
      lines.map((l) => ({
        range: new monaco.Range(l, 1, l, 1),
        options: { glyphMarginClassName: 'stop', stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges },
      })),
    );
  editor.onMouseDown((e) => {
    const line = e.target.position?.lineNumber;
    if (!stops || !line || e.target.type !== monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN) return;
    put(at().includes(line) ? at().filter((l) => l !== line) : [...at(), line]);
    stops(at());
  });
  const watcher = monaco.editor.onDidChangeMarkers(() => onProblems(problems()));
  let onProblems: (p: Problem[]) => void = () => undefined;
  const problems = (): Problem[] =>
    monaco.editor
      .getModelMarkers({ resource: model.uri })
      .filter((m) => m.severity >= monaco.MarkerSeverity.Warning)
      .map((m) => ({
        line: m.startLineNumber,
        text: m.message,
        from: m.owner === 'forkade' ? ('game' as const) : ('types' as const),
        bad: m.severity === monaco.MarkerSeverity.Error,
      }))
      .sort((a, b) => a.line - b.line);
  editor.onDidChangeModelContent(onChange);
  editor.addCommand(SAVE, onSave);
  let undo: (() => void) | null = null;
  return {
    get: () => editor.getValue(),
    set: (code: string) => editor.setValue(code),
    /** Puts another text there as one change, which can be undone, and leaves the rest where it is. It was made from
     *  `base`: what was typed since then stays. false: somebody has changed the same place. */
    merge(code: string, base: string): boolean {
      const old = editor.getValue();
      if (old !== base) {
        const mixed = both(base, code, old);
        if (mixed === null) return false;
        code = mixed;
      }
      if (old === code) return true;
      let a = 0;
      while (a < old.length && old[a] === code[a]) a++;
      let b = 0;
      while (b < old.length - a && b < code.length - a && old[old.length - 1 - b] === code[code.length - 1 - b]) b++;
      const range = monaco.Range.fromPositions(model.getPositionAt(a), model.getPositionAt(old.length - b));
      editor.pushUndoStop();
      editor.executeEdits('merge', [{ range, text: code.slice(a, code.length - b) }]);
      editor.pushUndoStop();
      const from = model.getPositionAt(a).lineNumber;
      const to = model.getPositionAt(code.length - b).lineNumber;
      editor.revealLineInCenterIfOutsideViewport(from);
      const glow = editor.createDecorationsCollection([{ range: new monaco.Range(from, 1, to, 1), options: { isWholeLine: true, className: 'fresh' } }]);
      setTimeout(() => glow.clear(), 2500);
      return true;
    },
    focus: () => editor.focus(),
    /** The keyboard stays where it is, so that several in a row work. */
    undo: (again: boolean) => void (again ? model.redo() : model.undo()),
    /** To a line, with the cursor there. */
    show(line: number) {
      editor.revealLineInCenter(line);
      editor.setPosition({ lineNumber: line, column: 1 });
      editor.focus();
    },
    /** The line that a step is at, or 0. */
    step(line: number) {
      here.set(line ? [{ range: new monaco.Range(line, 1, line, 1), options: { isWholeLine: true, className: 'here', glyphMarginClassName: 'now' } }] : []);
      if (line) editor.revealLineInCenterIfOutsideViewport(line);
    },
    line: (n: number) => (n >= 1 && n <= model.getLineCount() ? model.getLineContent(n).trim() : ''),
    stops: at,
    /** Marks what went wrong while the game was played. */
    wrong: (list: { line: number; text: string }[]) =>
      monaco.editor.setModelMarkers(
        model,
        'forkade',
        list
          .filter((p) => p.line >= 1 && p.line <= model.getLineCount())
          .map((p) => ({
            startLineNumber: p.line,
            endLineNumber: p.line,
            startColumn: model.getLineFirstNonWhitespaceColumn(p.line) || 1,
            endColumn: model.getLineMaxColumn(p.line),
            message: p.text,
            severity: monaco.MarkerSeverity.Error,
          })),
      ),
    set onProblems(f: (p: Problem[]) => void) {
      onProblems = f;
      f(problems());
    },
    /** What is different in the text of now, which one can go on changing there. Returns how to close it. */
    compare(el: HTMLElement, old: string): () => void {
      const before = monaco.editor.createModel(old, 'old');
      const diff = monaco.editor.createDiffEditor(el, { ...LOOK, hideUnchangedRegions: { enabled: true }, renderOverviewRuler: false });
      diff.setModel({ original: before, modified: editor.getModel()! });
      diff.getModifiedEditor().addCommand(SAVE, onSave);
      undo = () => {
        undo = null;
        diff.dispose();
        before.dispose();
      };
      return () => undo?.();
    },
    close: () => {
      // The comparison shows the same text, so it goes first.
      undo?.();
      watcher.dispose();
      editor.getModel()?.dispose();
      editor.dispose();
    },
  };
}
export type Editor = ReturnType<typeof open>;
