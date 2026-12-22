/* Menu on small screens. */
(function () {
  'use strict';
  function initPage() {
    const button = document.querySelector('[data-menu]');
    const menu = document.getElementById('menu');
    if (!button || !menu) return;
    const toggle = (open) => {
      button.setAttribute('aria-expanded', String(open));
      menu.classList.toggle('open', open);
    };
    button.addEventListener('click', () => toggle(button.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { toggle(false); button.focus(); }
    });
  }
  window.initPage = initPage;
  initPage();
})();
