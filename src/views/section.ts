import { copyTextWithFeedback } from '../clipboard';
import { h } from '../dom';

// 詳細画面のセクション見出し。copy を渡すと右側にコピーボタンが付く。
export function sectionHeader(label: string, copy?: { text: string; label: string }): HTMLElement {
  return h(
    'div',
    { class: 'section-header' },
    h('h2', { class: 'section-label' }, label),
    copy
      ? h(
          'button',
          {
            class: 'button section-copy',
            type: 'button',
            'aria-label': `${label}をコピー`,
            onClick: () => void copyTextWithFeedback(copy.text, copy.label),
          },
          'コピー',
        )
      : null,
  );
}
