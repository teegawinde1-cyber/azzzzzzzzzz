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
  const storageProgress = document.getElementById('storageProgress');
  const storageStatus = document.getElementById('storageStatus');

  let files = [];
  let scenes = [];
  let nextSceneId = 1;
  let toastTimer = null;
  let database = null;
  let saveQueue = Promise.resolve();
  let storageAvailable = false;
  const MAX_FILE_SIZE = 150 * 1024 * 1024;
  const DATABASE_NAME = 'MangaToAnimeAI';
  const DATABASE_VERSION = 1;

  function notify(message) {
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3600);
  }

  function setStorageState(message, saved) {
    if (storageStatus) storageStatus.textContent = message;
    if (storageProgress) {
      storageProgress.style.width = saved ? '100%' : '0%';
      storageProgress.style.background = saved ? '#79d9ad' : '#9a80ff';
    }
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('Le stockage local n’est pas disponible dans ce navigateur.'));
        return;
      }
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('workspace')) {
          db.createObjectStore('workspace', { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Ouverture du stockage impossible.'));
      request.onblocked = () => reject(new Error('Le stockage est bloqué par un autre onglet.'));
    });
  }

  function readWorkspace() {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('workspace', 'readonly');
      const request = transaction.objectStore('workspace').get('main');
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('Lecture impossible.'));
    });
  }

  function persistWorkspace() {
    if (!storageAvailable || !database) return Promise.resolve(false);
    const snapshot = {
      id: 'main',
      files: files.map(item => ({
        id: item.id,
        name: item.file.name,
        type: item.file.type,
        size: item.file.size,
        lastModified: item.file.lastModified,
        isPdf: item.isPdf,
        sceneId: item.sceneId,
        cloudFileId: item.cloudFileId || null,
        blob: item.file
      })),
      scenes: scenes.map(scene => ({ id: scene.id, name: scene.name })),
      nextSceneId
    };

    saveQueue = saveQueue.then(() => new Promise((resolve, reject) => {
      const transaction = database.transaction('workspace', 'readwrite');
      transaction.objectStore('workspace').put(snapshot);
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => reject(transaction.error || new Error('Sauvegarde impossible.'));
      transaction.onabort = () => reject(transaction.error || new Error('Sauvegarde interrompue.'));
    })).then(() => {
      setStorageState('Sauvegardé', true);
      return true;
    }).catch(error => {
      setStorageState('Erreur', false);
      console.error('MangaToAnime AI storage:', error);
      notify('La sauvegarde locale a échoué. Vérifiez l’espace disponible sur votre appareil.');
      return false;
    });
    return saveQueue;
  }

  function restoreWorkspace(data) {
    if (!data) return;
    scenes = Array.isArray(data.scenes) ? data.scenes : [];
    nextSceneId = Number(data.nextSceneId) || (scenes.length + 1);
    files = (Array.isArray(data.files) ? data.files : []).filter(item => item && item.blob).map(item => {
      const restoredFile = new File([item.blob], item.name || 'manga-file', {
        type: item.type || item.blob.type || '',
        lastModified: item.lastModified || Date.now()
      });
      return {
        id: item.id || (Date.now() + Math.random()),
        file: restoredFile,
        isPdf: Boolean(item.isPdf),
        sceneId: item.sceneId || null,
        cloudFileId: item.cloudFileId || null,
        url: URL.createObjectURL(restoredFile)
      };
    });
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

  function createFileRow(item) {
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
      files = files.filter(entry => entry.id !== item.id);
      render();
      persistWorkspace();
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
      persistWorkspace();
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
          persistWorkspace();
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
        persistWorkspace();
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
    files.forEach(item => {
      totalBytes += item.file.size;
      fileList.appendChild(createFileRow(item));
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
        id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random(),
        file,
        isPdf: pdf,
        sceneId: null,
        url: URL.createObjectURL(file)
      });
      added += 1;
    });
    render();
    if (added) {
      persistWorkspace();
      notify(added + ' fichier(s) ajouté(s) et sauvegarde en cours.');
    } else if (!rejected && !tooLarge) {
      notify('Ces fichiers sont déjà dans la bibliothèque.');
    }
    if (rejected) notify(rejected + ' fichier(s) ignoré(s) : format non pris en charge.');
    if (tooLarge) notify(tooLarge + ' fichier(s) ignoré(s) : taille supérieure à 150 Mo.');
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
  dropzone.addEventListener('drop', event => addFiles(Array.from(event.dataTransfer.files || [])));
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
    persistWorkspace();
    notify('Scène « ' + proposed.trim().slice(0, 60) + ' » créée.');
  });

  clearBtn.addEventListener('click', () => {
    if (!window.confirm('Vider toute la bibliothèque et supprimer les scènes sauvegardées sur cet appareil ?')) return;
    files.forEach(releaseFile);
    files = [];
    scenes = [];
    nextSceneId = 1;
    render();
    persistWorkspace();
    notify('La bibliothèque et les scènes ont été supprimées.');
  });

  document.getElementById('helpBtn').addEventListener('click', () => {
    notify('Les fichiers et scènes sont sauvegardés automatiquement sur cet appareil, dans ce navigateur. Ils ne sont pas encore envoyés dans le cloud.');
  });

  document.querySelectorAll('.nav-item').forEach(link => {
    link.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
      link.classList.add('active');
    });
  });

  window.addEventListener('beforeunload', () => files.forEach(releaseFile));

  async function initialize() {
    render();
    setStorageState('Connexion…', false);
    try {
      database = await openDatabase();
      storageAvailable = true;
      const saved = await readWorkspace();
      restoreWorkspace(saved);
      render();
      setStorageState('Sauvegarde active', true);
      if (saved && files.length) {
        notify(files.length + ' fichier(s) et ' + scenes.length + ' scène(s) restauré(s).');
      }
    } catch (error) {
      storageAvailable = false;
      setStorageState('Indisponible', false);
      console.error('MangaToAnime AI:', error);
      notify('La sauvegarde automatique n’est pas disponible sur ce navigateur. Les fichiers resteront temporaires.');
    }
  }

  window.MangaWorkspace = {
    getFiles: () => files,
    markUploaded: (localId, cloudFileId) => {
      const item = files.find(entry => entry.id === localId);
      if (item) {
        item.cloudFileId = cloudFileId;
        persistWorkspace();
        render();
      }
    }
  };

  initialize();
})();