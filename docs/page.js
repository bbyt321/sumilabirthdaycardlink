const dialog = document.querySelector('dialog');
const slides = Array.from(document.querySelectorAll('.shots a'));
let index = 0;
function display(target) {
  index = (target + slides.length) % slides.length;
  const slide = slides[index];
  const image = document.querySelector('#preview');
  image.src = slide.href;
  image.alt = slide.querySelector('img').alt;
  document.querySelector('#caption').textContent = slide.textContent;
}
if (dialog.showModal) {
  slides.forEach((link, i) => link.onclick = event => {
    event.preventDefault();
    display(i);
    dialog.showModal();
  });
  document.querySelector('#close').onclick = () => dialog.close();
  document.querySelector('#previous').onclick = () => display(index - 1);
  document.querySelector('#next').onclick = () => display(index + 1);
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  dialog.onkeydown = event => {
    if (event.key === 'ArrowRight') display(index + 1);
    if (event.key === 'ArrowLeft') display(index - 1);
  };
}

// The bundled link also works with scripts disabled and when opened locally.
if (location.protocol === 'https:') {
  import('./releases.js').then(async ({latestApk, compareVersions}) => {
    const update = await latestApk();
    const info = document.querySelector('#release');
    if (update && compareVersions(update.version, info.dataset.version) > 0) {
      document.querySelector('#download').href = update.url;
      info.dataset.version = update.version;
      info.textContent = `v${update.version} · ${(update.size / 1e6).toFixed(1)} MB`;
    }
  }).catch(() => {});
}
