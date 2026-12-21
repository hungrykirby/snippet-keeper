import type { Snippet, SnippetInput } from '../../shared/types';
import { ApiError, UnauthorizedError, snippetRepository } from '../api';
import { getLabels } from '../app-config';
import { copyTextWithFeedback } from '../clipboard';
import { h } from '../dom';
import { showToast } from '../toast';
import { sectionHeader } from './section';

function toInput(snippet: Snippet): SnippetInput {
  return {
    name: snippet.name,
    body: snippet.body,
    secondary_body: snippet.secondary_body,
    memo: snippet.memo,
    kind: snippet.kind,
    favorite: snippet.favorite,
  };
}

export async function renderSnippetDetail(app: HTMLElement, id: number): Promise<void> {
  const snippet = await snippetRepository.get(id);
  if (!snippet) {
    app.replaceChildren(
      h(
        'main',
        { class: 'screen' },
        h('p', { class: 'error-message' }, 'パーツが見つかりません'),
        h('a', { class: 'button', href: '#/snippets' }, 'パーツ一覧へ戻る'),
      ),
    );
    return;
  }

  const labels = getLabels();
  let favorite = snippet.favorite;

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
        const saved = await snippetRepository.save({ ...toInput(snippet), favorite: !favorite }, snippet.id);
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
    if (!window.confirm(`「${snippet.name}」を削除しますか？この操作は取り消せません。`)) return;
    void (async () => {
      try {
        await snippetRepository.delete(snippet.id);
        showToast('削除しました');
        location.hash = '#/snippets';
      } catch (error) {
        if (error instanceof UnauthorizedError) {
          location.hash = '#/login';
          return;
        }
        showToast('削除に失敗しました', 'error');
      }
    })();
  });

  const copyLabel = `「${snippet.name}」`;
  const secondaryBody = snippet.secondary_body ?? '';
  const hasSecondaryBody = secondaryBody !== '';
  const secondaryCopyLabel = `${copyLabel}の${labels.secondaryBody}`;
  const bothText = `${snippet.body}\n\n${secondaryBody}`;

  app.replaceChildren(
    h(
      'header',
      { class: 'app-header' },
      h('a', { class: 'header-link', href: '#/snippets' }, '← パーツ一覧'),
      h(
        'div',
        { class: 'header-actions' },
        h('a', { class: 'header-link', href: `#/snippets/${snippet.id}/edit` }, '編集'),
      ),
    ),
    h(
      'main',
      { class: 'screen screen-with-action-bar' },
      h('div', { class: 'detail-title-row' }, h('h1', { class: 'detail-title' }, snippet.name), favoriteButton),
      h(
        'div',
        { class: 'detail-meta' },
        snippet.kind !== null && snippet.kind !== '' ? h('span', { class: 'tag-badge variant-badge' }, snippet.kind) : null,
      ),
      h('p', { class: 'detail-dates' }, `更新: ${formatDate(snippet.updated_at)} / 作成: ${formatDate(snippet.created_at)}`),
      h(
        'section',
        null,
        sectionHeader('本文', { text: snippet.body, label: copyLabel }),
        h('pre', { class: 'text-block mono' }, snippet.body),
      ),
      hasSecondaryBody
        ? h(
            'section',
            null,
            sectionHeader(labels.secondaryBody, { text: secondaryBody, label: secondaryCopyLabel }),
            h('pre', { class: 'text-block mono' }, secondaryBody),
          )
        : null,
      snippet.memo !== null && snippet.memo !== ''
        ? h('section', null, sectionHeader('メモ'), h('div', { class: 'text-block memo-block' }, snippet.memo))
        : null,
      h('div', { class: 'detail-footer' }, deleteButton),
    ),
    h(
      'div',
      { class: 'action-bar' },
      h(
        'button',
        {
          class: 'button button-primary action-bar-button',
          type: 'button',
          onClick: () => void copyTextWithFeedback(snippet.body, copyLabel),
        },
        hasSecondaryBody ? '本文' : '本文をコピー',
      ),
      // 副本文が無いパーツでは押せないボタンを並べず、本文のコピーだけを出す。
      hasSecondaryBody
        ? [
            h(
              'button',
              {
                class: 'button action-bar-button',
                type: 'button',
                onClick: () => void copyTextWithFeedback(secondaryBody, secondaryCopyLabel),
              },
              labels.secondaryBody,
            ),
            h(
              'button',
              {
                class: 'button action-bar-button',
                type: 'button',
                onClick: () => void copyTextWithFeedback(bothText, `${copyLabel}の両方`),
              },
              '両方',
            ),
          ]
        : null,
    ),
  );
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
