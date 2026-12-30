/** Takes away the logo of web/index.html, which covers the page until there is something to see. */
export function reveal() {
  const s = document.getElementById('splash');
  if (!s || s.classList.contains('gone')) return;
  s.classList.add('gone');
  setTimeout(() => s.remove(), 400);
}
