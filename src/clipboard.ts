import { h } from './dom';
import { showToast } from './toast';

// クリップボードコピー。以下の順でフォールバックする。
// 1. navigator.clipboard.writeText（セキュアコンテキストのみ）
// 2. document.execCommand('copy')
// 3. テキストを選択状態にして手動コピーを促すダイアログ
// いずれの経路でも成功・失敗をトーストで明示する。
export async function copyTextWithFeedback(text: string, label: string): Promise<void> {
  if (window.isSecureContext && navigator.clipboard && 'writeText' in navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label}をコピーしました`);
      return;
    } catch {
      // フォールバックへ続行。
    }
  }
  if (legacyCopy(text)) {
    showToast(`${label}をコピーしました`);
    return;
  }
  showToast('自動コピーに失敗しました。手動でコピーしてください', 'error');
  showManualCopyDialog(text);
}

function legacyCopy(text: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '0';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, text.length);
  let succeeded = false;
  try {
    succeeded = document.execCommand('copy');
  } catch {
    succeeded = false;
  }
  textarea.remove();
  return succeeded;
}

function showManualCopyDialog(text: string): void {
  const textarea = h('textarea', { class: 'manual-copy-textarea', readOnly: true, value: text });
  const overlay = h(
    'div',
    { class: 'overlay' },
    h(
      'div',
      { class: 'dialog' },
      h('p', null, '自動コピーができませんでした。下のテキストを長押しまたは Ctrl+C でコピーしてください。'),
      textarea,
      h('button', { class: 'button button-primary', type: 'button', onClick: () => overlay.remove() }, '閉じる'),
    ),
  );
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) overlay.remove();
  });
  document.body.append(overlay);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, text.length);
}
