import { Client } from 'https://sdk.appwrite.io/web/30.1.0/client.js';
import { Account } from 'https://sdk.appwrite.io/web/30.1.0/account.js';
import { Storage } from 'https://sdk.appwrite.io/web/30.1.0/storage.js';
import { ID } from 'https://sdk.appwrite.io/web/30.1.0/id.js';
import { Permission, Role } from 'https://sdk.appwrite.io/web/30.1.0/permission.js';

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

  let account = null;
  let storage = null;
  let currentUser = null;
  let busy = false;
  let ready = false;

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
  }
  function friendlyError(error) {
    const raw = error && error.message ? error.message : 'Une erreur inconnue est survenue.';
    if (/Invalid credentials|user_invalid_credentials/i.test(raw)) return 'Adresse e-mail ou mot de passe incorrect.';
    if (/origin|platform|CORS/i.test(raw)) return 'Appwrite refuse le domaine du site. Vérifiez la plateforme Web dans Appwrite.';
    if (/network|fetch/i.test(raw)) return 'Connexion impossible. Vérifiez votre accès Internet.';
    return raw + (error && error.code ? ' (' + error.code + ')' : '');
  }

  async function initialize() {
    try {
      const client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT_ID);
      account = new Account(client);
      storage = new Storage(client);
      try {
        currentUser = await account.get();
        uploadStatus.textContent = 'Connecté : les fichiers peuvent être envoyés dans votre espace privé.';
      } catch (_) {
        currentUser = null;
        uploadStatus.textContent = 'Connectez-vous pour activer le stockage cloud privé.';
      }
      ready = true;
      updateUI();
    } catch (error) {
      console.error('MangaToAnime AI Appwrite initialization:', error);
      status.textContent = 'Erreur de chargement';
      uploadStatus.textContent = 'Impossible d’initialiser Appwrite : ' + friendlyError(error);
      message('Initialisation Appwrite impossible : ' + friendlyError(error));
    }
  }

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
    } catch (error) {
      console.error('MangaToAnime AI login:', error);
      message('Connexion impossible : ' + friendlyError(error));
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
    for (const item of pending) {
      uploadStatus.textContent = 'Envoi de ' + (sent + failed + 1) + '/' + pending.length + ' : ' + item.file.name;
      try {
        const permissions = [
          Permission.read(Role.user(currentUser.$id)),
          Permission.update(Role.user(currentUser.$id)),
          Permission.delete(Role.user(currentUser.$id))
        ];
        const uploaded = await storage.createFile({
          bucketId: BUCKET_ID,
          fileId: ID.unique(),
          file: item.file,
          permissions
        });
        window.MangaWorkspace.markUploaded(item.id, uploaded.$id);
        sent += 1;
      } catch (error) {
        failed += 1;
        console.error('MangaToAnime AI cloud upload:', error);
        uploadStatus.textContent = 'Échec pour ' + item.file.name + ' : ' + friendlyError(error);
        if (error && (error.code === 401 || error.code === 403)) break;
      }
    }
    busy = false;
    updateUI();
    uploadStatus.textContent = sent + ' fichier(s) envoyé(s)' + (failed ? ' · ' + failed + ' échec(s)' : '') + '.';
    message(failed ? 'Certains fichiers n’ont pas pu être envoyés.' : 'Envoi terminé : ' + sent + ' fichier(s) dans votre cloud privé.');
  });

  window.addEventListener('mta-library-updated', updateUI);
  const fileList = el('fileList');
  if (fileList) new MutationObserver(updateUI).observe(fileList, { childList: true, subtree: true });
  updateUI();
  initialize();
})();