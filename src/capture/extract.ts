import type { ExtractOptions, ExtractResult, RawBox, RawElement } from "./raw.js";

/**
 * Runs inside the browser (passed to page.evaluate), so it must not reference
 * anything outside its own body. Collects every visible element with its box
 * and computed style, relative to the root element.
 */
export function extractElements(options: ExtractOptions): ExtractResult {
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "META", "LINK", "HEAD", "TITLE", "BR", "WBR"]);
  const doc = document;
  let found: Element | null = null;
  if (options.root) {
    try {
      found = doc.querySelector(options.root);
    } catch {
      found = null;
    }
  }
  const rootFound = !options.root || found !== null;
  const root: Element = found ?? doc.documentElement;
  const sx = window.scrollX;
  const sy = window.scrollY;
  const rr = root.getBoundingClientRect();
  const rootBox: RawBox = { x: rr.left + sx, y: rr.top + sy, width: rr.width, height: rr.height };

  const ignored: Element[] = [];
  for (const sel of options.ignore) {
    try {
      doc.querySelectorAll(sel).forEach((el) => ignored.push(el));
    } catch {
      // invalid selector: ignore it rather than failing the whole capture
    }
  }
  const isIgnored = (el: Element) => ignored.some((ig) => ig === el || ig.contains(el));

  const cssEscape = (value: string) => (window.CSS && CSS.escape ? CSS.escape(value) : value.replace(/[^a-zA-Z0-9_-]/g, "\\$&"));
  const selectorFor = (el: Element): string => {
    const parts: string[] = [];
    let cur: Element | null = el;
    while (cur && cur !== doc.documentElement && parts.length < 5) {
      if (cur.id) {
        parts.unshift(`#${cssEscape(cur.id)}`);
        break;
      }
      const tag = cur.tagName.toLowerCase();
      const parent: Element | null = cur.parentElement;
      if (!parent) {
        parts.unshift(tag);
        break;
      }
      const same = Array.from(parent.children).filter((c) => c.tagName === cur!.tagName);
      parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(cur) + 1})` : tag);
      cur = parent;
    }
    return parts.join(" > ") || el.tagName.toLowerCase();
  };

  const toBox = (r: DOMRect): RawBox => ({
    x: r.left + sx - rootBox.x,
    y: r.top + sy - rootBox.y,
    width: r.width,
    height: r.height,
  });

  const ownTextBox = (el: Element, style: CSSStyleDeclaration): RawBox | null => {
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    let onlyText = true;
    el.childNodes.forEach((node) => {
      if (node.nodeType === Node.ELEMENT_NODE) onlyText = false;
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent || !node.textContent.trim()) return;
      const range = doc.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      left = Math.min(left, r.left);
      right = Math.max(right, r.right);
      top = Math.min(top, r.top);
      bottom = Math.max(bottom, r.bottom);
    });
    if (left === Infinity) return null;
    // For text-only elements use the content box vertically: it follows line-height like Figma does.
    if (onlyText) {
      const er = el.getBoundingClientRect();
      const pt = parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth);
      const pb = parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth);
      top = er.top + pt;
      bottom = er.bottom - pb;
    }
    return { x: left + sx - rootBox.x, y: top + sy - rootBox.y, width: right - left, height: bottom - top };
  };

  // Figma has one stroke per layer; on the web a border is often only one side
  // (a nav with a bottom rule), so take the widest visible side.
  const mainBorder = (style: CSSStyleDeclaration) => {
    let best = { width: "0px", style: "none", color: style.borderTopColor };
    for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
      const w = style.getPropertyValue(`border-${side.toLowerCase()}-width`);
      const st = style.getPropertyValue(`border-${side.toLowerCase()}-style`);
      if (st === "none" || st === "hidden") continue;
      if (parseFloat(w) > parseFloat(best.width)) {
        best = { width: w, style: st, color: style.getPropertyValue(`border-${side.toLowerCase()}-color`) };
      }
    }
    return best;
  };

  const elements: RawElement[] = [];
  const ids = new Map<Element, string>();
  let truncated = false;

  const walk = (el: Element, parentId: string | null, depth: number) => {
    if (elements.length >= options.maxElements) {
      truncated = true;
      return;
    }
    if (SKIP.has(el.tagName) || isIgnored(el)) return;
    const style = getComputedStyle(el);
    if (style.display === "none" || parseFloat(style.opacity) === 0) return;
    const rect = el.getBoundingClientRect();
    const hidden = style.visibility === "hidden" || style.visibility === "collapse";
    const sized = rect.width > 0 && rect.height > 0;
    let myId = parentId;
    if (sized && !hidden) {
      myId = `e${elements.length}`;
      ids.set(el, myId);
      let text = "";
      el.childNodes.forEach((n) => {
        if (n.nodeType === Node.TEXT_NODE) text += n.textContent ?? "";
      });
      text = text.replace(/\s+/g, " ").trim();
      const tag = el.tagName.toLowerCase();
      if (!text && (tag === "input" || tag === "button") && (el as HTMLInputElement).value) {
        text = String((el as HTMLInputElement).value).trim();
      }
      const border = mainBorder(style);
      elements.push({
        id: myId,
        selector: selectorFor(el),
        tag,
        box: toBox(rect),
        textBox: text ? ownTextBox(el, style) : null,
        parentId,
        depth,
        text,
        styles: {
          color: style.color,
          backgroundColor: style.backgroundColor,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          fontStyle: style.fontStyle,
          lineHeight: style.lineHeight,
          letterSpacing: style.letterSpacing,
          textTransform: style.textTransform,
          textAlign: style.textAlign,
          borderTopLeftRadius: style.borderTopLeftRadius,
          borderColor: border.color,
          borderWidth: border.width,
          borderStyle: border.style,
          paddingTop: style.paddingTop,
          paddingRight: style.paddingRight,
          paddingBottom: style.paddingBottom,
          paddingLeft: style.paddingLeft,
          rowGap: style.rowGap,
          columnGap: style.columnGap,
          display: style.display,
          flexDirection: style.flexDirection,
          opacity: style.opacity,
        },
        figmaHint: el.getAttribute("data-figma"),
      });
    }
    for (const child of Array.from(el.children)) walk(child, myId, sized && !hidden ? depth + 1 : depth);
  };

  if (rootFound) walk(root, null, 0);
  return {
    elements,
    rootFound,
    rootBox,
    documentWidth: doc.documentElement.scrollWidth,
    documentHeight: doc.documentElement.scrollHeight,
    truncated,
  };
}
