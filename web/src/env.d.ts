/// <reference types="svelte" />
/// <reference types="vite/client" />

declare module 'monaco-editor/languages/definitions/typescript/typescript' {
  export const language: import('monaco-editor/editor/editor.api').languages.IMonarchLanguage;
}
