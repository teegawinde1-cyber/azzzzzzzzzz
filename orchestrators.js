/**
 * MangaToAnime AI — hierarchical orchestration core.
 * Providers are explicit and disabled until configured and tested.
 * No provider may incur a paid charge: the default policy is free-only.
 */
const DEPARTMENT_CATALOG = [
  { id: 'vision', name: 'Vision', purpose: 'Cases, personnages et scènes', state: 'active' },
  { id: 'image', name: 'Génération d’images', purpose: 'Illustrations et cohérence visuelle', state: 'planned' },
  { id: 'video', name: 'Animation vidéo', purpose: 'Mouvements et séquences animées', state: 'planned' },
  { id: 'audio', name: 'Audio', purpose: 'Voix, dialogues et bruitages', state: 'planned' },
  { id: 'editing', name: 'Montage', purpose: 'Synchronisation et export', state: 'planned' },
  { id: 'quality', name: 'Contrôle qualité', purpose: 'Vérification et demandes de correction', state: 'planned' }
];

export class DepartmentOrchestrator {
  constructor({ id, name, providers = [] }) {
    this.id = id;
    this.name = name;
    this.providers = providers.slice();
  }

  async run(task, payload, context = {}) {
    const attempts = [];
    for (const provider of this.providers) {
      if (!provider.enabled || typeof provider.run !== 'function') continue;
      if (typeof provider.supports === 'function' && !provider.supports(task, payload)) continue;
      if (context.freeOnly !== false && provider.cost !== 'free') {
        attempts.push({ provider: provider.id, skipped: 'paid-or-unknown-cost' });
        continue;
      }
      try {
        const result = await provider.run(task, payload, context);
        if (!result || result.success !== true) {
          throw new Error(result?.error || 'Le fournisseur n’a pas renvoyé de résultat valide.');
        }
        return {
          success: true,
          department: this.id,
          provider: provider.id,
          attempts,
          result
        };
      } catch (error) {
        attempts.push({ provider: provider.id, error: error?.message || String(error) });
      }
    }
    const detail = attempts.length
      ? attempts.map(item => item.provider + ': ' + (item.error || item.skipped)).join(' ; ')
      : 'Aucun moteur actif et autorisé pour cette tâche.';
    throw new Error(this.name + ' : aucun moteur disponible. ' + detail);
  }
}

export class MainOrchestrator {
  constructor({ freeOnly = true } = {}) {
    this.freeOnly = freeOnly;
    this.departments = new Map();
  }

  register(department) {
    if (!(department instanceof DepartmentOrchestrator)) {
      throw new TypeError('Un département doit être un DepartmentOrchestrator.');
    }
    this.departments.set(department.id, department);
    return this;
  }

  async dispatch(departmentId, task, payload, context = {}) {
    const department = this.departments.get(departmentId);
    if (!department) throw new Error('Département inconnu : ' + departmentId);
    return department.run(task, payload, { ...context, freeOnly: this.freeOnly });
  }

  getStatus() {
    return DEPARTMENT_CATALOG.map(item => ({
      ...item,
      configured: this.departments.has(item.id),
      providers: (this.departments.get(item.id)?.providers || []).map(provider => ({
        id: provider.id,
        enabled: Boolean(provider.enabled),
        cost: provider.cost
      }))
    }));
  }
}

export function createMangaOrchestrators({ functions, functionId = 'mta-page-analyzer' }) {
  const main = new MainOrchestrator({ freeOnly: true });
  const vision = new DepartmentOrchestrator({
    id: 'vision',
    name: 'Département Vision',
    providers: [{
      id: 'appwrite-opencv-experimental',
      label: 'OpenCV expérimental via Appwrite',
      enabled: true,
      cost: 'free',
      supports: task => task === 'analyze-page',
      async run(task, payload) {
        if (!functions) throw new Error('Le service Appwrite Functions n’est pas initialisé.');
        const execution = await functions.createExecution({
          functionId,
          body: JSON.stringify({ image_base64: payload.imageBase64 }),
          async: false
        });
        if (execution.responseStatusCode < 200 || execution.responseStatusCode >= 300) {
          let detail = execution.responseBody || 'Erreur du service Appwrite.';
          try { detail = JSON.parse(detail).error || detail; } catch (_) {}
          throw new Error(detail);
        }
        const result = typeof execution.responseBody === 'string'
          ? JSON.parse(execution.responseBody)
          : execution.responseBody;
        if (!result?.success) throw new Error(result?.error || 'Réponse d’analyse invalide.');
        return result;
      }
    }]
  });
  main.register(vision);
  return main;
}

export const MANGA_DEPARTMENTS = DEPARTMENT_CATALOG;
