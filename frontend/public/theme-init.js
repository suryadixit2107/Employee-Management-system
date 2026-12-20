// Runs before the page is drawn, so a dark-mode user never sees a white flash.
// Same rule as src/components/ThemeToggle.tsx.
(function () {
  try {
    var choice = localStorage.getItem("oji-theme");
    var dark = choice === "dark" || (choice !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) {
      document.documentElement.classList.add("dark");
      document.querySelector('meta[name="theme-color"]').setAttribute("content", "#12100E");
    }
  } catch (e) {
    /* private mode without storage: stay light */
  }
})();
