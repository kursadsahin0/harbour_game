import { t } from '../i18n';
/**
 * Error handling for the whole app. Pure helpers are tested in errors.test.ts;
 * the DOM helpers run only in the browser.
 */

/** Turns any thrown value into a short, log-friendly string. */
export function describeError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  if (typeof error === 'string') {
    return error;
  }
  try {
    const json = JSON.stringify(error);
    return json ?? 'Unknown error';
  } catch {
    return 'Unknown error';
  }
}

/**
 * Logs a non-fatal error with the place it came from. Gameplay code calls this
 * instead of swallowing errors, so problems stay visible in the console.
 */
export function reportError(error: unknown, context: string): string {
  const message = describeError(error);
  console.error(`[LAST HARBOR] ${context}: ${message}`, error);
  return message;
}

/** Routes uncaught errors and rejected promises through `reportError`. */
export function installGlobalErrorHandlers(target: Window): void {
  target.addEventListener('error', (event: ErrorEvent) => {
    reportError(event.error ?? event.message, 'uncaught error');
  });
  target.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    reportError(event.reason, 'unhandled promise rejection');
  });
}

/**
 * Shows a blocking message when the game cannot start at all. Uses the static
 * overlay in index.html so it works even when Phaser failed to initialise.
 */
export function showFatalError(error: unknown, doc: Document = document): void {
  const overlay = doc.getElementById('fatal-error');
  const message = doc.getElementById('fatal-error-message');
  const reload = doc.getElementById('fatal-error-reload');
  if (!overlay || !message || !reload) {
    // The overlay markup is missing; at least leave a trace in the console.
    console.error('[LAST HARBOR] fatal error overlay missing', error);
    return;
  }
  message.textContent = describeError(error);
  // The markup is Turkish (the default language); an English player gets English (D-P15-17).
  const title = doc.getElementById('fatal-error-title');
  if (title) title.textContent = t('LAST HARBOR başlatılamadı.');
  reload.textContent = t('Yeniden yükle');
  overlay.style.display = 'flex';
  reload.addEventListener('click', () => window.location.reload());
}
