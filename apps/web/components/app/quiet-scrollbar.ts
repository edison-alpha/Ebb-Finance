import { useEffect } from "react";

const NEAR = 28;

/** Shows the page's scrollbar while the page moves or the pointer is beside it, and hides it again after. */
export function useQuietScrollbar() {
  useEffect(() => {
    const root = document.documentElement;
    let near = false;
    let timer = 0;
    const show = () => {
      root.dataset.scrollbar = "";
      clearTimeout(timer);
      if (!near) timer = window.setTimeout(() => delete root.dataset.scrollbar, 900);
    };
    // Over the bar itself the page gets no pointer events, so the last position keeps it shown.
    const move = (e: PointerEvent) => {
      const now = e.pointerType === "mouse" && e.clientX > root.clientWidth - NEAR;
      if (now === near) return;
      near = now;
      show();
    };
    window.addEventListener("scroll", show, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("scroll", show);
      window.removeEventListener("pointermove", move);
      clearTimeout(timer);
      delete root.dataset.scrollbar;
    };
  }, []);
}
