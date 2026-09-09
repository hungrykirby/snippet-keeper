import { h } from '../dom';

// 一覧画面上部の「エントリ / パーツ」切り替えタブ。
export function renderTabs(active: 'entries' | 'snippets'): HTMLElement {
  return h(
    'nav',
    { class: 'tab-bar', 'aria-label': '種類の切り替え' },
    h(
      'a',
      {
        class: `tab ${active === 'entries' ? 'tab-active' : ''}`,
        href: '#/',
        'aria-current': active === 'entries' ? 'page' : undefined,
      },
      'エントリ',
    ),
    h(
      'a',
      {
        class: `tab ${active === 'snippets' ? 'tab-active' : ''}`,
        href: '#/snippets',
        'aria-current': active === 'snippets' ? 'page' : undefined,
      },
      'パーツ',
    ),
  );
}
