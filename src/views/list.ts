import type { Entry, TagWithCount } from '../../shared/types';
import { UnauthorizedError, fetchTags, repository } from '../api';
import { appConfig } from '../app-config';
import { copyTextWithFeedback } from '../clipboard';
import { h } from '../dom';
import { showToast } from '../toast';
import { renderTabs } from './tabs';

// 絞り込み状態はモジュールに保持し、詳細画面から戻ったときに復元する。
const state = {
  q: '',
  selectedTags: new Set<string>(),
  favoriteOnly: false,
};

export async function renderList(app: HTMLElement): Promise<void> {
  const searchInput = h('input', {
    class: 'search-input',
    type: 'search',
    placeholder: '検索（タイトル・本文・メモ）',
    value: state.q,
    autocomplete: 'off',
    enterKeyHint: 'search',
  });
  const tagRow = h('div', { class: 'chip-row' });
  const listEl = h('ul', { class: 'entry-list' });
  const statusEl = h('p', { class: 'list-status' });
  const loadMoreButton = h('button', { class: 'button load-more', type: 'button', hidden: true }, 'さらに読み込む');

  let items: Entry[] = [];
  let total = 0;
  let allTags: TagWithCount[] = [];
  let requestSeq = 0;

  async function load(offset: number): Promise<void> {
    const seq = ++requestSeq;
    try {
      const result = await repository.list({
        q: state.q,
        tags: [...state.selectedTags],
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
    statusEl.textContent = total === 0 ? '該当するエントリがありません' : `${total}件`;
    loadMoreButton.hidden = items.length >= total;
  }

  function renderRow(entry: Entry): HTMLElement {
    const memoPreview = (entry.memo ?? '').trim();
    return h(
      'li',
      { class: 'entry-row' },
      h(
        'a',
        { class: 'entry-row-main', href: `#/entry/${entry.id}` },
        h(
          'div',
          { class: 'entry-row-title' },
          entry.favorite ? h('span', { class: 'star', 'aria-label': 'お気に入り' }, '★') : null,
          entry.title,
        ),
        memoPreview !== '' ? h('div', { class: 'entry-row-memo' }, memoPreview) : null,
        entry.tags.length > 0
          ? h(
              'div',
              { class: 'entry-row-tags' },
              entry.tags.map((tag) => h('span', { class: 'tag-badge' }, tag)),
            )
          : null,
      ),
      h(
        'button',
        {
          class: 'button copy-button',
          type: 'button',
          'aria-label': `「${entry.title}」の主本文をコピー`,
          onClick: () => void copyTextWithFeedback(entry.body, '主本文'),
        },
        'コピー',
      ),
    );
  }

  function renderTagRow(): void {
    const favoriteChip = h(
      'button',
      {
        class: `chip ${state.favoriteOnly ? 'chip-active' : ''}`,
        type: 'button',
        'aria-pressed': String(state.favoriteOnly),
        onClick: () => {
          state.favoriteOnly = !state.favoriteOnly;
          renderTagRow();
          void load(0);
        },
      },
      '★ お気に入り',
    );
    const tagChips = allTags.map((tag) => {
      const active = state.selectedTags.has(tag.name);
      return h(
        'button',
        {
          class: `chip ${active ? 'chip-active' : ''}`,
          type: 'button',
          'aria-pressed': String(active),
          onClick: () => {
            if (state.selectedTags.has(tag.name)) {
              state.selectedTags.delete(tag.name);
            } else {
              state.selectedTags.add(tag.name);
            }
            renderTagRow();
            void load(0);
          },
        },
        `${tag.name} (${tag.count})`,
      );
    });
    tagRow.replaceChildren(favoriteChip, ...tagChips);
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
      renderTabs('entries'),
      h('div', { class: 'search-area' }, searchInput),
      tagRow,
      statusEl,
      listEl,
      loadMoreButton,
    ),
    h('a', { class: 'fab', href: '#/new', 'aria-label': '新規作成' }, '+'),
  );

  // タグと一覧を並行して取得する。認証エラーはルーターに伝播させる。
  const [tags] = await Promise.all([
    fetchTags(),
    (async () => {
      const result = await repository.list({
        q: state.q,
        tags: [...state.selectedTags],
        favorite: state.favoriteOnly,
        limit: appConfig.pageSize,
        offset: 0,
      });
      items = result.items;
      total = result.total;
    })(),
  ]);
  allTags = tags;
  // 選択中タグが削除されていた場合は選択から外す。
  const tagNames = new Set(allTags.map((tag) => tag.name));
  for (const name of [...state.selectedTags]) {
    if (!tagNames.has(name)) state.selectedTags.delete(name);
  }
  renderTagRow();
  renderItems();
}
