export const $ = id => document.getElementById(id);
export const show = (id, on = true) => { $(id).hidden = !on; };
export const setText = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
/** An element with text or children, for lists built from data. */
export function element(tag, ...children) {
  const node = document.createElement(tag);
  node.append(...children);
  return node;
}
/** replaceChildren for phones that predate it */
export const fill = (id, ...children) => { $(id).textContent = ""; $(id).append(...children); };
