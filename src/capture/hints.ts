/**
 * Runs in the page: tag elements matched by config selectors with data-figma,
 * so the matcher pairs them with the named Figma layer. Returns the selectors
 * that matched nothing.
 */
export function applySelectorHints(map: Record<string, string>): string[] {
  const missing: string[] = [];
  for (const [layerName, selector] of Object.entries(map)) {
    let el: Element | null = null;
    try {
      el = document.querySelector(selector);
    } catch {
      el = null;
    }
    if (el) el.setAttribute("data-figma", layerName);
    else missing.push(selector);
  }
  return missing;
}
