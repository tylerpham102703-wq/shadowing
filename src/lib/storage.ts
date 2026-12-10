import { createSampleProject } from './sampleProject';
import type { ShadowingProject } from '../types/transcript';

const PROJECTS_STORAGE_KEY = 'shadowing.projects.v1';
const ACTIVE_PROJECT_ID_KEY = 'shadowing.activeProjectId.v1';

export function loadSavedProjects(): ShadowingProject[] {
  try {
    const raw = window.localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) {
      return [createSampleProject()];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createSampleProject()];
    }
    return parsed as ShadowingProject[];
  } catch {
    return [createSampleProject()];
  }
}

export function saveProjects(projects: ShadowingProject[]): void {
  try {
    window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function loadActiveProjectId(projects: ShadowingProject[]): string {
  try {
    const stored = window.localStorage.getItem(ACTIVE_PROJECT_ID_KEY);
    if (stored && projects.some((p) => p.id === stored)) {
      return stored;
    }
  } catch {
    // Ignore storage access errors.
  }
  return projects[0]?.id ?? createSampleProject().id;
}

export function saveActiveProjectId(id: string): void {
  try {
    window.localStorage.setItem(ACTIVE_PROJECT_ID_KEY, id);
  } catch {
    // Ignore storage access errors.
  }
}
