// Loads the English of the shared scripts and of the administration, only when the interface is in English.
// Runs while the page is being read, so every sentence is ready before the scripts that use it.
if (KinoI18n.lang === 'en') {
  for (const name of ['shell', 'player', 'pages', 'requests', 'account', 'admin-requests', 'admin-users', 'admin-system', 'admin-folders', 'admin-options', 'admin-federation', 'services']) {
    document.write(`<script src="/gestion/i18n/en-${name}.js"></` + 'script>');
  }
}
