export type ToastKind = 'success' | 'error' | 'info';

// 操作結果は必ずトーストで明示する（無音で失敗させない）。
export function showToast(message: string, kind: ToastKind = 'success'): void {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${kind}`;
  toast.setAttribute('role', 'status');
  toast.textContent = message;
  container.append(toast);
  requestAnimationFrame(() => toast.classList.add('toast-visible'));
  window.setTimeout(() => {
    toast.classList.remove('toast-visible');
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
    // transitionend が発火しない環境向けの保険。
    window.setTimeout(() => toast.remove(), 600);
  }, 2500);
}
