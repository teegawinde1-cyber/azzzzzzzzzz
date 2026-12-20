import { Client } from 'https://sdk.appwrite.io/web/30.1.0/client.js';
import { Account } from 'https://sdk.appwrite.io/web/30.1.0/account.js';
import { Storage } from 'https://sdk.appwrite.io/web/30.1.0/storage.js';
import { Functions } from 'https://sdk.appwrite.io/web/30.1.0/functions.js';

(() => {
  'use strict';
  const ENDPOINT = 'https://fra.cloud.appwrite.io/v1';
  const PROJECT_ID = '6b27171c0016c109c8f0';
  const BUCKET_ID = 'manga-sources';

  const el = id => document.getElementById(id);
  const loginButton = el('cloudLoginBtn');
  const modal = el('cloudModal');
  const closeButton = el('cloudModalClose');
  const form = el('cloudLoginForm');
  const emailInput = el('cloudEmail');
  const passwordInput = el('cloudPassword');
  const submitButton = el('cloudSubmitBtn');
  const logoutButton = el('cloudLogoutBtn');
  const uploadButton = el('cloudUploadBtn');
  const status = el('cloudUserStatus');
  const dot = el('cloudDot');
  const uploadStatus = el('cloudUploadStatus');
  const cloudLibraryStatus = el('cloudLibraryStatus');
  const cloudFileList = el('cloudFileList');
  const cloudRefreshButton = el('cloudRefreshBtn');

  let account = null;
  let storage = null;
  let functions = null;
  let currentUser = null;
  let busy = false;
  let ready = false;
  let mfaChallengeId = null;
  let mfaPanel = null;

  function message(text) {
    const toast = el('toast');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('show');
    window.clearTimeout(window.__mtaToastTimer);
    window.__mtaToastTimer = window.setTimeout(() => toast.classList.remove('show'), 4200);
  }
  function showModal() {
    modal.hidden = false;
    form.hidden = Boolean(currentUser);
    logoutButton.hidden = !currentUser;
    el('cloudModalTitle').textContent = currentUser ? 'Votre studio est connecté' : 'Connexion à votre studio';
    modal.querySelector('.cloud-modal-card > p').textContent = currentUser
      ? 'Votre session Appwrite est active. Vous pouvez envoyer vos fichiers vers votre stockage privé.'
      : 'Connectez-vous avec le compte créé dans Appwrite. Il n’y a pas d’inscription publique sur ce site.';
  }
  function hideModal() { modal.hidden = true; }
  function updateUI() {
    status.textContent = currentUser ? (currentUser.name || currentUser.email || 'Connecté') : (ready ? 'Cloud non connecté' : 'Initialisation…');
    dot.style.background = currentUser ? '#79d9ad' : '#d5a64f';
    loginButton.textContent = currentUser ? 'Mon compte' : 'Se connecter';
    loginButton.disabled = !ready;
    logoutButton.hidden = !currentUser;
    const hasFiles = Boolean(window.MangaWorkspace && window.MangaWorkspace.getFiles().length);
    uploadButton.disabled = !ready || !currentUser || !hasFiles || busy;
    if (cloudRefreshButton) cloudRefreshButton.disabled = !ready || !currentUser || busy;
  }
  function friendlyError(error) {
    const raw = error && error.message ? error.message : 'Une erreur inconnue est survenue.';
    if (/Invalid credentials|user_invalid_credentials/i.test(raw)) return 'Adresse e-mail ou mot de passe incorrect.';
    if (/origin|platform|CORS/i.test(raw)) return 'Appwrite refuse le domaine du site. Vérifiez la plateforme Web dans Appwrite.';
    if (/^(failed to fetch|networkerror|load failed)$/i.test(raw.trim())) return 'Connexion impossible. Vérifiez votre accès Internet.';
    return raw + (error && error.code ? ' (' + error.code + ')' : '');
  }

  function showMfaPanel() {
    if (!mfaPanel) {
      mfaPanel = document.createElement('div');
      mfaPanel.id = 'cloudMfaPanel';
      mfaPanel.innerHTML = '<p class="cloud-modal-help">Un code de sécurité vient d’être demandé par e-mail. Saisissez-le ci-dessous.</p><label for="cloudMfaCode">Code reçu par e-mail</label><input id="cloudMfaCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="Code de vérification"><button class="primary-btn" id="cloudMfaVerify" type="button">Vérifier le code</button>';
      form.insertAdjacentElement('afterend', mfaPanel);
      document.getElementById('cloudMfaVerify').addEventListener('click', verifyMfaCode);
    }
    form.hidden = true;
    mfaPanel.hidden = false;
  }

  async function verifyMfaCode() {
    const codeInput = el('cloudMfaCode');
    const verifyButton = el('cloudMfaVerify');
    const otp = codeInput.value.trim();
    if (!mfaChallengeId || !otp) {
      message('Saisissez le code reçu par e-mail.');
      return;
    }
    busy = true;
    verifyButton.disabled = true;
    verifyButton.textContent = 'Vérification…';
    try {
      await account.updateMfaChallenge({ challengeId: mfaChallengeId, otp });
      currentUser = await account.get();
      mfaChallengeId = null;
      passwordInput.value = '';
      mfaPanel.hidden = true;
      logoutButton.hidden = false;
      uploadStatus.textContent = 'Connecté : votre espace cloud privé est prêt.';
      updateUI();
      message('Vérification réussie. Votre studio est connecté.');
      await refreshCloudLibrary();
    } catch (error) {
      console.error('MangaToAnime AI MFA verification:', error);
      message('Code non accepté : ' + friendlyError(error));
    } finally {
      busy = false;
      verifyButton.disabled = false;
      verifyButton.textContent = 'Vérifier le code';
      updateUI();
    }
  }

  async function beginEmailMfa() {
    const challenge = await account.createMfaChallenge({ factor: 'email' });
    mfaChallengeId = challenge.$id;
    showMfaPanel();
    message('Défi MFA créé. Si le facteur e-mail est autorisé, Appwrite envoie le code à votre adresse vérifiée.');
  }



  const MAX_CLOUD_FILE = 40 * 1024 * 1024;
  const PDF_PART_TARGET = 38 * 1024 * 1024;

  function ownerPermissions() {
    const owner = 'user:' + currentUser.$id;
    return ['read("' + owner + '")', 'update("' + owner + '")', 'delete("' + owner + '")'];
  }

  function newCloudId() {
    return (window.crypto && window.crypto.randomUUID)
      ? window.crypto.randomUUID()
      : ('mta' + Date.now() + Math.random().toString(36).slice(2, 12));
  }

  async function uploadCloudFile(file) {
    return storage.createFile({
      bucketId: BUCKET_ID,
      fileId: newCloudId(),
      file,
      permissions: ownerPermissions()
    });
  }

  async function splitAndUploadPdf(item) {
    uploadStatus.textContent = 'Téléchargement de l’outil de traitement PDF…';
    let PDFDocument;
    try {
      ({ PDFDocument } = await import('https://esm.sh/pdf-lib@1.17.1'));
    } catch (error) {
      throw new Error('Impossible de télécharger l’outil PDF depuis esm.sh. Vérifiez votre connexion ou réessayez plus tard. Détail : ' + (error && error.message ? error.message : 'chargement bloqué'));
    }
    uploadStatus.textContent = 'Lecture du PDF sur cet appareil…';
    let sourceBytes;
    let sourcePdf;
    try {
      sourceBytes = await item.file.arrayBuffer();
      sourcePdf = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
    } catch (error) {
      throw new Error('Le navigateur n’a pas réussi à lire ou ouvrir le PDF. Détail : ' + (error && error.message ? error.message : 'lecture impossible'));
    }
    const totalPages = sourcePdf.getPageCount();
    if (!totalPages) throw new Error('Ce PDF ne contient aucune page lisible.');

    const safeBase = item.file.name.replace(/\.pdf$/i, '').replace(/[^a-z0-9_-]+/gi, '_').slice(0, 70) || 'manga';
    const parts = [];

    async function createRange(start, end) {
      const partPdf = await PDFDocument.create();
      const indexes = Array.from({ length: end - start }, (_, i) => start + i);
      const copied = await partPdf.copyPages(sourcePdf, indexes);
      copied.forEach(page => partPdf.addPage(page));
      const bytes = await partPdf.save();
      if (bytes.byteLength > PDF_PART_TARGET) {
        if (end - start <= 1) {
          throw new Error('Une page dépasse à elle seule la taille autorisée. Ce PDF nécessite une méthode de traitement différente.');
        }
        const middle = start + Math.floor((end - start) / 2);
        await createRange(start, middle);
        await createRange(middle, end);
        return;
      }
      const number = String(parts.length + 1).padStart(3, '0');
      const partName = safeBase + '.part-' + number + '.pdf';
      const partFile = new File([bytes], partName, { type: 'application/pdf' });
      uploadStatus.textContent = 'Envoi de la partie ' + (parts.length + 1) + ' : pages ' + (start + 1) + ' à ' + end + '…';
      let uploaded;
      try {
        uploaded = await uploadCloudFile(partFile);
      } catch (error) {
        throw new Error('Échec de l’envoi de la partie ' + number + ' (pages ' + (start + 1) + ' à ' + end + ') vers Appwrite. ' + friendlyError(error));
      }
      parts.push({
        fileId: uploaded.$id,
        name: partName,
        part: Number(number),
        firstPage: start + 1,
        lastPage: end,
        size: bytes.byteLength
      });
    }

    await createRange(0, totalPages);
    const manifest = {
      format: 'mangatoanime-pdf-parts-v1',
      originalName: item.file.name,
      originalSize: item.file.size,
      pageCount: totalPages,
      partCount: parts.length,
      parts
    };
    // Keep the index as a valid PDF because the private Appwrite bucket
    // only accepts PDF and image MIME types.
    const indexPdf = await PDFDocument.create();
    indexPdf.setTitle(item.file.name);
    indexPdf.setSubject(JSON.stringify(manifest));
    indexPdf.addPage([300, 120]);
    const indexBytes = await indexPdf.save();
    const manifestFile = new File(
      [indexBytes],
      safeBase + '.mta-index.pdf',
      { type: 'application/pdf' }
    );
    uploadStatus.textContent = 'Enregistrement de l’index du manga…';
    const savedManifest = await uploadCloudFile(manifestFile);
    return savedManifest.$id;
  }

  async function uploadWorkspaceItem(item) {
    if (item.file.size <= MAX_CLOUD_FILE) {
      try {
        const uploaded = await uploadCloudFile(item.file);
        return uploaded.$id;
      } catch (error) {
        throw new Error('Échec de l’envoi direct vers Appwrite. ' + friendlyError(error));
      }
    }
    const pdf = item.isPdf || item.file.type === 'application/pdf' || /\.pdf$/i.test(item.file.name);
    if (!pdf) throw new Error('Les fichiers image de plus de 40 Mo ne sont pas encore pris en charge.');
    return splitAndUploadPdf(item);
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes)) return 'Taille inconnue';
    if (bytes < 1024) return bytes + ' octets';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' Ko';
    return (bytes / (1024 * 1024)).toFixed(2) + ' Mo';
  }

  function fileDownloadUrl(fileId) {
    return storage.getFileDownload({ bucketId: BUCKET_ID, fileId }).toString();
  }

  async function downloadCloudBytes(fileId) {
    const response = await fetch(fileDownloadUrl(fileId), { credentials: 'include' });
    if (!response.ok) throw new Error('Téléchargement Appwrite impossible (HTTP ' + response.status + ').');
    return new Uint8Array(await response.arrayBuffer());
  }

  async function readMangaManifest(indexFile) {
    const { PDFDocument } = await import('https://esm.sh/pdf-lib@1.17.1');
    const bytes = await downloadCloudBytes(indexFile.$id);
    const indexPdf = await PDFDocument.load(bytes);
    const raw = indexPdf.getSubject();
    if (!raw) throw new Error('Index du manga vide ou illisible.');
    const manifest = JSON.parse(raw);
    if (manifest.format !== 'mangatoanime-pdf-parts-v1' || !Array.isArray(manifest.parts) || !manifest.parts.length) {
      throw new Error('Format d’index non reconnu.');
    }
    return manifest;
  }

  async function verifyMangaPages(manifest, button, statusLine) {
    const originalLabel = button.textContent;
    button.disabled = true;
    let verifiedPages = 0;
    try {
      const { PDFDocument } = await import('https://esm.sh/pdf-lib@1.17.1');
      const orderedParts = manifest.parts.slice().sort((a, b) => a.part - b.part);
      for (let i = 0; i < orderedParts.length; i++) {
        const part = orderedParts[i];
        const expectedFirst = verifiedPages + 1;
        if (part.firstPage !== expectedFirst || part.lastPage < part.firstPage) {
          throw new Error('Ordre des pages incohérent dans le segment ' + (i + 1) + '.');
        }
        statusLine.textContent = 'Vérification des pages : segment ' + (i + 1) + '/' + orderedParts.length + '…';
        const bytes = await downloadCloudBytes(part.fileId);
        const pdf = await PDFDocument.load(bytes);
        const actualCount = pdf.getPageCount();
        const expectedCount = part.lastPage - part.firstPage + 1;
        if (actualCount !== expectedCount) {
          throw new Error('Le segment ' + (i + 1) + ' contient ' + actualCount + ' page(s), au lieu de ' + expectedCount + '.');
        }
        verifiedPages += actualCount;
      }
      if (verifiedPages !== manifest.pageCount) {
        throw new Error('Nombre total de pages incorrect : ' + verifiedPages + ' sur ' + manifest.pageCount + '.');
      }
      statusLine.textContent = 'Vérification terminée : ' + verifiedPages + ' pages réparties sur ' + orderedParts.length + ' segments. Le manga est prêt pour l’analyse.';
      message('Vérification réussie : les ' + verifiedPages + ' pages sont présentes et dans le bon ordre.');
    } catch (error) {
      console.error('MangaToAnime AI page verification:', error);
      statusLine.textContent = 'Vérification impossible : ' + friendlyError(error);
      message('Vérification des pages : ' + friendlyError(error));
    } finally {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  }

  async function analyzeMangaStructure(manifest, button, statusLine) {
    const originalLabel = button.textContent;
    button.disabled = true;
    const report = {
      format: 'mangatoanime-page-analysis-v1',
      manga: manifest.originalName || 'Manga',
      analyzedAt: new Date().toISOString(),
      totalPages: manifest.pageCount,
      segments: manifest.partCount,
      pages: []
    };
    try {
      const { PDFDocument } = await import('https://esm.sh/pdf-lib@1.17.1');
      const orderedParts = manifest.parts.slice().sort((a, b) => a.part - b.part);
      let pageNumber = 0;
      for (let i = 0; i < orderedParts.length; i++) {
        const part = orderedParts[i];
        statusLine.textContent = 'Analyse technique : segment ' + (i + 1) + '/' + orderedParts.length + '…';
        const bytes = await downloadCloudBytes(part.fileId);
        const pdf = await PDFDocument.load(bytes);
        for (const page of pdf.getPages()) {
          pageNumber += 1;
          const size = page.getSize();
          const width = Math.round(size.width * 100) / 100;
          const height = Math.round(size.height * 100) / 100;
          report.pages.push({
            page: pageNumber,
            widthPt: width,
            heightPt: height,
            orientation: Math.abs(width - height) < 2 ? 'square' : (width > height ? 'landscape' : 'portrait'),
            aspectRatio: Math.round((width / height) * 1000) / 1000
          });
        }
      }
      if (pageNumber !== manifest.pageCount) {
        throw new Error('Le rapport a trouvé ' + pageNumber + ' pages au lieu de ' + manifest.pageCount + '.');
      }
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const base = (manifest.originalName || 'manga').replace(/\.pdf$/i, '').replace(/[^a-z0-9_-]+/gi, '_');
      link.href = url;
      link.download = base + '-analyse-pages.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      const landscape = report.pages.filter(page => page.orientation === 'landscape').length;
      const portrait = report.pages.filter(page => page.orientation === 'portrait').length;
      statusLine.textContent = 'Analyse terminée : ' + pageNumber + ' pages inventoriées (' + portrait + ' portrait, ' + landscape + ' paysage). Rapport téléchargé.';
      message('Analyse technique terminée : rapport de ' + pageNumber + ' pages téléchargé.');
    } catch (error) {
      console.error('MangaToAnime AI structure analysis:', error);
      statusLine.textContent = 'Analyse impossible : ' + friendlyError(error);
      message('Analyse impossible : ' + friendlyError(error));
    } finally {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  }

  async function analyzeMangaPage(manifest, button, statusLine) {
    const pageText = window.prompt('Quel numéro de page voulez-vous analyser ?', '1');
    if (pageText === null) return;
    const pageNumber = Number(pageText);
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > manifest.pageCount) {
      message('Numéro de page invalide. Choisissez une page entre 1 et ' + manifest.pageCount + '.');
      return;
    }
    if (!functions) {
      message('Le service d’analyse Appwrite n’est pas encore prêt.');
      return;
    }
    const originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = 'Analyse…';
    try {
      const part = manifest.parts.find(item => pageNumber >= item.firstPage && pageNumber <= item.lastPage);
      if (!part) throw new Error('Segment introuvable pour la page ' + pageNumber + '.');
      statusLine.textContent = 'Préparation de la page ' + pageNumber + '…';
      const pdfjs = await import('https://esm.sh/pdfjs-dist@4.10.38/build/pdf.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = 'https://esm.sh/pdfjs-dist@4.10.38/build/pdf.worker.mjs';
      const pdfBytes = await downloadCloudBytes(part.fileId);
      const pdf = await pdfjs.getDocument({ data: pdfBytes }).promise;
      const localPage = pageNumber - part.firstPage + 1;
      if (localPage > pdf.numPages) throw new Error('La page demandée est absente du segment.');
      const page = await pdf.getPage(localPage);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(1.6, 1600 / Math.max(baseViewport.width, baseViewport.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Impossible de préparer l’image de la page sur cet appareil.');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport }).promise;
      const imageBase64 = canvas.toDataURL('image/jpeg', 0.82).split(',')[1];
      if (!imageBase64 || imageBase64.length > 12 * 1024 * 1024) {
        throw new Error('L’image préparée est trop volumineuse. Réessayez avec une page moins détaillée.');
      }
      statusLine.textContent = 'Envoi de la page ' + pageNumber + ' au moteur d’analyse…';
      const execution = await functions.createExecution({
        functionId: 'mta-page-analyzer',
        body: JSON.stringify({ image_base64: imageBase64 }),
        async: false
      });
      if (execution.responseStatusCode < 200 || execution.responseStatusCode >= 300) {
        let detail = execution.responseBody || 'Erreur du service d’analyse.';
        try { detail = JSON.parse(detail).error || detail; } catch (_) {}
        throw new Error(detail);
      }
      const result = typeof execution.responseBody === 'string'
        ? JSON.parse(execution.responseBody)
        : execution.responseBody;
      if (!result || !result.success) throw new Error((result && result.error) || 'Résultat d’analyse invalide.');
      const panels = Array.isArray(result.panels) ? result.panels : [];
      statusLine.textContent = 'Page ' + pageNumber + ' analysée : ' + panels.length + ' cadre(s) candidat(s) détecté(s). Vérification humaine nécessaire.';
      message('Analyse terminée : ' + panels.length + ' cadre(s) candidat(s) sur la page ' + pageNumber + '.');
      console.info('MangaToAnime AI page analysis:', result);
      pdf.destroy();
      canvas.width = 1;
      canvas.height = 1;
    } catch (error) {
      console.error('MangaToAnime AI page analysis:', error);
      statusLine.textContent = 'Analyse de la page impossible : ' + friendlyError(error);
      message('Analyse de la page impossible : ' + friendlyError(error));
    } finally {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  }

  async function rebuildManga(manifest, button, statusLine) {
    button.disabled = true;
    const originalLabel = button.textContent;
    try {
      const { PDFDocument } = await import('https://esm.sh/pdf-lib@1.17.1');
      const merged = await PDFDocument.create();
      const orderedParts = manifest.parts.slice().sort((a, b) => a.part - b.part);
      for (let i = 0; i < orderedParts.length; i++) {
        const part = orderedParts[i];
        statusLine.textContent = 'Reconstitution : partie ' + (i + 1) + '/' + orderedParts.length + ' (pages ' + part.firstPage + ' à ' + part.lastPage + ')…';
        const bytes = await downloadCloudBytes(part.fileId);
        const source = await PDFDocument.load(bytes);
        const pageIndexes = Array.from({ length: source.getPageCount() }, (_, page) => page);
        const copied = await merged.copyPages(source, pageIndexes);
        copied.forEach(page => merged.addPage(page));
      }
      statusLine.textContent = 'Création du PDF complet…';
      const finalBytes = await merged.save();
      const blob = new Blob([finalBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeName = (manifest.originalName || 'manga-reconstitue').replace(/[^a-z0-9._-]+/gi, '_');
      link.href = url;
      link.download = safeName.toLowerCase().endsWith('.pdf') ? safeName : safeName + '.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      statusLine.textContent = 'Manga reconstitué : ' + manifest.pageCount + ' pages. Le téléchargement a été lancé.';
      message('Le manga complet a été reconstitué et son téléchargement a commencé.');
    } catch (error) {
      console.error('MangaToAnime AI manga reconstruction:', error);
      statusLine.textContent = 'Reconstitution impossible : ' + friendlyError(error);
      message('Erreur pendant la reconstitution : ' + friendlyError(error));
    } finally {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  }

  function renderCloudFiles(files) {
    if (!cloudFileList || !cloudLibraryStatus) return;
    cloudFileList.replaceChildren();
    if (!files.length) {
      cloudLibraryStatus.textContent = 'Votre bibliothèque cloud est vide. Envoyez un premier manga pour le retrouver ici.';
      return;
    }
    cloudLibraryStatus.textContent = files.length + ' fichier(s) dans votre espace cloud privé.';
    const indexes = files.filter(file => /\.mta-index\.pdf$/i.test(file.name || ''));
    for (const indexFile of indexes) {
      const card = document.createElement('article');
      card.className = 'cloud-file-row cloud-manga-card';
      const info = document.createElement('div');
      info.className = 'cloud-file-info';
      const title = document.createElement('strong');
      title.textContent = (indexFile.name || 'Manga').replace(/\.mta-index\.pdf$/i, '').replace(/_/g, ' ');
      const meta = document.createElement('small');
      meta.textContent = 'Index du manga · ' + formatBytes(indexFile.sizeOriginal);
      const state = document.createElement('small');
      state.textContent = 'Lecture de l’index…';
      info.append(title, meta, state);
      const actions = document.createElement('div');
      actions.className = 'cloud-manga-actions';
      const verify = document.createElement('button');
      verify.type = 'button';
      verify.className = 'outline-btn cloud-download';
      verify.textContent = 'Vérifier les pages';
      verify.disabled = true;
      const analyze = document.createElement('button');
      analyze.type = 'button';
      analyze.className = 'outline-btn cloud-download';
      analyze.textContent = 'Analyser les pages';
      analyze.disabled = true;
      const analyzeOne = document.createElement('button');
      analyzeOne.type = 'button';
      analyzeOne.className = 'outline-btn cloud-download';
      analyzeOne.textContent = 'Détecter les cases d’une page';
      analyzeOne.disabled = true;
      const rebuild = document.createElement('button');
      rebuild.type = 'button';
      rebuild.className = 'outline-btn cloud-download';
      rebuild.textContent = 'Reconstituer le manga';
      rebuild.disabled = true;
      actions.append(verify, analyze, analyzeOne, rebuild);
      card.append(info, actions);
      cloudFileList.append(card);
      readMangaManifest(indexFile).then(manifest => {
        meta.textContent = manifest.pageCount + ' pages · ' + manifest.partCount + ' segments · ' + formatBytes(manifest.originalSize);
        state.textContent = 'Index vérifié. Les segments sont présents dans le cloud.';
        verify.disabled = false;
        analyze.disabled = false;
        analyzeOne.disabled = false;
        rebuild.disabled = false;
        verify.addEventListener('click', () => verifyMangaPages(manifest, verify, state));
        analyze.addEventListener('click', () => analyzeMangaStructure(manifest, analyze, state));
        analyzeOne.addEventListener('click', () => analyzeMangaPage(manifest, analyzeOne, state));
        rebuild.addEventListener('click', () => rebuildManga(manifest, rebuild, state));
      }).catch(error => {
        console.error('MangaToAnime AI index:', error);
        state.textContent = 'Index illisible : ' + friendlyError(error);
      });
    }
    const indexedIds = new Set(indexes.map(file => file.$id));
    for (const file of files) {
      if (indexedIds.has(file.$id) || /\.part-\\d+\.pdf$/i.test(file.name || '')) continue;
      const row = document.createElement('article');
      row.className = 'cloud-file-row';
      const info = document.createElement('div');
      info.className = 'cloud-file-info';
      const name = document.createElement('strong');
      name.textContent = file.name || 'Fichier sans nom';
      const meta = document.createElement('small');
      const date = file.$createdAt ? new Date(file.$createdAt).toLocaleString('fr-FR') : 'Date inconnue';
      meta.textContent = formatBytes(file.sizeOriginal) + ' · ' + date;
      info.append(name, meta);
      const download = document.createElement('a');
      download.className = 'outline-btn cloud-download';
      download.textContent = 'Télécharger';
      download.href = fileDownloadUrl(file.$id);
      download.setAttribute('download', file.name || 'manga');
      download.rel = 'noopener';
      row.append(info, download);
      cloudFileList.append(row);
    }
  }

  async function refreshCloudLibrary() {
    if (!storage || !currentUser) return;
    cloudLibraryStatus.textContent = 'Chargement de votre bibliothèque cloud…';
    if (cloudRefreshButton) cloudRefreshButton.disabled = true;
    try {
      const result = await storage.listFiles({ bucketId: BUCKET_ID, total: true });
      renderCloudFiles(result.files || []);
    } catch (error) {
      console.error('MangaToAnime AI cloud library:', error);
      cloudLibraryStatus.textContent = 'Impossible de charger les fichiers : ' + friendlyError(error);
    } finally {
      if (cloudRefreshButton) cloudRefreshButton.disabled = false;
    }
  }

  async function initialize() {
    try {
      const client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT_ID);
      account = new Account(client);
      storage = new Storage(client);
      functions = new Functions(client);
      try {
        currentUser = await account.get();
        uploadStatus.textContent = 'Connecté : les fichiers peuvent être envoyés dans votre espace privé.';
      } catch (_) {
        currentUser = null;
        uploadStatus.textContent = 'Connectez-vous pour activer le stockage cloud privé.';
      }
      ready = true;
      updateUI();
      if (currentUser) await refreshCloudLibrary();
    } catch (error) {
      console.error('MangaToAnime AI Appwrite initialization:', error);
      status.textContent = 'Erreur de chargement';
      uploadStatus.textContent = 'Impossible d’initialiser Appwrite : ' + friendlyError(error);
      message('Initialisation Appwrite impossible : ' + friendlyError(error));
    }
  }

  if (cloudRefreshButton) cloudRefreshButton.addEventListener('click', refreshCloudLibrary);
  loginButton.addEventListener('click', showModal);
  closeButton.addEventListener('click', hideModal);
  modal.addEventListener('click', event => { if (event.target === modal) hideModal(); });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    if (!ready || !account) {
      message('Appwrite est encore en cours de chargement. Attendez quelques secondes et réessayez.');
      return;
    }
    busy = true;
    submitButton.disabled = true;
    submitButton.textContent = 'Connexion…';
    try {
      await account.createEmailPasswordSession({
        email: emailInput.value.trim(),
        password: passwordInput.value
      });
      currentUser = await account.get();
      passwordInput.value = '';
      form.hidden = true;
      logoutButton.hidden = false;
      uploadStatus.textContent = 'Connecté : votre espace cloud privé est prêt.';
      updateUI();
      message('Connexion réussie. Votre studio est relié à Appwrite.');
      await refreshCloudLibrary();
    } catch (error) {
      console.error('MangaToAnime AI login:', error);
      if (error && (error.type === 'user_more_factors_required' || error.code === 401 && /more factors/i.test(error.message || ''))) {
        try {
          await beginEmailMfa();
        } catch (mfaError) {
          console.error('MangaToAnime AI MFA setup:', mfaError);
          message('La vérification par e-mail est indisponible : ' + friendlyError(mfaError));
        }
      } else {
        message('Connexion impossible : ' + friendlyError(error));
      }
    } finally {
      busy = false;
      submitButton.disabled = false;
      submitButton.textContent = 'Se connecter';
      updateUI();
    }
  });

  logoutButton.addEventListener('click', async () => {
    if (busy || !currentUser || !account) return;
    busy = true;
    try {
      await account.deleteSession({ sessionId: 'current' });
      currentUser = null;
      hideModal();
      uploadStatus.textContent = 'Vous êtes déconnecté. Les fichiers locaux restent sur cet appareil.';
      if (cloudFileList) cloudFileList.replaceChildren();
      if (cloudLibraryStatus) cloudLibraryStatus.textContent = 'Connectez-vous pour afficher vos fichiers cloud.';
      updateUI();
      message('Déconnexion effectuée.');
    } catch (error) {
      message('Déconnexion impossible : ' + friendlyError(error));
    } finally {
      busy = false;
      updateUI();
    }
  });

  uploadButton.addEventListener('click', async () => {
    if (!ready || !currentUser || busy || !storage || !window.MangaWorkspace) return;
    const files = window.MangaWorkspace.getFiles();
    const pending = files.filter(item => !item.cloudFileId);
    if (!pending.length) {
      uploadStatus.textContent = 'Tous les fichiers de cette bibliothèque sont déjà envoyés.';
      return;
    }
    busy = true;
    updateUI();
    let sent = 0;
    let failed = 0;
    let firstFailure = '';
    for (const item of pending) {
      uploadStatus.textContent = 'Envoi de ' + (sent + failed + 1) + '/' + pending.length + ' : ' + item.file.name;
      try {
        const cloudFileId = await uploadWorkspaceItem(item);
        window.MangaWorkspace.markUploaded(item.id, cloudFileId);
        sent += 1;
      } catch (error) {
        failed += 1;
        console.error('MangaToAnime AI cloud upload:', error);
        const detail = friendlyError(error);
        if (!firstFailure) firstFailure = item.file.name + ' : ' + detail;
        uploadStatus.textContent = 'Échec pour ' + item.file.name + ' : ' + detail;
        if (error && (error.code === 401 || error.code === 403)) break;
      }
    }
    busy = false;
    updateUI();
    uploadStatus.textContent = sent + ' fichier(s) envoyé(s)' + (failed ? ' · ' + failed + ' échec(s). Détail : ' + firstFailure : '') + '.';
    await refreshCloudLibrary();
    message(failed ? 'Échec du transfert : ' + firstFailure : 'Envoi terminé : ' + sent + ' fichier(s) dans votre cloud privé.');
  });

  window.addEventListener('mta-library-updated', updateUI);
  const fileList = el('fileList');
  if (fileList) new MutationObserver(updateUI).observe(fileList, { childList: true, subtree: true });
  updateUI();
  initialize();
})();