// Loaded before the page is drawn, so a stored theme does not flash
(function () {
    var stored = null
    try { stored = localStorage.getItem('theme') } catch (e) { /* storage is blocked */ }
    var dark = stored ? stored === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
})()
