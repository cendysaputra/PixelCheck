/** Capture prep CSS */
export function buildPrepareCss(hide: readonly string[] = [], remove: readonly string[] = []): string {
  const freeze = [
    "*, *::before, *::after {",
    "  animation-duration: 0s !important;",
    "  animation-delay: 0s !important;",
    "  transition: none !important;",
    "  caret-color: transparent !important;",
    "  scroll-behavior: auto !important;",
    "}",
  ].join("\n");
  const clean = (list: readonly string[]) => list.map((s) => s.trim()).filter(Boolean);
  // WordPress pushes the whole page down by the admin bar's height with html { margin-top: 32px
  // !important } (46px on phones); taking the bar out must give that room back too
  const adminBar = clean(remove).some((s) => /(^|[\s,>+~])#wpadminbar\b/.test(s))
    ? ["html, * html body {\n  margin-top: 0 !important;\n}"]
    : [];
  // One rule each, so one bad selector does not cancel the others
  return [
    freeze,
    ...clean(hide).map((s) => `${s} {\n  visibility: hidden !important;\n}`),
    ...clean(remove).map((s) => `${s} {\n  display: none !important;\n}`),
    ...adminBar,
  ].join("\n");
}

/** Longest stretch scrolled to trigger lazy loading; infinite-scroll pages would otherwise never end */
export const MAX_SCROLL_PX = 40_000;

/** Trigger lazy loading */
export async function scrollThroughPage({ stepPx, maxPx = 40_000 }: { stepPx: number; maxPx?: number }): Promise<void> {
  // Runs inside the page through page.evaluate, so it takes one argument and uses nothing from this module
  // Native lazy images load at once when told to; script lazy loaders still need the scroll
  document.querySelectorAll('img[loading="lazy"], iframe[loading="lazy"]').forEach((el) => el.setAttribute("loading", "eager"));
  // The page can grow while it scrolls (sections loaded on the way), so its height is read each step
  for (let y = 0; y < Math.min(document.documentElement.scrollHeight, maxPx); y += stepPx) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 50));
  }
  window.scrollTo(0, 0);
  await new Promise((r) => setTimeout(r, 50));
}

/** Wait (up to timeoutMs) for images that are still loading, so lazy images appear in the screenshot */
export async function waitForImages({ timeoutMs }: { timeoutMs: number }): Promise<number> {
  // Runs inside the page through page.evaluate
  const pending = Array.from(document.images).filter((img) => !img.complete);
  if (pending.length === 0) return 0;
  const settled = pending.map(
    (img) =>
      new Promise<void>((resolve) => {
        img.addEventListener("load", () => resolve(), { once: true });
        img.addEventListener("error", () => resolve(), { once: true });
      }),
  );
  await Promise.race([Promise.all(settled), new Promise((r) => setTimeout(r, timeoutMs))]);
  return pending.filter((img) => !img.complete).length;
}

/** Stop videos and audio at their first frame so two runs see the same picture; returns how many were stopped */
export function freezeMedia(): number {
  // Runs inside the page through page.evaluate
  const media = Array.from(document.querySelectorAll("video, audio")) as HTMLMediaElement[];
  for (const m of media) {
    m.autoplay = false;
    m.pause();
    try {
      m.currentTime = 0;
    } catch {
      // Not seekable yet; paused is enough
    }
  }
  return media.length;
}

/** Font families whose web font files failed to load; the text then shows in a fallback font */
export function failedFonts(): string[] {
  // Runs inside the page through page.evaluate
  const out = new Set<string>();
  document.fonts.forEach((face) => {
    if (face.status === "error") out.add(face.family.replace(/^["']|["']$/g, ""));
  });
  return [...out];
}

