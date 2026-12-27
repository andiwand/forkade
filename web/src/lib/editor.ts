// The code editor, loaded only when somebody opens it. It knows the API of the games.
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import types from '../../../games/forkade.d.ts?raw';

self.MonacoEnvironment = { getWorker: (_, label) => (label === 'javascript' || label === 'typescript' ? new TsWorker() : new EditorWorker()) };

const ts = monaco.typescript.typescriptDefaults;
ts.setCompilerOptions({
  target: monaco.typescript.ScriptTarget.ESNext,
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

export function open(el: HTMLElement, code: string, onChange: () => void, onSave: () => void) {
  const editor = monaco.editor.create(el, {
    value: code,
    language: 'typescript',
    theme: 'forkade',
    automaticLayout: true,
    fontSize: 13.5,
    minimap: { enabled: false },
    tabSize: 2,
    scrollBeyondLastLine: false,
    fixedOverflowWidgets: true,
  });
  editor.onDidChangeModelContent(onChange);
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, onSave);
  return editor;
}
