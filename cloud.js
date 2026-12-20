import { Client } from 'https://sdk.appwrite.io/web/30.1.0/client.js';
import { Account } from 'https://sdk.appwrite.io/web/30.1.0/account.js';
import { Storage } from 'https://sdk.appwrite.io/web/30.1.0/storage.js';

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
  }
  function friendlyError(error) {
    const raw = error && error.message ? error.message : 'Une erreur inconnue est survenue.';
    if (/Invalid credentials|user_invalid_credentials/i.test(raw)) return 'Adresse e-mail ou mot de passe incorrect.';
    if (/origin|platform|CORS/i.test(raw)) return 'Appwrite refuse le domaine du site. Vérifiez la plateforme Web dans Appwrite.';
    if (/network|fetch/i.test(raw)) return 'Connexion impossible. Vérifiez votre accès Internet.';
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
    const factors = await account.listMfaFactors();
    if (!factors || !factors.email) {
      throw new Error('Le facteur e-mail n’est pas activé pour ce compte. Il faudra réinitialiser le MFA depuis les paramètres du compte Appwrite ou utiliser un compte propriétaire sans MFA.');
    }
    const challenge = await account.createMfaChallenge({ factor: 'email' });
    mfaChallengeId = challenge.$id;
    showMfaPanel();
    message('Un code de vérification a été envoyé à votre adresse e-mail.');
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
        const owner = 'user:' + currentUser.$id;
        const permissions = [
          'read("' + owner + '")',
          'update("' + owner + '")',
          'delete("' + owner + '")'
        ];
        const uploaded = await storage.createFile({
          bucketId: BUCKET_ID,
          fileId: (window.crypto && window.crypto.randomUUID) ? window.crypto.randomUUID() : ('mta' + Date.now() + Math.random().toString(36).slice(2, 12)),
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