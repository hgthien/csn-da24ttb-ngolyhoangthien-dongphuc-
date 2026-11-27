export function showToast(message, type = 'success', duration = 3800) {
  if (typeof window === 'undefined' || !message) return;
  window.dispatchEvent(
    new CustomEvent('appToast', {
      detail: { message, type, duration }
    })
  );
}
