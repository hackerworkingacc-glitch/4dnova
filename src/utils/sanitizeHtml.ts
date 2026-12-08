const BLOCKED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'applet',
  'link',
  'meta',
  'base',
  'form',
  'input',
  'textarea',
  'button',
  'select',
  'svg',
  'math'
]);

/**
 * Sanitizes third-party/archived HTML strings before injecting with dangerouslySetInnerHTML.
 * Strips executable elements, inline event handlers, and javascript:/data: URLs while preserving
 * legitimate table, card, and editorial formatting classes.
 */
export function sanitizeHtml(dirty: string): string {
  if (!dirty) return '';
  if (typeof DOMParser === 'undefined') {
    return dirty.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  }

  const doc = new DOMParser().parseFromString(dirty, 'text/html');
  const walk = (root: Element) => {
    const children = Array.from(root.children);
    for (const el of children) {
      const tag = el.tagName.toLowerCase();
      if (BLOCKED_TAGS.has(tag)) {
        el.remove();
        continue;
      }

      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim();

        if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') {
          el.removeAttribute(attr.name);
          continue;
        }

        if (name === 'href' || name === 'src' || name === 'xlink:href') {
          const normalized = val.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
          if (
            normalized.startsWith('javascript:') ||
            normalized.startsWith('vbscript:') ||
            normalized.startsWith('data:text/html')
          ) {
            el.removeAttribute(attr.name);
          }
          continue;
        }

        if (name === 'style') {
          const lower = val.toLowerCase();
          if (lower.includes('expression(') || lower.includes('javascript:') || lower.includes('url(')) {
            el.removeAttribute(attr.name);
          }
        }
      }

      if (tag === 'a' && el.getAttribute('target') === '_blank') {
        el.setAttribute('rel', 'noopener noreferrer');
      }

      walk(el);
    }
  };

  walk(doc.body);
  return doc.body.innerHTML;
}
