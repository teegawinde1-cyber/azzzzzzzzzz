(() => {
  'use strict';

  const ENDPOINT = 'https://fra.cloud.appwrite.io/v1';
  const PROJECT_ID = '6b27171c0016c109c8f0';
  const BUCKET_ID = 'manga-sources';
  const sdk = window.Appwrite || window.appwrite || null;

  const loginButton = document.getElementById('cloudLoginBtn');
  const modal = document.getElementById('cloudModal');
  const closeButton = document.getElementById('cloudModalClose');
  const form = document.getElementById('cloudLoginForm');
  const emailInput = document.getElementById('cloudEmail');
  const passwordInput = document.getElementById('cloudPassword');
  const submitButton = document.getElementById('cloudSubmitBtn');
  const logoutButton = document.getElementById('cloudLogoutBtn');
  const uploadButton = document.getElementById('cloudUploadBtn');
  const status = document.getElementById('cloudUserStatus');
  const dot = document.getElementById('cloudDot');
  const uploadStatus = document.getElementById('cloudUploadStatus');

  let account = null;
  let storage = null;
  let currentUser = null;
  let busy = false;

  function message(text) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('show');
    window.clearTimeout(window.__mtaToastTimer);
    window.__mtaToastTimer = window.setTimeout(() => toast.classList.remove('show'), 4200);
  }

  function showModal() {
    modal.hidden = false;
    if (currentUser) {
      form.hidden = true;
      logoutButton.hidden = false;
      document.getElementById('cloudModalTitle').textContent = 'Votre studio est connecté';
      modal.querySelector('.cloud-modal-card > p').textContent = 'Votre session Appwrite est active. Vous pouvez envoyer vos fichiers vers votre stockage privé.';
    } else {
      form.hidden = false;
      logoutButton.hidden = true;
      document.getElementById('cloudModalTitle').textContent = 'Connexion à votre studio';
      modal.querySelector('.cloud-modal-card > p').textContent = 'Connectez-vous avec le compte créé dans Appwrite. Il n’y a pas d’inscription publique sur ce site.';
    }
  }

  function hideModal() { modal.hidden = true; }

  function updateUI() {
    if (currentUser) {
      status.textContent = currentUser.name || currentUser.email || 'Connecté';
      dot.style.background = '#79d9ad';
      loginButton.textContent = 'Mon compte';
      logoutButton.hidden = false;
    } else {
      status.textContent = 'Cloud non connecté';
      dot.style.background = '#d5a64f';
      loginButton.textContent = 'Se connecter';
      logoutButton.hidden = true;
    }
    const hasFiles = Boolean(window.MangaWorkspace && window.MangaWorkspace.getFiles().length);
    uploadButton.disabled = !currentUser || !hasFiles || busy;
  }

  function friendlyError(error) {
    const code = error && error.code ? ' (' + error.code + ')' : '';
    const raw = error && error.message ? error.message : 'Une erreur inconnue est survenue.';
    if (/Invalid credentials|user_invalid_credentials/i.test(raw)) return 'Adresse e-mail ou mot de passe incorrect.';
    if (/origin|platform|CORS/i.test(raw)) return 'Appwrite refuse le domaine du site. Vérifiez la plateforme Web dans Appwrite.';
    if (/network|fetch/i.test(raw)) return 'Connexion impossible. Vérifiez votre accès Internet.';
    return raw + code;
  }

  async function initialize() {
    if (!sdk || !sdk.Client || !sdk.Account || !sdk.Storage) {
      status.textContent = 'SDK indisponible';
      uploadStatus.textContent = 'Le SDK Appwrite n’a pas été chargé. Actualisez la page ou vérifiez votre connexion Internet.';
      loginButton.disabled = true;
      submitButton.disabled = true;
      return;
    }
    try {
      const client = new sdk.Client().setEndpoint(ENDPOINT).setProject(PROJECT_ID);
      account = new sdk.Account(client);
      storage = new sdk.Storage(client);
    } catch (error) {
      console.error('Appwrite initialization failed:', error);
      status.textContent = 'Erreur Appwrite';
      uploadStatus.textContent = 'Initialisation Appwrite impossible : ' + (error.message || 'erreur inconnue');
      return;
    }
    try {
      currentUser = await account.get();
      uploadStatus.textContent = 'Connecté : les fichiers peuvent être envoyés dans votre espace privé.';
    } catch (_) {
      currentUser = null;
      uploadStatus.textContent = 'Connectez-vous pour activer le stockage cloud privé.';
    }
    updateUI();
  }

  loginButton.addEventListener('click', showModal);
  closeButton.addEventListener('click', hideModal);
  modal.addEventListener('click', event => { if (event.target === modal) hideModal(); });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    if (!account) {
      message('Le module Appwrite ne s’est pas initialisé. Actualisez la page et réessayez.');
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
      message('Connexion impossible : ' + friendlyError(error));
    } finally {
      busy = false;
      submitButton.disabled = false;
      submitButton.textContent = 'Se connecter';
      updateUI();
    }
  });

  logoutButton.addEventListener('click', async () => {
    if (busy || !currentUser) return;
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
    if (!currentUser || busy || !window.MangaWorkspace || !storage) return;
    const files = window.MangaWorkspace.getFiles();
    const pending = files.filter(item => !item.cloudFileId);
    if (!pending.length) {
      uploadStatus.textContent = 'Tous les fichiers de cette bibliothèque sont déjà envoyés.';
      return;
    }
    busy = true;
    uploadButton.disabled = true;
    let sent = 0;
    let failed = 0;
    for (const item of pending) {
      uploadStatus.textContent = 'Envoi de ' + (sent + failed + 1) + '/' + pending.length + ' : ' + item.file.name;
      try {
        const permissions = [
          sdk.Permission.read(sdk.Role.user(currentUser.$id)),
          sdk.Permission.update(sdk.Role.user(currentUser.$id)),
          sdk.Permission.delete(sdk.Role.user(currentUser.$id))
        ];
        const uploaded = await storage.createFile({
          bucketId: BUCKET_ID,
          fileId: sdk.ID.unique(),
          file: item.file,
          permissions
        });
        window.MangaWorkspace.markUploaded(item.id, uploaded.$id);
        sent += 1;
      } catch (error) {
        failed += 1;
        console.error('MangaToAnime AI cloud upload:', error);
        if (error && (error.code === 401 || error.code === 403)) {
          uploadStatus.textContent = 'Accès refusé par Appwrite. Vérifiez les permissions du stockage.';
          break;
        }
      }
    }
    busy = false;
    updateUI();
    uploadStatus.textContent = sent + ' fichier(s) envoyé(s)' + (failed ? ' · ' + failed + ' échec(s)' : '') + '.';
    if (failed) message('Certains fichiers n’ont pas pu être envoyés. Consultez le message de statut.');
    else message('Envoi terminé : ' + sent + ' fichier(s) sont dans votre cloud privé.');
  });

  window.addEventListener('mta-library-updated', updateUI);
  const observer = new MutationObserver(updateUI);
  observer.observe(document.getElementById('fileList'), { childList: true, subtree: true });
  initialize();
})();