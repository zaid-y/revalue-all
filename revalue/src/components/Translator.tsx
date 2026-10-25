"use client";

import { useEffect } from "react";
import { currentLang } from "@/lib/prefs";
import { makeTranslator } from "@/lib/i18n/translate";

const ATTRS = ["placeholder", "aria-label", "title", "alt"];
// Text people typed (listing details, chat messages) and code stays as it is.
const SKIP = "script, style, textarea, [contenteditable], [translate='no']";

// English mode: swaps the site's Thai text on the page for English, including text that appears later
// (new pages, dialogs, messages). Thai is the source, so Thai mode does nothing and loads nothing.
export default function Translator() {
  useEffect(() => {
    if (currentLang() !== "en") return;
    document.documentElement.lang = "en";
    let observer: MutationObserver | null = null;
    let stopped = false;

    // Changing text React is still hydrating makes it throw the page away and render it again, so the first
    // pass waits until the page has loaded and the browser is idle. Later pages render on the client: no wait.
    const loaded = new Promise<void>((done) => {
      const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(() => done(), { timeout: 1500 }) : setTimeout(done, 300));
      if (document.readyState === "complete") idle();
      else window.addEventListener("load", idle, { once: true });
    });

    void Promise.all([import("@/lib/i18n/en"), loaded]).then(([{ EN }]) => {
      if (stopped) return;
      const translate = makeTranslator(EN);

      const text = (node: Text) => {
        const el = node.parentElement;
        if (!el || el.closest(SKIP)) return;
        const en = translate(node.data);
        if (en === null) return;
        // <option> without a value submits its text: keep the Thai value the code expects.
        if (el instanceof HTMLOptionElement && !el.hasAttribute("value")) el.value = node.data;
        node.data = en;
      };
      const attrs = (el: Element) => {
        if (el.closest(SKIP)) return;
        for (const a of ATTRS) {
          const v = el.getAttribute(a);
          const en = v && translate(v);
          if (en) el.setAttribute(a, en);
        }
      };
      const tree = (root: Node) => {
        if (root.nodeType === Node.TEXT_NODE) return text(root as Text);
        if (!(root instanceof Element)) return;
        attrs(root);
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (n.nodeType === Node.TEXT_NODE) text(n as Text);
          else attrs(n as Element);
        }
      };

      tree(document.documentElement);
      // Translating changes the text again, but English has no Thai left to match, so this settles at once.
      observer = new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === "characterData") text(r.target as Text);
          else if (r.type === "attributes") attrs(r.target as Element);
          else r.addedNodes.forEach(tree);
        }
      });
      observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    });

    return () => {
      stopped = true;
      observer?.disconnect();
    };
  }, []);

  return null;
}
