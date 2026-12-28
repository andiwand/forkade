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
const SAVE = monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS;

export function open(el: HTMLElement, code: string, onChange: () => void, onSave: () => void) {
  const editor = monaco.editor.create(el, { ...LOOK, value: code, language: 'typescript', tabSize: 2 });
  editor.onDidChangeModelContent(onChange);
  editor.addCommand(SAVE, onSave);
  let undo: (() => void) | null = null;
  return {
    get: () => editor.getValue(),
    set: (code: string) => editor.setValue(code),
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
      editor.getModel()?.dispose();
      editor.dispose();
    },
  };
}
export type Editor = ReturnType<typeof open>;
