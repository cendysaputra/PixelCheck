/** Capture prep CSS */
export function buildPrepareCss(hide: readonly string[] = []): string {
  const freeze = [
    "*, *::before, *::after {",
    "  animation-duration: 0s !important;",
    "  animation-delay: 0s !important;",
    "  transition: none !important;",
    "  caret-color: transparent !important;",
    "  scroll-behavior: auto !important;",
    "}",
  ].join("\n");
  const valid = hide.map((s) => s.trim()).filter(Boolean);
  if (valid.length === 0) return freeze;
  // One rule each
  return [freeze, ...valid.map((s) => `${s} {\n  visibility: hidden !important;\n}`)].join("\n");
}

/** Longest stretch scrolled to trigger lazy loading; infinite-scroll pages would otherwise never end */
export const MAX_SCROLL_PX = 40_000;

/** Trigger lazy loading */
export async function scrollThroughPage({ stepPx, maxPx = 40_000 }: { stepPx: number; maxPx?: number }): Promise<void> {
  // Runs inside the page through page.evaluate, so it takes one argument and uses nothing from this module
  const total = Math.min(document.documentElement.scrollHeight, maxPx);
  for (let y = 0; y < total; y += stepPx) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 50));
  }
  window.scrollTo(0, 0);
  await new Promise((r) => setTimeout(r, 50));
}
