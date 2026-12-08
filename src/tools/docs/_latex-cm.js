// CodeMirror setup shared by the LaTeX tools: a small LaTeX highlighter and a theme built from the site's CSS variables.

/** Stream tokenizer for LaTeX (commands, environments, math, comments, braces). */
const latexStream = {
  name: 'latex',
  startState: () => ({ math: null, env: false }),
  copyState: (s) => ({ ...s }),
  token(stream, st) {
    if (stream.match(/^%.*/)) return 'comment';
    if (st.math) {
      if (stream.match(st.math)) { st.math = null; return 'string'; }
      if (stream.match(/^\\[a-zA-Z@]+/)) return 'string';
      if (stream.match(/^\\./)) return 'string';
      stream.next();
      return 'string';
    }
    if (st.env) {
      st.env = false;
      if (stream.match(/^\{[a-zA-Z*@0-9]+\}/)) return 'typeName';
    }
    if (stream.match('$$')) { st.math = '$$'; return 'string'; }
    if (stream.match('$')) { st.math = '$'; return 'string'; }
    if (stream.match('\\[')) { st.math = '\\]'; return 'string'; }
    if (stream.match('\\(')) { st.math = '\\)'; return 'string'; }
    if (stream.match(/^\\(begin|end)(?![a-zA-Z@])/)) { st.env = true; return 'keyword'; }
    if (stream.match(/^\\(part|chapter|section|subsection|subsubsection|paragraph|title|author|date|documentclass|usepackage)\*?(?![a-zA-Z@])/)) return 'heading';
    if (stream.match(/^\\[a-zA-Z@]+\*?/)) return 'keyword';
    if (stream.match(/^\\./)) return 'atom';
    if (stream.match(/^[{}[\]]/)) return 'bracket';
    if (stream.match(/^[&~^_#]/)) return 'operator';
    if (!stream.match(/^[^\\%${}[\]&~^_#]+/)) stream.next();
    return null;
  },
};

let cmPromise = null;
/** Load CodeMirror and return the pieces both LaTeX tools need. */
export function loadCM() {
  cmPromise ||= (async () => {
    const [{ EditorView, basicSetup, minimalSetup }, { EditorState, Compartment }, { StreamLanguage, HighlightStyle, syntaxHighlighting }, { tags: t }, { setDiagnostics, lintGutter }, { keymap }] = await Promise.all([
      import('codemirror'), import('@codemirror/state'), import('@codemirror/language'), import('@lezer/highlight'), import('@codemirror/lint'), import('@codemirror/view')]);
    const theme = EditorView.theme({
      '&': { color: 'var(--text)', backgroundColor: 'var(--bg-elev)', height: '100%', fontSize: '13.5px' },
      '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.6' },
      '.cm-content': { caretColor: 'var(--text)' },
      '.cm-cursor': { borderLeftColor: 'var(--text)' },
      '.cm-gutters': { backgroundColor: 'var(--bg-sunk)', color: 'var(--text-3)', border: 'none' },
      '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--brand) 6%, transparent)' },
      '.cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb, var(--brand) 10%, transparent)' },
      '&.cm-focused': { outline: 'none' },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'color-mix(in srgb, var(--brand) 25%, transparent)' },
      '.cm-tooltip': { backgroundColor: 'var(--bg-elev)', border: '1px solid var(--border)', color: 'var(--text)' },
      '.cm-panels': { backgroundColor: 'var(--bg-sunk)', color: 'var(--text)' },
      '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--err)' },
    });
    const hl = HighlightStyle.define([
      { tag: [t.keyword], color: 'var(--brand)' },
      { tag: [t.heading], color: 'var(--brand)', fontWeight: '700' },
      { tag: [t.typeName], color: 'var(--err)' },
      { tag: [t.string], color: 'var(--ok)' },
      { tag: [t.comment], color: 'var(--text-3)', fontStyle: 'italic' },
      { tag: [t.atom, t.operator], color: 'var(--warn)' },
      { tag: [t.bracket], color: 'var(--text-2)' },
    ]);
    const latex = StreamLanguage.define(latexStream);
    return { EditorView, EditorState, Compartment, basicSetup, minimalSetup, keymap, setDiagnostics, lintGutter, extensions: [theme, syntaxHighlighting(hl), latex] };
  })();
  return cmPromise;
}
