const TOUR_DISMISSED_KEY = 'propily_tour_dismissed_v1';
const TOUR_CONTINUE_KEY = 'propily_tour_continue_v1';

export function isTourDismissed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(TOUR_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markTourDismissed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOUR_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

export function scheduleWorkspaceTourContinuation(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(TOUR_CONTINUE_KEY, 'auto');
  } catch {
    // Ignore storage failures
  }
}

export function consumeWorkspaceTourContinuation(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const val = window.sessionStorage.getItem(TOUR_CONTINUE_KEY);
    if (val === 'auto') {
      window.sessionStorage.removeItem(TOUR_CONTINUE_KEY);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
