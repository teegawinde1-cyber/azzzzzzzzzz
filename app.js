(() => {
  const input = document.getElementById('fileInput');
  const dropzone = document.getElementById('dropzone');
  const fileList = document.getElementById('fileList');
  const fileSummary = document.getElementById('fileSummary');
  const analyzeBtn = document.getElementById('analyzeBtn');
  const toast = document.getElementById('toast');
  const fileCount = document.getElementById('fileCount');
  const pageCount = document.getElementById('pageCount');
  let files = [];
  let toastTimer;

  function notify(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' o';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' Ko';
    return (bytes / (1024 * 1024)).toFixed(1) + ' Mo';
  }

  function renderFiles() {
    fileList.innerHTML = '';
    files.forEach((file, index) => {
      const row = document.createElement('li');
      row.className = 'file-row';
      const type = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'IMG';
      row.innerHTML = '<span class="file-type">' + type + '</span><span class="file-info"><b></b><small></small></span><button class="remove-file" type="button" aria-label="Supprimer ce fichier">×</button>';
      row.querySelector('b').textContent = file.name;
      row.querySelector('small').textContent = formatSize(file.size);
      row.querySelector('button').addEventListener('click', () => {
        files.splice(index, 1);
        renderFiles();
      });
      fileList.appendChild(row);
    });
    const total = files.reduce((sum, file) => sum + file.size, 0);
    fileCount.textContent = String(files.length);
    pageCount.textContent = String(files.filter(file => file.type.startsWith('image/')).length);
    fileSummary.textContent = files.length ? files.length + ' fichier(s) sélectionné(s) · ' + formatSize(total) : 'Aucun fichier sélectionné';
    analyzeBtn.disabled = files.length === 0;
  }

  function addFiles(selected) {
    const accepted = Array.from(selected).filter(file =>
      file.type.startsWith('image/') || file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    );
    const rejected = selected.length - accepted.length;
    accepted.forEach(file => {
      if (!files.some(existing => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified)) files.push(file);
    });
    renderFiles();
    if (rejected) notify(rejected + ' fichier(s) ignoré(s) : format non pris en charge.');
    else if (accepted.length) notify(accepted.length + ' fichier(s) ajouté(s).');
  }

  input.addEventListener('change', event => {
    addFiles(Array.from(event.target.files || []));
    input.value = '';
  });

  ['dragenter', 'dragover'].forEach(name => dropzone.addEventListener(name, event => {
    event.preventDefault();
    dropzone.classList.add('drag');
  }));
  ['dragleave', 'drop'].forEach(name => dropzone.addEventListener(name, event => {
    event.preventDefault();
    dropzone.classList.remove('drag');
  }));
  dropzone.addEventListener('drop', event => addFiles(Array.from(event.dataTransfer.files || [])));

  analyzeBtn.addEventListener('click', () => {
    if (!files.length) return;
    notify('Pages prêtes pour la prochaine étape. L’analyse IA n’est pas encore activée dans ce prototype.');
  });
  document.getElementById('helpBtn').addEventListener('click', () => {
    notify('Prototype v0.1 : import local de PDF et images. Aucune donnée n’est envoyée sur un serveur.');
  });

  document.querySelectorAll('.nav-item').forEach(link => {
    link.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
      link.classList.add('active');
    });
  });
  renderFiles();
})();
