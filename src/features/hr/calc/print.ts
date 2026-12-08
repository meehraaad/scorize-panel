/**
 * Prints the month's slip alone (owner decision 3 of lang's PLAN: a print stylesheet, saved as a PDF
 * from the browser's print dialog, no new dependency). `<html data-print="slip">` hides the rest of
 * the page while printing (`styles/index.css`).
 */
export function printSlip() {
  const root = document.documentElement;
  root.dataset.print = 'slip';
  const done = () => {
    delete root.dataset.print;
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}
