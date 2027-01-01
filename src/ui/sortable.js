// Dragging the items of a list by a handle, with finger or mouse. The up and down buttons do the same without dragging.

/** Position where an item lands: how many of the others have their middle above `y`. */
export const dropIndex = (y, boxes) => boxes.filter(({ top, height }) => top + height / 2 < y).length;

const EDGE = 90; // px from the top or bottom of the screen where the page scrolls along

/** `onmove(element, index)` is called once, when the finger leaves, and only if the position changed. */
export function makeSortable(list, { handle, onmove }) {
  list.addEventListener('pointerdown', event => {
    const grip = event.target.closest(handle);
    if (!grip || (event.button ?? 0) !== 0) return;
    event.preventDefault();
    const item = grip.closest('li');
    const original = [...list.children].indexOf(item);
    item.classList.add('dragging');

    // On the document: moving the item in the page would make the handle lose the finger.
    const move = ({ clientY }) => {
      const others = [...list.children].filter(child => child !== item);
      const index = dropIndex(
        clientY,
        others.map(child => child.getBoundingClientRect())
      );
      if ([...list.children].indexOf(item) !== index) list.insertBefore(item, others[index] ?? null);
      if (clientY < EDGE) window.scrollBy(0, -12);
      else if (clientY > window.innerHeight - EDGE) window.scrollBy(0, 12);
    };
    const stop = cancelled => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', drop);
      document.removeEventListener('pointercancel', cancel);
      item.classList.remove('dragging');
      const index = [...list.children].indexOf(item);
      if (index !== original) onmove(item, cancelled ? original : index);
    };
    const drop = () => stop(false);
    const cancel = () => stop(true);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', drop);
    document.addEventListener('pointercancel', cancel);
  });
  return list;
}
