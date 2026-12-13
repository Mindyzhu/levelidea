const reveal = document.querySelectorAll('[data-enter]');
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.dataset.enter = 'in';
      observer.unobserve(entry.target);
    }
  });
  reveal.forEach((element) => observer.observe(element));
}

for (const button of document.querySelectorAll('button[aria-controls="work-panel"], button[aria-controls="mobile-sheet"]')) {
  const panel = document.getElementById(button.getAttribute('aria-controls'));
  if (!panel) continue;

  const toggle = (open) => {
    button.setAttribute('aria-expanded', String(open));
    panel.setAttribute('aria-hidden', String(!open));
    panel.classList.toggle('offline-menu-open', open);
    panel.querySelectorAll('a').forEach((link) => { link.tabIndex = open ? 0 : -1; });
  };

  toggle(false);
  button.addEventListener('click', () => toggle(button.getAttribute('aria-expanded') !== 'true'));
  panel.addEventListener('click', (event) => {
    if (event.target.closest('a')) toggle(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
      toggle(false);
      button.focus();
    }
  });
}
