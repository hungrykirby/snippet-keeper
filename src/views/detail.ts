import type { Entry, EntryInput } from '../../shared/types';
import { ApiError, UnauthorizedError, repository } from '../api';
import { getLabels } from '../app-config';
import { copyTextWithFeedback } from '../clipboard';
import { h } from '../dom';
import { showToast } from '../toast';
import { sectionHeader } from './section';

function toInput(entry: Entry): EntryInput {
  return {
    title: entry.title,
    body: entry.body,
    secondary_body: entry.secondary_body,
    memo: entry.memo,
    variant: entry.variant,
    favorite: entry.favorite,
    tags: entry.tags,
  };
}

export async function renderDetail(app: HTMLElement, id: number): Promise<void> {
  const entry = await repository.get(id);
  if (!entry) {
    app.replaceChildren(
      h(
        'main',
        { class: 'screen' },
        h('p', { class: 'error-message' }, 'エントリが見つかりません'),
        h('a', { class: 'button', href: '#/' }, '一覧へ戻る'),
      ),
    );
    return;
  }

  const labels = getLabels();
  let favorite = entry.favorite;

  const favoriteButton = h(
    'button',
    {
      class: 'icon-button favorite-button',
      type: 'button',
      'aria-label': 'お気に入りを切り替え',
    },
    favorite ? '★' : '☆',
  );
  favoriteButton.addEventListener('click', () => {
    void (async () => {
      try {
        const saved = await repository.save({ ...toInput(entry), favorite: !favorite }, entry.id);
        favorite = saved.favorite;
        favoriteButton.textContent = favorite ? '★' : '☆';
        showToast(favorite ? 'お気に入りに追加しました' : 'お気に入りを解除しました');
      } catch (error) {
        if (error instanceof UnauthorizedError) {
          location.hash = '#/login';
          return;
        }
        showToast(error instanceof ApiError ? error.message : '更新に失敗しました', 'error');
      }
    })();
  });

  const deleteButton = h('button', { class: 'button button-danger', type: 'button' }, '削除');
  deleteButton.addEventListener('click', () => {
    if (!window.confirm(`「${entry.title}」を削除しますか？この操作は取り消せません。`)) return;
    void (async () => {
      try {
        await repository.delete(entry.id);
        showToast('削除しました');
        location.hash = '#/';
      } catch (error) {
        if (error instanceof UnauthorizedError) {
          location.hash = '#/login';
          return;
        }
        showToast('削除に失敗しました', 'error');
      }
    })();
  });

  const secondaryBody = entry.secondary_body ?? '';
  const bothText = secondaryBody === '' ? entry.body : `${entry.body}\n\n${secondaryBody}`;

  app.replaceChildren(
    h(
      'header',
      { class: 'app-header' },
      h('a', { class: 'header-link', href: '#/' }, '← 一覧'),
      h(
        'div',
        { class: 'header-actions' },
        h('a', { class: 'header-link', href: `#/edit/${entry.id}` }, '編集'),
      ),
    ),
    h(
      'main',
      { class: 'screen screen-with-action-bar' },
      h('div', { class: 'detail-title-row' }, h('h1', { class: 'detail-title' }, entry.title), favoriteButton),
      h(
        'div',
        { class: 'detail-meta' },
        entry.variant !== null && entry.variant !== ''
          ? h('span', { class: 'tag-badge variant-badge' }, `${labels.variant}: ${entry.variant}`)
          : null,
        entry.tags.map((tag) => h('span', { class: 'tag-badge' }, tag)),
      ),
      h('p', { class: 'detail-dates' }, `更新: ${formatDate(entry.updated_at)} / 作成: ${formatDate(entry.created_at)}`),
      h(
        'section',
        null,
        sectionHeader('主本文', { text: entry.body, label: '主本文' }),
        h('pre', { class: 'text-block mono' }, entry.body),
      ),
      secondaryBody !== ''
        ? h(
            'section',
            null,
            sectionHeader(labels.secondaryBody, { text: secondaryBody, label: labels.secondaryBody }),
            h('pre', { class: 'text-block mono' }, secondaryBody),
          )
        : null,
      entry.memo !== null && entry.memo !== ''
        ? h('section', null, sectionHeader('メモ'), h('div', { class: 'text-block memo-block' }, entry.memo))
        : null,
      h('div', { class: 'detail-footer' }, deleteButton),
    ),
    h(
      'div',
      { class: 'action-bar' },
      h(
        'button',
        { class: 'button button-primary action-bar-button', type: 'button', onClick: () => void copyTextWithFeedback(entry.body, '主本文') },
        '主本文',
      ),
      h(
        'button',
        {
          class: 'button action-bar-button',
          type: 'button',
          disabled: secondaryBody === '',
          onClick: () => void copyTextWithFeedback(secondaryBody, labels.secondaryBody),
        },
        labels.secondaryBody,
      ),
      h(
        'button',
        {
          class: 'button action-bar-button',
          type: 'button',
          disabled: secondaryBody === '',
          onClick: () => void copyTextWithFeedback(bothText, '両方'),
        },
        '両方',
      ),
    ),
  );
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
