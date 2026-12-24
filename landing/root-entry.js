// Only injected into the production root. Browsers always see the landing, signed in or not.
// The installed app (PWA or desktop) opens straight into the application.
(() => {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone || window.backspace) {
    location.replace('/app/' + location.search + location.hash);
  }
})();
