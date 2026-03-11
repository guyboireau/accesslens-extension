(() => {
  "use strict";

  // ── Color utilities for contrast checking ──────────────────────────

  function parseColor(raw) {
    const m = raw.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
  }

  function compositeOnWhite(fg) {
    if (!fg || fg.a === 1) return fg;
    const a = fg.a;
    return {
      r: Math.round(fg.r * a + 255 * (1 - a)),
      g: Math.round(fg.g * a + 255 * (1 - a)),
      b: Math.round(fg.b * a + 255 * (1 - a)),
      a: 1,
    };
  }

  function luminance({ r, g, b }) {
    const [rs, gs, bs] = [r, g, b].map((c) => {
      c = c / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
  }

  function contrastRatio(c1, c2) {
    const l1 = luminance(c1);
    const l2 = luminance(c2);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function getEffectiveBg(el) {
    let node = el;
    while (node && node !== document.documentElement) {
      const bg = getComputedStyle(node).backgroundColor;
      const parsed = parseColor(bg);
      if (parsed && parsed.a > 0) {
        return parsed.a < 1 ? compositeOnWhite(parsed) : parsed;
      }
      node = node.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }

  function isLargeText(el) {
    const style = getComputedStyle(el);
    const size = parseFloat(style.fontSize);
    const bold = parseInt(style.fontWeight, 10) >= 700 || style.fontWeight === "bold";
    return size >= 24 || (size >= 18.66 && bold);
  }

  // ── Helpers ────────────────────────────────────────────────────────

  function getSelector(el) {
    if (el.id) return `#${CSS.escape(el.id)}`;
    const tag = el.tagName.toLowerCase();
    const cls = [...el.classList].slice(0, 2).map(c => `.${CSS.escape(c)}`).join("");
    const parent = el.parentElement;
    if (!parent) return tag + cls;
    const siblings = [...parent.children].filter((c) => c.tagName === el.tagName);
    const idx = siblings.indexOf(el);
    const nth = siblings.length > 1 ? `:nth-of-type(${idx + 1})` : "";
    return tag + cls + nth;
  }

  function truncateHtml(el, max = 120) {
    const clone = el.cloneNode(false);
    let html = clone.outerHTML || "";
    return html.length > max ? html.slice(0, max) + "…>" : html;
  }

  function getAccessibleName(el) {
    return (
      el.getAttribute("aria-label") ||
      el.getAttribute("aria-labelledby") ||
      el.getAttribute("title") ||
      el.innerText?.trim() ||
      ""
    );
  }

  function isHidden(el) {
    if (el.getAttribute("aria-hidden") === "true") return true;
    const style = getComputedStyle(el);
    return style.display === "none" || style.visibility === "hidden" || style.opacity === "0";
  }

  function visible(el) {
    return !isHidden(el);
  }

  // ── Issue factory ──────────────────────────────────────────────────

  function issue(id, severity, title, description, wcag, wcagLevel, el, premium = false) {
    return {
      id,
      severity,
      title,
      description,
      wcag,
      wcagLevel,
      selector: el ? getSelector(el) : null,
      html: el ? truncateHtml(el) : null,
      premium,
    };
  }

  // ── Checks ─────────────────────────────────────────────────────────

  function checkImagesAlt(issues) {
    document.querySelectorAll("img").forEach((img) => {
      if (!visible(img)) return;
      if (!img.hasAttribute("alt")) {
        issues.push(
          issue(
            "img-alt-missing",
            "critical",
            "Image sans attribut alt",
            `L'image "${img.src.split("/").pop() || "image"}" n'a pas d'attribut alt. Les lecteurs d'écran ne pourront pas la décrire.`,
            "1.1.1",
            "A",
            img
          )
        );
      } else if (img.alt.trim() === "" && !img.getAttribute("role")?.includes("presentation")) {
        const isDecoration = img.closest("a, button") || img.getAttribute("role") === "presentation";
        if (!isDecoration) {
          issues.push(
            issue(
              "img-alt-empty",
              "warning",
              "Image avec alt vide",
              `L'image est marquée comme décorative (alt=""). Vérifiez qu'elle n'apporte pas d'information.`,
              "1.1.1",
              "A",
              img
            )
          );
        }
      }
    });
  }

  function checkFormLabels(issues) {
    const inputs = document.querySelectorAll(
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), select, textarea'
    );
    inputs.forEach((input) => {
      if (!visible(input)) return;
      const hasLabel =
        input.id && document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
      const wrappedInLabel = input.closest("label");
      const ariaLabel = input.getAttribute("aria-label");
      const ariaLabelledby = input.getAttribute("aria-labelledby");

      if (!hasLabel && !wrappedInLabel && !ariaLabel && !ariaLabelledby) {
        issues.push(
          issue(
            "form-label-missing",
            "critical",
            "Champ de formulaire sans label",
            `Un champ ${input.tagName.toLowerCase()} (type="${input.type || "text"}") n'a pas de label associé.`,
            "1.3.1",
            "A",
            input
          )
        );
      }
    });
  }

  function checkEmptyLinks(issues) {
    document.querySelectorAll("a[href]").forEach((a) => {
      if (!visible(a)) return;
      const name = getAccessibleName(a);
      const hasImg = a.querySelector("img[alt]");
      const hasSvgTitle = a.querySelector("svg title");
      if (!name && !hasImg && !hasSvgTitle) {
        issues.push(
          issue(
            "link-empty",
            "critical",
            "Lien sans texte accessible",
            "Ce lien n'a aucun texte, aria-label, ou image avec alt. Il est invisible pour les technologies d'assistance.",
            "2.4.4",
            "A",
            a
          )
        );
      }
    });
  }

  function checkEmptyButtons(issues) {
    document.querySelectorAll('button, [role="button"]').forEach((btn) => {
      if (!visible(btn)) return;
      const name = getAccessibleName(btn);
      const hasImg = btn.querySelector("img[alt]");
      const hasSvgTitle = btn.querySelector("svg title");
      if (!name && !hasImg && !hasSvgTitle) {
        issues.push(
          issue(
            "button-empty",
            "critical",
            "Bouton sans texte accessible",
            "Ce bouton n'a aucun texte ni aria-label. Les utilisateurs de lecteurs d'écran ne sauront pas son rôle.",
            "4.1.2",
            "A",
            btn
          )
        );
      }
    });
  }

  function checkDocumentLang(issues) {
    const lang = document.documentElement.getAttribute("lang");
    if (!lang || lang.trim() === "") {
      issues.push(
        issue(
          "html-lang-missing",
          "critical",
          "Attribut lang manquant sur <html>",
          "La page n'a pas d'attribut lang. Les lecteurs d'écran ne pourront pas déterminer la langue du contenu.",
          "3.1.1",
          "A",
          document.documentElement
        )
      );
    }
  }

  function checkPageTitle(issues) {
    const title = document.title?.trim();
    if (!title) {
      issues.push(
        issue(
          "page-title-missing",
          "critical",
          "Titre de page manquant",
          "La page n'a pas de balise <title>. Les utilisateurs ne peuvent pas identifier la page dans leurs onglets.",
          "2.4.2",
          "A",
          null
        )
      );
    }
  }

  function checkHeadingHierarchy(issues) {
    const headings = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter(visible);
    const h1Count = headings.filter((h) => h.tagName === "H1").length;

    if (h1Count === 0 && headings.length > 0) {
      issues.push(
        issue(
          "heading-no-h1",
          "warning",
          "Pas de titre H1",
          "La page n'a aucun titre de niveau H1. Chaque page devrait avoir un titre principal.",
          "1.3.1",
          "A",
          null
        )
      );
    } else if (h1Count > 1) {
      issues.push(
        issue(
          "heading-multiple-h1",
          "warning",
          "Plusieurs titres H1",
          `La page contient ${h1Count} titres H1. Il est recommandé d'en avoir un seul.`,
          "1.3.1",
          "A",
          headings.filter((h) => h.tagName === "H1")[1]
        )
      );
    }

    for (let i = 1; i < headings.length; i++) {
      const prev = parseInt(headings[i - 1].tagName[1], 10);
      const curr = parseInt(headings[i].tagName[1], 10);
      if (curr > prev + 1) {
        issues.push(
          issue(
            "heading-skipped",
            "warning",
            `Niveau de titre sauté : H${prev} → H${curr}`,
            `Un titre H${curr} suit un H${prev}. Le niveau H${prev + 1} est manquant, ce qui rompt la hiérarchie.`,
            "1.3.1",
            "A",
            headings[i]
          )
        );
      }
    }
  }

  function checkColorContrast(issues) {
    const textSelector = "p, span, a, li, td, th, label, h1, h2, h3, h4, h5, h6, button, input, textarea, select, dt, dd, blockquote, figcaption, summary, strong, em, b, i, small, div, section";
    const seen = new Set();
    const MAX_ELEMENTS = 500;
    let checked = 0;

    const elements = document.querySelectorAll(textSelector);
    for (const el of elements) {
      if (checked >= MAX_ELEMENTS) break;

      const text = el.childNodes.length > 0 &&
        [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!text || !visible(el)) continue;

      const style = getComputedStyle(el);
      const fg = parseColor(style.color);
      if (!fg) continue;

      const bg = getEffectiveBg(el);
      const fgComposite = fg.a < 1 ? compositeOnWhite(fg) : fg;

      const ratio = contrastRatio(fgComposite, bg);
      const large = isLargeText(el);
      const aaThreshold = large ? 3 : 4.5;
      const aaaThreshold = large ? 4.5 : 7;

      const key = `${style.color}|${bg.r},${bg.g},${bg.b}|${large}`;
      if (seen.has(key)) continue;
      seen.add(key);
      checked++;

      if (ratio < aaThreshold) {
        issues.push(
          issue(
            "contrast-fail-aa",
            "critical",
            `Contraste insuffisant (${ratio.toFixed(1)}:1)`,
            `Le texte "${el.textContent.trim().slice(0, 40)}…" a un ratio de contraste de ${ratio.toFixed(2)}:1. Le minimum WCAG AA est ${aaThreshold}:1${large ? " (grand texte)" : ""}.`,
            "1.4.3",
            "AA",
            el,
            true
          )
        );
      } else if (ratio < aaaThreshold) {
        issues.push(
          issue(
            "contrast-fail-aaa",
            "info",
            `Contraste sous le niveau AAA (${ratio.toFixed(1)}:1)`,
            `Le texte a un ratio de ${ratio.toFixed(2)}:1. Il passe AA mais pas AAA (${aaaThreshold}:1 requis).`,
            "1.4.6",
            "AAA",
            el,
            true
          )
        );
      }
    }
  }

  function checkLandmarks(issues) {
    const hasMain = document.querySelector('main, [role="main"]');
    const hasNav = document.querySelector('nav, [role="navigation"]');

    if (!hasMain) {
      issues.push(
        issue(
          "landmark-no-main",
          "warning",
          "Pas de landmark <main>",
          "La page n'a pas de zone principale (<main> ou role='main'). Les utilisateurs de lecteurs d'écran ne peuvent pas naviguer directement au contenu.",
          "1.3.1",
          "A",
          null
        )
      );
    }
    if (!hasNav && document.querySelectorAll("a[href]").length > 5) {
      issues.push(
        issue(
          "landmark-no-nav",
          "info",
          "Pas de landmark <nav>",
          "La page contient des liens mais pas de <nav>. Regrouper la navigation dans un <nav> améliore l'accessibilité.",
          "1.3.1",
          "A",
          null
        )
      );
    }
  }

  function checkExternalLinks(issues) {
    document.querySelectorAll('a[target="_blank"]').forEach((a) => {
      if (!visible(a)) return;
      const rel = (a.getAttribute("rel") || "").toLowerCase();
      if (!rel.includes("noopener") && !rel.includes("noreferrer")) {
        issues.push(
          issue(
            "link-noopener",
            "warning",
            'Lien target="_blank" sans rel="noopener"',
            "Ce lien s'ouvre dans un nouvel onglet sans rel='noopener'. Risque de sécurité (reverse tabnapping) et mauvaise UX.",
            "3.2.5",
            "AAA",
            a
          )
        );
      }
      const text = getAccessibleName(a);
      if (text && !text.match(/nouve|new|extern|ouvre/i)) {
        issues.push(
          issue(
            "link-new-tab-warning",
            "info",
            "Lien ouvrant un nouvel onglet sans avertissement",
            `Le lien "${text.slice(0, 40)}" s'ouvre dans un nouvel onglet sans en informer l'utilisateur.`,
            "3.2.5",
            "AAA",
            a
          )
        );
      }
    });
  }

  function checkTabIndex(issues) {
    document.querySelectorAll("[tabindex]").forEach((el) => {
      const val = parseInt(el.getAttribute("tabindex"), 10);
      if (val > 0) {
        issues.push(
          issue(
            "tabindex-positive",
            "warning",
            `tabindex="${val}" positif`,
            "Un tabindex positif modifie l'ordre naturel de navigation au clavier. Utilisez tabindex='0' ou restructurez le DOM.",
            "2.4.3",
            "A",
            el
          )
        );
      }
    });
  }

  function checkAutoplayMedia(issues) {
    document.querySelectorAll("video[autoplay], audio[autoplay]").forEach((media) => {
      if (!visible(media)) return;
      const muted = media.hasAttribute("muted");
      if (!muted) {
        issues.push(
          issue(
            "media-autoplay",
            "critical",
            "Média en lecture automatique avec son",
            `Un élément ${media.tagName.toLowerCase()} démarre automatiquement avec le son activé. Cela perturbe les utilisateurs de lecteurs d'écran.`,
            "1.4.2",
            "A",
            media
          )
        );
      }
    });
  }

  function checkSmallTouchTargets(issues) {
    const interactiveSelector = 'a[href], button, input, select, textarea, [role="button"], [role="link"], [role="checkbox"], [role="radio"]';
    document.querySelectorAll(interactiveSelector).forEach((el) => {
      if (!visible(el)) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      if (rect.width < 24 || rect.height < 24) {
        issues.push(
          issue(
            "touch-target-small",
            "warning",
            `Cible tactile trop petite (${Math.round(rect.width)}×${Math.round(rect.height)}px)`,
            `Cet élément interactif fait ${Math.round(rect.width)}×${Math.round(rect.height)}px. La taille minimale recommandée est 24×24px (WCAG 2.5.8).`,
            "2.5.8",
            "AA",
            el,
            true
          )
        );
      }
    });
  }

  function checkAriaAttributes(issues) {
    document.querySelectorAll("[aria-hidden='true']").forEach((el) => {
      if (el.matches("a[href], button, input, select, textarea") && visible(el)) {
        issues.push(
          issue(
            "aria-hidden-focusable",
            "critical",
            'Élément focusable avec aria-hidden="true"',
            "Un élément interactif est caché des technologies d'assistance mais reste focusable au clavier.",
            "4.1.2",
            "A",
            el,
            true
          )
        );
      }
    });

    document.querySelectorAll("[role]").forEach((el) => {
      if (!visible(el)) return;
      const role = el.getAttribute("role");
      const validRoles = [
        "alert", "alertdialog", "application", "article", "banner", "button",
        "cell", "checkbox", "columnheader", "combobox", "complementary",
        "contentinfo", "definition", "dialog", "directory", "document",
        "feed", "figure", "form", "grid", "gridcell", "group", "heading",
        "img", "link", "list", "listbox", "listitem", "log", "main",
        "marquee", "math", "menu", "menubar", "menuitem", "menuitemcheckbox",
        "menuitemradio", "navigation", "none", "note", "option", "presentation",
        "progressbar", "radio", "radiogroup", "region", "row", "rowgroup",
        "rowheader", "scrollbar", "search", "searchbox", "separator",
        "slider", "spinbutton", "status", "switch", "tab", "table",
        "tablist", "tabpanel", "term", "textbox", "timer", "toolbar",
        "tooltip", "tree", "treegrid", "treeitem"
      ];
      if (role && !validRoles.includes(role)) {
        issues.push(
          issue(
            "aria-invalid-role",
            "warning",
            `Rôle ARIA invalide : "${role}"`,
            `L'attribut role="${role}" n'est pas un rôle ARIA valide.`,
            "4.1.2",
            "A",
            el,
            true
          )
        );
      }
    });
  }

  // ── Main audit function ────────────────────────────────────────────

  function runAudit() {
    const issues = [];

    // Free checks
    checkImagesAlt(issues);
    checkFormLabels(issues);
    checkEmptyLinks(issues);
    checkEmptyButtons(issues);
    checkDocumentLang(issues);
    checkPageTitle(issues);
    checkHeadingHierarchy(issues);
    checkExternalLinks(issues);
    checkTabIndex(issues);
    checkAutoplayMedia(issues);
    checkLandmarks(issues);

    // Premium checks (still run, flagged as premium in results)
    checkColorContrast(issues);
    checkSmallTouchTargets(issues);
    checkAriaAttributes(issues);

    const stats = {
      critical: issues.filter((i) => i.severity === "critical").length,
      warning: issues.filter((i) => i.severity === "warning").length,
      info: issues.filter((i) => i.severity === "info").length,
      total: issues.length,
    };

    const score = Math.max(
      0,
      Math.min(100, 100 - stats.critical * 10 - stats.warning * 3 - stats.info * 1)
    );

    return {
      url: location.href,
      title: document.title,
      timestamp: Date.now(),
      issues,
      stats,
      score,
    };
  }

  return runAudit();
})();
