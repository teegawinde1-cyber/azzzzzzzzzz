(() => {
  'use strict';

  const input = document.getElementById('fileInput');
  const dropzone = document.getElementById('dropzone');
  const fileList = document.getElementById('fileList');
  const fileSummary = document.getElementById('fileSummary');
  const clearBtn = document.getElementById('clearBtn');
  const toast = document.getElementById('toast');
  const fileCount = document.getElementById('fileCount');
  const pageCount = document.getElementById('pageCount');
  const pdfCount = document.getElementById('pdfCount');
  const imagePreviewGrid = document.getElementById('imagePreviewGrid');
  const pdfPreviewList = document.getElementById('pdfPreviewList');
  const emptyPreview = document.getElementById('emptyPreview');
  const previewCount = document.getElementById('previewCount');
  const sceneList = document.getElementById('sceneList');
  const sceneEmpty = document.getElementById('sceneEmpty');
  const addSceneBtn = document.getElementById('addSceneBtn');

  // Les URL temporaires ne vivent que pendant cette session de navigateur.
  let files = [];
  let scenes = [];
  let nextSceneId = 1;
  let toastTimer = null;
  const MAX_FILE_SIZE = 40 * 1024 * 1024;

  function notify(message) {
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3400);
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' o';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' Ko';
    return (bytes / (1024 * 1024)).toFixed(1) + ' Mo';
  }

  function isPdf(file) {
    return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  }

  function releaseFile(item) {
    if (item.url) URL.revokeObjectURL(item.url);
  }

  function createFileRow(item, index) {
    const row = document.createElement('li');
    row.className = 'file-row';

    const type = document.createElement('span');
    type.className = 'file-type';
    type.textContent = item.isPdf ? 'PDF' : 'IMG';

    const info = document.createElement('span');
    info.className = 'file-info';
    const name = document.createElement('b');
    name.textContent = item.file.name;
    const size = document.createElement('small');
    size.textContent = formatSize(item.file.size);
    info.append(name, size);

    const remove = document.createElement('button');
    remove.className = 'remove-file';
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Supprimer ' + item.file.name);
    remove.addEventListener('click', () => {
      releaseFile(item);
      files.splice(index, 1);
      render();
    });

    row.append(type, info, remove);
    return row;
  }

  function sceneName(sceneId) {
    const scene = scenes.find(entry => entry.id === sceneId);
    return scene ? scene.name : '';
  }

  function createSceneSelect(item) {
    const select = document.createElement('select');
    select.className = 'preview-assign';
    select.setAttribute('aria-label', 'Affecter ' + item.file.name + ' à une scène');
    const unassigned = document.createElement('option');
    unassigned.value = '';
    unassigned.textContent = 'Sans scène';
    select.appendChild(unassigned);
    scenes.forEach(scene => {
      const option = document.createElement('option');
      option.value = String(scene.id);
      option.textContent = scene.name;
      select.appendChild(option);
    });
    select.value = item.sceneId ? String(item.sceneId) : '';
    select.addEventListener('change', () => {
      item.sceneId = select.value ? Number(select.value) : null;
      renderScenes();
      notify(item.sceneId ? 'Page ajoutée à « ' + sceneName(item.sceneId) + ' ».' : 'Page retirée de sa scène.');
    });
    return select;
  }

  function createImagePreview(item) {
    const figure = document.createElement('figure');
    figure.className = 'preview-card';
    const img = document.createElement('img');
    img.src = item.url;
    img.alt = 'Aperçu de ' + item.file.name;
    img.loading = 'lazy';
    const caption = document.createElement('figcaption');
    caption.textContent = item.file.name;
    const detail = document.createElement('small');
    detail.textContent = formatSize(item.file.size);
    caption.appendChild(detail);
    figure.append(img, caption, createSceneSelect(item));
    return figure;
  }

  function createPdfPreview(item) {
    const section = document.createElement('section');
    section.className = 'pdf-preview';
    const header = document.createElement('div');
    header.className = 'pdf-preview-head';
    const name = document.createElement('strong');
    name.textContent = item.file.name + ' · ' + formatSize(item.file.size);
    const open = document.createElement('a');
    open.href = item.url;
    open.target = '_blank';
    open.rel = 'noopener noreferrer';
    open.textContent = 'Ouvrir le PDF dans un nouvel onglet ↗';
    header.append(name, open);

    const frame = document.createElement('iframe');
    frame.src = item.url;
    frame.title = 'Aperçu PDF : ' + item.file.name;
    frame.loading = 'lazy';
    frame.setAttribute('allow', 'fullscreen');
    section.append(header, frame);
    return section;
  }

  function renderScenes() {
    if (!sceneList || !sceneEmpty) return;
    sceneList.replaceChildren();
    sceneEmpty.hidden = scenes.length > 0;

    scenes.forEach(scene => {
      const card = document.createElement('article');
      card.className = 'scene-card';
      const head = document.createElement('div');
      head.className = 'scene-card-head';
      const title = document.createElement('div');
      title.className = 'scene-card-title';
      title.textContent = scene.name;
      const members = files.filter(item => !item.isPdf && item.sceneId === scene.id);
      const count = document.createElement('span');
      count.className = 'scene-card-count';
      count.textContent = members.length + ' page(s)';
      head.append(title, count);
      card.appendChild(head);

      if (members.length) {
        const thumbs = document.createElement('div');
        thumbs.className = 'scene-card-pages';
        members.forEach(item => {
          const thumb = document.createElement('img');
          thumb.className = 'scene-page-thumb';
          thumb.src = item.url;
          thumb.alt = item.file.name;
          thumb.title = item.file.name;
          thumbs.appendChild(thumb);
        });
        card.appendChild(thumbs);
      } else {
        const empty = document.createElement('div');
        empty.className = 'scene-empty';
        empty.textContent = 'Aucune page affectée. Choisissez cette scène dans le menu sous une image.';
        card.appendChild(empty);
      }

      const actions = document.createElement('div');
      actions.className = 'scene-actions';
      const rename = document.createElement('button');
      rename.type = 'button';
      rename.textContent = 'Renommer';
      rename.addEventListener('click', () => {
        const proposed = window.prompt('Nouveau nom de la scène :', scene.name);
        if (proposed && proposed.trim()) {
          scene.name = proposed.trim().slice(0, 60);
          renderScenes();
          render();
        }
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Supprimer';
      remove.addEventListener('click', () => {
        if (!window.confirm('Supprimer « ' + scene.name + ' » ? Les images resteront dans la bibliothèque.')) return;
        files.forEach(item => { if (item.sceneId === scene.id) item.sceneId = null; });
        scenes = scenes.filter(entry => entry.id !== scene.id);
        renderScenes();
        render();
        notify('Scène supprimée. Les images ont été conservées.');
      });
      actions.append(rename, remove);
      card.appendChild(actions);
      sceneList.appendChild(card);
    });
  }

  function render() {
    fileList.replaceChildren();
    imagePreviewGrid.replaceChildren();
    pdfPreviewList.replaceChildren();

    let totalBytes = 0;
    let imageTotal = 0;
    let pdfTotal = 0;

    files.forEach((item, index) => {
      totalBytes += item.file.size;
      fileList.appendChild(createFileRow(item, index));
      if (item.isPdf) {
        pdfTotal += 1;
        pdfPreviewList.appendChild(createPdfPreview(item));
      } else {
        imageTotal += 1;
        imagePreviewGrid.appendChild(createImagePreview(item));
      }
    });

    fileCount.textContent = String(files.length);
    pageCount.textContent = String(imageTotal);
    pdfCount.textContent = String(pdfTotal);
    fileSummary.textContent = files.length
      ? files.length + ' fichier(s) · ' + formatSize(totalBytes) + ' au total'
      : 'Aucun fichier sélectionné';
    previewCount.textContent = imageTotal + ' image(s) · ' + pdfTotal + ' PDF';
    emptyPreview.hidden = files.length > 0;
    clearBtn.disabled = files.length === 0;
    renderScenes();
  }

  function addFiles(selected) {
    let added = 0;
    let rejected = 0;
    let tooLarge = 0;

    Array.from(selected).forEach(file => {
      const pdf = isPdf(file);
      const image = file.type.startsWith('image/');
      if (!pdf && !image) {
        rejected += 1;
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        tooLarge += 1;
        return;
      }
      const duplicate = files.some(item =>
        item.file.name === file.name &&
        item.file.size === file.size &&
        item.file.lastModified === file.lastModified
      );
      if (duplicate) return;

      files.push({
        file,
        isPdf: pdf,
        sceneId: null,
        url: URL.createObjectURL(file)
      });
      added += 1;
    });

    render();
    if (added) notify(added + ' fichier(s) ajouté(s). Vos aperçus sont prêts.');
    else if (!rejected && !tooLarge) notify('Ces fichiers sont déjà dans la bibliothèque.');
    if (rejected) notify(rejected + ' fichier(s) ignoré(s) : format non pris en charge.');
    if (tooLarge) notify(tooLarge + ' fichier(s) ignoré(s) : taille supérieure à 40 Mo.');
  }

  input.addEventListener('change', event => {
    addFiles(Array.from(event.target.files || []));
    input.value = '';
  });

  ['dragenter', 'dragover'].forEach(name => {
    dropzone.addEventListener(name, event => {
      event.preventDefault();
      dropzone.classList.add('drag');
    });
  });

  ['dragleave', 'drop'].forEach(name => {
    dropzone.addEventListener(name, event => {
      event.preventDefault();
      dropzone.classList.remove('drag');
    });
  });

  dropzone.addEventListener('drop', event => {
    addFiles(Array.from(event.dataTransfer.files || []));
  });

  dropzone.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      input.click();
    }
  });

  addSceneBtn.addEventListener('click', () => {
    const defaultName = 'Scène ' + (scenes.length + 1);
    const proposed = window.prompt('Donnez un nom à cette scène :', defaultName);
    if (!proposed || !proposed.trim()) return;
    scenes.push({ id: nextSceneId++, name: proposed.trim().slice(0, 60) });
    renderScenes();
    render();
    notify('Scène « ' + proposed.trim().slice(0, 60) + ' » créée.');
  });

  clearBtn.addEventListener('click', () => {
    files.forEach(releaseFile);
    files = [];
    scenes = [];
    render();
    notify('La bibliothèque de cette session a été vidée.');
  });

  document.getElementById('helpBtn').addEventListener('click', () => {
    notify('Importez des images ou des PDF de 40 Mo maximum chacun. Les fichiers restent dans cette page et disparaissent à sa fermeture.');
  });

  document.querySelectorAll('.nav-item').forEach(link => {
    link.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
      link.classList.add('active');
    });
  });

  window.addEventListener('beforeunload', () => {
    files.forEach(releaseFile);
  });

  render();
})();