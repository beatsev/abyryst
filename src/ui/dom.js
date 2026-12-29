/**
 * Create an element: `h('button.primary', { onclick }, 'Text', child)`.
 * Properties go to the element, `aria-*`/`data-*`/`role` become attributes.
 */
export function h(selector, props = {}, ...children) {
  const [tag, ...classes] = selector.split('.');
  const element = document.createElement(tag || 'div');
  if (classes.length > 0) element.className = classes.join(' ');
  if (
    typeof props !== 'object' ||
    props === null ||
    props instanceof Node ||
    Array.isArray(props)
  ) {
    children.unshift(props);
    props = {};
  }
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (/^(aria-|data-|role$|for$)/.test(key)) element.setAttribute(key, value);
    else if (key === 'style') element.style.cssText = value;
    else element[key] = value;
  }
  element.append(
    ...children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false)
  );
  return element;
}

const NS = 'http://www.w3.org/2000/svg';

/** SVG from attributes; children are SVG elements. */
export function svg(tag, attributes = {}, ...children) {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.append(...children);
  return element;
}
