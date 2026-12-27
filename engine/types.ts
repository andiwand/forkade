// Games are TypeScript or JavaScript. The types are only for people and editors: they are taken out before a script
// runs, and blanks stay in their place, so that every line and column in an error is the one in the file.
import { stripTypeScriptTypes } from 'node:module';

/** The script without its types. wrong: why they can't be taken out; then the text is as it was. */
export function withoutTypes(code: string): { code: string; wrong: string | null } {
  try {
    return { code: stripTypeScriptTypes(code), wrong: null };
  } catch (e) {
    return { code, wrong: (e as Error).message.split('\n')[0]! };
  }
}
