import type { ExtractOptions, ExtractResult, RawBox, RawElement } from "./raw.js";

/** In-page element extraction */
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
  // The whole page is measured from the document's corner, like the full-page screenshot: a margin on
  // <html> (WordPress adds 32px for the admin bar) would otherwise shift every box against the picture
  const rootBox: RawBox = options.root
    ? { x: rr.left + sx, y: rr.top + sy, width: rr.width, height: rr.height }
    : { x: 0, y: 0, width: rr.left + sx + rr.width, height: rr.top + sy + rr.height };

  // Walk stops at ignored elements, so a set lookup is enough
  const ignored = new Set<Element>();
  for (const sel of options.ignore) {
    try {
      doc.querySelectorAll(sel).forEach((el) => ignored.add(el));
    } catch {
      // Skip invalid selector
    }
  }
  // Root inside an ignored element counts as ignored
  let rootIgnored = false;
  ignored.forEach((ig) => {
    if (ig !== root && ig.contains(root)) rootIgnored = true;
  });
  const isIgnored = (el: Element) => rootIgnored || ignored.has(el);

  // nth-of-type suffix, computed once per parent
  const typeSuffix = new Map<Element, string>();
  const nthOfType = (parent: ParentNode, el: Element): string => {
    if (!typeSuffix.has(el)) {
      const counts = new Map<string, number>();
      for (const child of Array.from(parent.children)) counts.set(child.tagName, (counts.get(child.tagName) ?? 0) + 1);
      const seen = new Map<string, number>();
      for (const child of Array.from(parent.children)) {
        const n = (seen.get(child.tagName) ?? 0) + 1;
        seen.set(child.tagName, n);
        typeSuffix.set(child, (counts.get(child.tagName) ?? 0) > 1 ? `:nth-of-type(${n})` : "");
      }
    }
    return typeSuffix.get(el) ?? "";
  };

  // Computed styles are live objects; asking once per element saves a style lookup for every inline child
  const styles = new Map<Element, CSSStyleDeclaration>();
  const styleOf = (node: Element): CSSStyleDeclaration => {
    let st = styles.get(node);
    if (!st) {
      st = getComputedStyle(node);
      styles.set(node, st);
    }
    return st;
  };

  // Inline children that read as part of the parent's text, like links in a sentence
  const isInlineText = (node: Element): boolean => {
    if (SKIP.has(node.tagName) || isIgnored(node)) return false;
    const st = styleOf(node);
    return st.display === "inline" && st.visibility !== "hidden" && st.visibility !== "collapse" && parseFloat(st.opacity) !== 0;
  };
  const hasOwnText = (el: Element): boolean =>
    Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && !!n.textContent && n.textContent.trim() !== "");
  const textOf = (el: Element, withInline: boolean): string => {
    let out = "";
    el.childNodes.forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE) out += n.textContent ?? "";
      else if (withInline && n.nodeType === Node.ELEMENT_NODE) {
        const child = n as Element;
        if (child.tagName === "BR") out += " ";
        else if (isInlineText(child)) out += textOf(child, true);
      }
    });
    return out;
  };

  const cssEscape = (value: string) => (window.CSS && CSS.escape ? CSS.escape(value) : value.replace(/[^a-zA-Z0-9_-]/g, "\\$&"));
  // Five levels name most elements; a path that still matches others grows (up to 12) until it is
  // unique, so the Copy selector button in the report never leads to the wrong element
  const unique = (parts: string[], inShadow: boolean) => {
    if (inShadow) return true;
    try {
      return doc.querySelectorAll(parts.join(" > ")).length <= 1;
    } catch {
      return true;
    }
  };
  const selectorFor = (el: Element): string => {
    const parts: string[] = [];
    let cur: Element | null = el;
    let inShadow = false;
    while (cur && cur !== doc.documentElement && (parts.length < 5 || (parts.length < 12 && !unique(parts, inShadow)))) {
      if (cur.id) {
        parts.unshift(`#${cssEscape(cur.id)}`);
        break;
      }
      const tag = cur.tagName.toLowerCase();
      const parent: Element | null = cur.parentElement;
      if (!parent) {
        // Top of an open shadow root: carry on from its host (Playwright selectors pierce shadow roots)
        const rootNode = cur.getRootNode();
        if (rootNode instanceof ShadowRoot) {
          parts.unshift(`${tag}${nthOfType(rootNode, cur)}`);
          inShadow = true;
          cur = rootNode.host;
          continue;
        }
        parts.unshift(tag);
        break;
      }
      parts.unshift(`${tag}${nthOfType(parent, cur)}`);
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

  const ownTextBox = (el: Element, style: CSSStyleDeclaration, withInline: boolean): RawBox | null => {
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    let onlyText = true;
    el.childNodes.forEach((node) => {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const child = node as Element;
        const merged = withInline && (child.tagName === "BR" || isInlineText(child));
        if (!merged) onlyText = false;
        if (!merged || child.tagName === "BR" || !(child.textContent ?? "").trim()) return;
      } else if (node.nodeType !== Node.TEXT_NODE || !node.textContent || !node.textContent.trim()) {
        return;
      }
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
    // Text content box
    if (onlyText) {
      const er = el.getBoundingClientRect();
      const pt = parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth);
      const pb = parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth);
      top = er.top + pt;
      bottom = er.bottom - pb;
    }
    return { x: left + sx - rootBox.x, y: top + sy - rootBox.y, width: right - left, height: bottom - top };
  };

  // Widest visible border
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

  // Text cut off by its own box: overflow hidden or clip, an ellipsis, or a line clamp, with more to show
  const isClipped = (el: HTMLElement, style: CSSStyleDeclaration): boolean => {
    if (!el.clientWidth || !el.clientHeight) return false;
    const hides = (v: string) => v === "hidden" || v === "clip";
    const clamp = style.getPropertyValue("-webkit-line-clamp");
    const cuts = hides(style.overflowX) || hides(style.overflowY) || style.textOverflow === "ellipsis" || (clamp !== "" && clamp !== "none");
    // Letters with descenders often stick out a few pixels below a tight line height; a hidden line is
    // at least half a font size
    const slack = Math.max(2, (parseFloat(style.fontSize) || 16) / 2);
    return cuts && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + slack);
  };

  // Screen-reader-only text (WordPress .screen-reader-text, Tailwind sr-only): clipped to nothing on screen
  const isVisuallyHidden = (style: CSSStyleDeclaration, rect: DOMRect): boolean => {
    if (rect.width > 2 || rect.height > 2) return false;
    const clip = style.clip.replace(/\s+/g, "");
    return clip === "rect(0px,0px,0px,0px)" || clip === "rect(0,0,0,0)" || clip === "rect(1px,1px,1px,1px)" || /inset\(50%\)/.test(style.clipPath) || (style.overflow === "hidden" && style.position === "absolute");
  };

  // Area an element must touch to count: the root box, or for the whole page at least the viewport
  const areaW = options.root ? rootBox.width : Math.max(rootBox.width, window.innerWidth);
  const areaH = options.root ? rootBox.height : Math.max(rootBox.height, doc.documentElement.scrollHeight, window.innerHeight);
  const touchesArea = (b: RawBox) => b.x < areaW && b.y < areaH && b.x + b.width > 0 && b.y + b.height > 0;

  const elements: RawElement[] = [];
  const ids = new Map<Element, string>();
  let truncated = false;

  // Area an ancestor with overflow hidden lets show, per axis; null where nothing clips
  // positioned: whether the innermost clipping box is positioned; an absolutely positioned element inside a
  // static one is placed against a box further out and escapes its clipping
  type Clip = { x0: number; x1: number; y0: number; y1: number; positioned: boolean } | null;
  // Only hidden and clip: content in a scrolling box (an app shell's main area) is still compared,
  // since scrolling shows it
  const hidesOverflow = (v: string) => v === "hidden" || v === "clip";

  const walk = (el: Element, parentId: string | null, depth: number, parentOpacity: number, parentClip: Clip = null) => {
    if (elements.length >= options.maxElements) {
      truncated = true;
      return;
    }
    if (SKIP.has(el.tagName) || isIgnored(el)) return;
    const style = styleOf(el);
    if (style.display === "none" || parseFloat(style.opacity) === 0) return;
    // Cumulative subtree opacity
    const ownOpacity = parseFloat(style.opacity);
    const opacity = parentOpacity * (Number.isFinite(ownOpacity) ? ownOpacity : 1);
    const rect = el.getBoundingClientRect();
    if (isVisuallyHidden(style, rect)) return;
    const hidden = style.visibility === "hidden" || style.visibility === "collapse";
    const sized = rect.width > 0 && rect.height > 0;
    const box = toBox(rect);
    // A fixed element escapes the clipping of the boxes around it
    const clip: Clip = style.position === "fixed" || (style.position === "absolute" && parentClip && !parentClip.positioned) ? null : parentClip;
    // Slides of a carousel beside the one showing, hidden by the carousel's overflow: not on screen
    const insideClip =
      !clip || (box.x < clip.x1 && box.x + box.width > clip.x0 && box.y < clip.y1 && box.y + box.height > clip.y0);
    // Off-canvas drawers, slides parked to the side: not part of what is on screen
    const onCanvas = touchesArea(box) && insideClip;
    let myId = parentId;
    if (sized && !hidden && onCanvas) {
      myId = `e${elements.length}`;
      ids.set(el, myId);
      // Include inline children only when the element has text of its own
      const withInline = hasOwnText(el);
      let text = textOf(el, withInline).replace(/\s+/g, " ").trim();
      let placeholderColor: string | null = null;
      const tag = el.tagName.toLowerCase();
      if (tag === "select") {
        // The option shown in the closed box, not every option's text run together
        const select = el as HTMLSelectElement;
        text = (select.selectedOptions[0]?.textContent ?? "").replace(/\s+/g, " ").trim();
      }
      if (!text && (tag === "input" || tag === "button" || tag === "textarea")) {
        // A typed value, or else the placeholder that a design of an empty field shows
        const field = el as HTMLInputElement;
        const hiddenType = tag === "input" && ["hidden", "password", "checkbox", "radio", "file", "range", "color"].includes(field.type);
        if (!hiddenType) text = String(field.value || field.placeholder || "").trim();
        if (!hiddenType && !field.value && field.placeholder) placeholderColor = getComputedStyle(el, "::placeholder").color;
      }
      const border = mainBorder(style);
      elements.push({
        id: myId,
        selector: selectorFor(el),
        tag,
        box,
        textBox: text ? ownTextBox(el, style, withInline) : null,
        parentId,
        depth,
        text,
        styles: {
          color: placeholderColor ?? style.color,
          backgroundColor: style.backgroundColor,
          backgroundImage: style.backgroundImage,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          fontStyle: style.fontStyle,
          lineHeight: style.lineHeight,
          letterSpacing: style.letterSpacing,
          textTransform: style.textTransform,
          textDecorationLine: style.textDecorationLine,
          fontVariantCaps: style.fontVariantCaps,
          textAlign: style.textAlign,
          direction: style.direction,
          borderTopLeftRadius: style.borderTopLeftRadius,
          borderTopRightRadius: style.borderTopRightRadius,
          borderBottomRightRadius: style.borderBottomRightRadius,
          borderBottomLeftRadius: style.borderBottomLeftRadius,
          borderColor: border.color,
          borderWidth: border.width,
          borderStyle: border.style,
          boxShadow: style.boxShadow,
          paddingTop: style.paddingTop,
          paddingRight: style.paddingRight,
          paddingBottom: style.paddingBottom,
          paddingLeft: style.paddingLeft,
          borderSides: (["top", "right", "bottom", "left"] as const)
            .map((side) => {
              const st = style.getPropertyValue(`border-${side}-style`);
              return st === "none" || st === "hidden" ? "0" : String(parseFloat(style.getPropertyValue(`border-${side}-width`)) || 0);
            })
            .join(" "),
          rowGap: style.rowGap,
          columnGap: style.columnGap,
          display: style.display,
          flexDirection: style.flexDirection,
          opacity: String(opacity),
        },
        figmaHint: el.getAttribute("data-figma"),
        brokenImage: tag === "img" && (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth === 0,
        clipped: text ? isClipped(el as HTMLElement, style) : undefined,
        picture:
          tag === "img" && (el as HTMLImageElement).naturalWidth > 0
            ? { width: (el as HTMLImageElement).naturalWidth, height: (el as HTMLImageElement).naturalHeight, fit: style.objectFit }
            : undefined,
        stretchedFrom:
          tag === "img" && (el as HTMLImageElement).naturalWidth > 0 && style.objectFit === "fill"
            ? { width: (el as HTMLImageElement).naturalWidth, height: (el as HTMLImageElement).naturalHeight }
            : undefined,
      });
    }
    // An inline SVG is one picture; its paths and shapes are not page elements to compare
    if (el.namespaceURI === "http://www.w3.org/2000/svg") return;
    // Options of a closed select are not on screen
    if (el.tagName === "SELECT") return;
    const childDepth = sized && !hidden && onCanvas ? depth + 1 : depth;
    // What this element's own overflow lets its children show
    let childClip = clip;
    const clipX = hidesOverflow(style.overflowX);
    const clipY = hidesOverflow(style.overflowY);
    if (sized && (clipX || clipY) && el !== doc.documentElement && el !== doc.body) {
      const base = childClip ?? { x0: -Infinity, x1: Infinity, y0: -Infinity, y1: Infinity, positioned: false };
      childClip = {
        x0: clipX ? Math.max(base.x0, box.x) : base.x0,
        x1: clipX ? Math.min(base.x1, box.x + box.width) : base.x1,
        y0: clipY ? Math.max(base.y0, box.y) : base.y0,
        y1: clipY ? Math.min(base.y1, box.y + box.height) : base.y1,
        positioned: style.position !== "static",
      };
    }
    // Web components: what an open shadow root renders, then the light children it slots in
    if (el.shadowRoot) for (const child of Array.from(el.shadowRoot.children)) walk(child, myId, childDepth, opacity, childClip);
    for (const child of Array.from(el.children)) walk(child, myId, childDepth, opacity, childClip);
  };

  if (rootFound) walk(root, null, 0, 1);
  const ignoredBoxes: RawBox[] = [];
  ignored.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) ignoredBoxes.push(toBox(r));
  });
  return {
    ignoredBoxes,
    elements,
    rootFound,
    rootBox,
    documentWidth: doc.documentElement.scrollWidth,
    // On a phone without a meta viewport tag, the page is laid out wider than the screen and zoomed out
    layoutWidth: window.innerWidth,
    documentHeight: doc.documentElement.scrollHeight,
    truncated,
  };
}
