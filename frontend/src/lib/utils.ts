import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function formatDateTime(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDate(dateString);
}

export function calculateMasteryColor(mastery: number): string {
  if (mastery >= 0.8) return 'text-green-600 dark:text-green-400';
  if (mastery >= 0.6) return 'text-blue-600 dark:text-blue-400';
  if (mastery >= 0.4) return 'text-yellow-600 dark:text-yellow-400';
  if (mastery >= 0.2) return 'text-orange-600 dark:text-orange-400';
  return 'text-red-600 dark:text-red-400';
}

export function getMasteryLabel(mastery: number): string {
  if (mastery >= 0.9) return 'Mastered';
  if (mastery >= 0.7) return 'Proficient';
  if (mastery >= 0.5) return 'Developing';
  if (mastery >= 0.3) return 'Beginning';
  return 'New';
}

export function getModalityIcon(modality: string): string {
  switch (modality) {
    case 'visual': return '👁️';
    case 'auditory': return '👂';
    case 'reading': return '📖';
    case 'kinesthetic': return '🤲';
    default: return '🧠';
  }
}

export function getModalityColor(modality: string): string {
  switch (modality) {
    case 'visual': return 'text-purple-600 bg-purple-100 dark:bg-purple-900/30 dark:text-purple-400';
    case 'auditory': return 'text-green-600 bg-green-100 dark:bg-green-900/30 dark:text-green-400';
    case 'reading': return 'text-blue-600 bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400';
    case 'kinesthetic': return 'text-orange-600 bg-orange-100 dark:bg-orange-900/30 dark:text-orange-400';
    default: return 'text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-400';
  }
}

export function getDifficultyColor(difficulty: number): string {
  switch (difficulty) {
    case 1: return 'text-green-600 bg-green-100 dark:bg-green-900/30 dark:text-green-400';
    case 2: return 'text-blue-600 bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400';
    case 3: return 'text-yellow-600 bg-yellow-100 dark:bg-yellow-900/30 dark:text-yellow-400';
    case 4: return 'text-orange-600 bg-orange-100 dark:bg-orange-900/30 dark:text-orange-400';
    case 5: return 'text-red-600 bg-red-100 dark:bg-red-900/30 dark:text-red-400';
    default: return 'text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-400';
  }
}

export function getBloomIcon(level: string): string {
  switch (level) {
    case 'remember': return '🧠';
    case 'understand': return '💡';
    case 'apply': return '🛠️';
    case 'analyze': return '🔍';
    case 'evaluate': return '⚖️';
    case 'create': return '✨';
    default: return '📝';
  }
}

export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + 
         Math.random().toString(36).substring(2, 15);
}