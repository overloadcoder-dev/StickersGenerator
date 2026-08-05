const root = document.documentElement;
const themeButton = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
const storedTheme = localStorage.getItem('sticker-theme');
const preferredDark = matchMedia('(prefers-color-scheme: dark)').matches;

if (storedTheme === 'dark' || (!storedTheme && preferredDark)) root.dataset.theme = 'dark';

themeButton?.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  localStorage.setItem('sticker-theme', next);
  themeButton.setAttribute('aria-label', `Use ${next === 'dark' ? 'light' : 'dark'} theme`);
});

document.querySelectorAll<HTMLElement>('[data-current-year]').forEach((element) => {
  element.textContent = String(new Date().getFullYear());
});
