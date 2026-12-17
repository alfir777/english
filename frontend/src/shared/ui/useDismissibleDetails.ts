import { useEffect, useRef } from 'react';

export function useDismissibleDetails() {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const menu = ref.current;
    if (!menu) return;

    function close() {
      if (menu) menu.open = false;
    }

    function onPointerDown(event: PointerEvent) {
      if (menu && !menu.contains(event.target as Node)) close();
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      close();
      menu?.querySelector('summary')?.focus();
    }

    function onAction(event: MouseEvent) {
      if (
        event.target instanceof Element &&
        event.target.closest('a, button')
      ) {
        close();
      }
    }

    function onToggle() {
      if (menu?.open) {
        document
          .querySelectorAll<HTMLDetailsElement>(
            'details[data-dismissible-menu][open]',
          )
          .forEach((other) => {
            if (other !== menu) other.open = false;
          });
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        menu.addEventListener('click', onAction);
      } else {
        document.removeEventListener('pointerdown', onPointerDown);
        document.removeEventListener('keydown', onKeyDown);
        menu?.removeEventListener('click', onAction);
      }
    }

    menu.addEventListener('toggle', onToggle);
    return () => {
      menu.removeEventListener('toggle', onToggle);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      menu.removeEventListener('click', onAction);
    };
  }, []);

  return ref;
}
