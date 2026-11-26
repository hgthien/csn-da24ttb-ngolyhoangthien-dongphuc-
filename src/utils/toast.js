/**
 * Trigger a lightweight, non-blocking application toast notification.
 * @param {string} message - Message to display
 * @param {'success' | 'warning' | 'error'} [type='success'] - Visual status variant
 * @param {number} [duration=3800] - Auto-dismiss duration in ms
 */
export function showToast(message, type = 'success', duration = 3800) {
  if (typeof window === 'undefined' || !message) return;
  window.dispatchEvent(
    new CustomEvent('appToast', {
      detail: { message, type, duration }
    })
  );
}
