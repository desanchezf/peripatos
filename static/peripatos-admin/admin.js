// El admin sigue el tema que se elige en el frontal (selector de la cabecera, como en las apps de la plantilla):
// mismo localStorage (hub-theme:v2:peripatos). Si cambia en otra pestaña, se aplica aquí.
(function () {
  var KEY = 'hub-theme:v2:peripatos';
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY || !e.newValue) return;
    try {
      var t = JSON.parse(e.newValue);
      var h = document.documentElement;
      h.dataset.palette = t.palette;
      h.dataset.mode = t.mode;
      h.setAttribute('data-bs-theme', t.mode);
    } catch (err) {}
  });
})();
