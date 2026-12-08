/** CSS injected before capture: freeze animations and hide noisy widgets. */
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
  return `${freeze}\n${valid.join(",\n")} {\n  visibility: hidden !important;\n}`;
}

/**
 * Runs in the page: scroll to the bottom in steps so lazy images load,
 * then back to the top.
 */
export async function scrollThroughPage(stepPx: number): Promise<void> {
  const total = document.documentElement.scrollHeight;
  for (let y = 0; y < total; y += stepPx) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 50));
  }
  window.scrollTo(0, 0);
  await new Promise((r) => setTimeout(r, 50));
}
