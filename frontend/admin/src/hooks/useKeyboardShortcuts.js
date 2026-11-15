import { useEffect } from 'react';

const EDITABLE_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

// Bindings-Map { 'Space': () => ... } nach event.code. Ignoriert Tastendrücke
// während in einem Feld getippt wird.
export default function useKeyboardShortcuts(bindings, { enabled = true } = {}) {
  useEffect(() => {
    if (!enabled) return undefined;
    const handler = (event) => {
      const target = event.target;
      if (target && (EDITABLE_TAGS.has(target.tagName) || target.isContentEditable)) return;
      const action = bindings[event.code];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [bindings, enabled]);
}
