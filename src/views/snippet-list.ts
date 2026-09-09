import type { KindWithCount, Snippet } from '../../shared/types';
import { UnauthorizedError, fetchKinds, snippetRepository } from '../api';
import { appConfig } from '../app-config';
import { copyTextWithFeedback } from '../clipboard';
import { h } from '../dom';
import { showToast } from '../toast';
import { renderTabs } from './tabs';

// 絞り込み状態はモジュールに保持し、詳細画面から戻ったときに復元する。
const state = {
  q: '',
  kind: null as string | null,
  favoriteOnly: false,
};

export async function renderSnippetList(app: HTMLElement): Promise<void> {
  const searchInput = h('input', {
    class: 'search-input',
    type: 'search',
    placeholder: '検索（名前・本文・メモ）',
    value: state.q,
    autocomplete: 'off',
    enterKeyHint: 'search',
  });
  const kindRow = h('div', { class: 'chip-row' });
  const listEl = h('ul', { class: 'entry-list' });
  const statusEl = h('p', { class: 'list-status' });
  const loadMoreButton = h('button', { class: 'button load-more', type: 'button', hidden: true }, 'さらに読み込む');

  let items: Snippet[] = [];
  let total = 0;
  let allKinds: KindWithCount[] = [];
  let requestSeq = 0;

  async function load(offset: number): Promise<void> {
    const seq = ++requestSeq;
    try {
      const result = await snippetRepository.list({
        q: state.q,
        kind: state.kind ?? undefined,
        favorite: state.favoriteOnly,
        limit: appConfig.pageSize,
        offset,
      });
      if (seq !== requestSeq) return; // 古いレスポンスは破棄する。
      items = offset === 0 ? result.items : [...items, ...result.items];
      total = result.total;
      renderItems();
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        location.hash = '#/login';
        return;
      }
      showToast('一覧の読み込みに失敗しました', 'error');
    }
  }

  function renderItems(): void {
    listEl.replaceChildren(...items.map(renderRow));
    statusEl.textContent = total === 0 ? '該当するパーツがありません' : `${total}件`;
    loadMoreButton.hidden = items.length >= total;
  }

  function renderRow(snippet: Snippet): HTMLElement {
    return h(
      'li',
      { class: 'entry-row' },
      h(
        'a',
        { class: 'entry-row-main', href: `#/snippets/${snippet.id}` },
        h(
          'div',
          { class: 'entry-row-title' },
          snippet.favorite ? h('span', { class: 'star', 'aria-label': 'お気に入り' }, '★') : null,
          snippet.name,
        ),
        h('div', { class: 'entry-row-memo' }, snippet.body),
        snippet.kind !== null && snippet.kind !== ''
          ? h('div', { class: 'entry-row-tags' }, h('span', { class: 'tag-badge' }, snippet.kind))
          : null,
      ),
      h(
        'button',
        {
          class: 'button copy-button',
          type: 'button',
          'aria-label': `「${snippet.name}」の本文をコピー`,
          onClick: () => void copyTextWithFeedback(snippet.body, `「${snippet.name}」`),
        },
        'コピー',
      ),
    );
  }

  function renderKindRow(): void {
    const favoriteChip = h(
      'button',
      {
        class: `chip ${state.favoriteOnly ? 'chip-active' : ''}`,
        type: 'button',
        'aria-pressed': String(state.favoriteOnly),
        onClick: () => {
          state.favoriteOnly = !state.favoriteOnly;
          renderKindRow();
          void load(0);
        },
      },
      '★ お気に入り',
    );
    const kindChips = allKinds.map((kindItem) => {
      const active = state.kind === kindItem.kind;
      return h(
        'button',
        {
          class: `chip ${active ? 'chip-active' : ''}`,
          type: 'button',
          'aria-pressed': String(active),
          onClick: () => {
            state.kind = active ? null : kindItem.kind;
            renderKindRow();
            void load(0);
          },
        },
        `${kindItem.kind} (${kindItem.count})`,
      );
    });
    kindRow.replaceChildren(favoriteChip, ...kindChips);
  }

  let debounceTimer: number | undefined;
  searchInput.addEventListener('input', () => {
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      state.q = searchInput.value.trim();
      void load(0);
    }, appConfig.searchDebounceMs);
  });

  loadMoreButton.addEventListener('click', () => void load(items.length));

  app.replaceChildren(
    h(
      'header',
      { class: 'app-header' },
      h('h1', { class: 'app-title' }, appConfig.appName),
      h('a', { class: 'header-link', href: '#/settings' }, '設定'),
    ),
    h(
      'main',
      { class: 'screen' },
      renderTabs('snippets'),
      h('div', { class: 'search-area' }, searchInput),
      kindRow,
      statusEl,
      listEl,
      loadMoreButton,
    ),
    h('a', { class: 'fab', href: '#/snippets/new', 'aria-label': 'パーツを新規作成' }, '+'),
  );

  // 分類と一覧を並行して取得する。認証エラーはルーターに伝播させる。
  const [kinds] = await Promise.all([
    fetchKinds(),
    (async () => {
      const result = await snippetRepository.list({
        q: state.q,
        kind: state.kind ?? undefined,
        favorite: state.favoriteOnly,
        limit: appConfig.pageSize,
        offset: 0,
      });
      items = result.items;
      total = result.total;
    })(),
  ]);
  allKinds = kinds;
  // 選択中の分類が消えていた場合は選択を外す。
  if (state.kind !== null && !allKinds.some((kindItem) => kindItem.kind === state.kind)) {
    state.kind = null;
  }
  renderKindRow();
  renderItems();
}
