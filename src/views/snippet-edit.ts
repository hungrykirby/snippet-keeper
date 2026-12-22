import type { SnippetInput } from '../../shared/types';
import { ApiError, UnauthorizedError, fetchKinds, snippetRepository } from '../api';
import { getLabels } from '../app-config';
import { h } from '../dom';
import { showToast } from '../toast';

export async function renderSnippetEdit(app: HTMLElement, id: number | null): Promise<void> {
  const [snippet, allKinds] = await Promise.all([
    id !== null ? snippetRepository.get(id) : Promise.resolve(null),
    fetchKinds().catch((error: unknown) => {
      if (error instanceof UnauthorizedError) throw error;
      return [];
    }),
  ]);
  if (id !== null && snippet === null) {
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

  const nameInput = h('input', { class: 'field-input', type: 'text', value: snippet?.name ?? '', autocomplete: 'off' });
  const bodyTextarea = h('textarea', { class: 'field-textarea mono', value: snippet?.body ?? '' });
  const secondaryTextarea = h('textarea', { class: 'field-textarea mono', value: snippet?.secondary_body ?? '' });
  const memoTextarea = h('textarea', { class: 'field-textarea', value: snippet?.memo ?? '' });
  const kindInput = h('input', {
    class: 'field-input',
    type: 'text',
    value: snippet?.kind ?? '',
    autocomplete: 'off',
    placeholder: '分類（自由入力）',
  });
  const favoriteCheckbox = h('input', { type: 'checkbox', checked: snippet?.favorite ?? false });

  // 既存の分類から選べるサジェスト。タップで入力欄に反映する。
  const kindSuggestionsEl = h('div', { class: 'tag-suggestions' });
  function renderKindSuggestions(): void {
    const text = kindInput.value.trim().toLowerCase();
    const candidates = allKinds
      .map((kindItem) => kindItem.kind)
      .filter((kind) => kind.toLowerCase() !== text)
      .filter((kind) => text === '' || kind.toLowerCase().includes(text))
      .slice(0, 10);
    kindSuggestionsEl.replaceChildren(
      ...candidates.map((kind) =>
        h(
          'button',
          {
            class: 'chip',
            type: 'button',
            onClick: () => {
              kindInput.value = kind;
              renderKindSuggestions();
            },
          },
          kind,
        ),
      ),
    );
  }
  kindInput.addEventListener('input', renderKindSuggestions);
  renderKindSuggestions();

  const saveButton = h('button', { class: 'button button-primary action-bar-button', type: 'submit' }, '保存');
  // キーボード表示中は下部バーが隠れる環境があるため、ヘッダーにも保存を置く。
  const headerSaveButton = h('button', { class: 'button button-primary header-save', type: 'submit' }, '保存');

  function setSaving(saving: boolean): void {
    saveButton.disabled = saving;
    headerSaveButton.disabled = saving;
  }

  const form = h(
    'form',
    { class: 'edit-form', novalidate: true },
    field('名前', nameInput, true),
    field('本文', bodyTextarea, true),
    field(labels.secondaryBody, secondaryTextarea),
    field('メモ', memoTextarea),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, '分類'), kindInput, kindSuggestionsEl),
    h('label', { class: 'favorite-field' }, favoriteCheckbox, ' お気に入り'),
  );

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    const body = bodyTextarea.value;
    if (name === '') {
      showToast('名前を入力してください', 'error');
      nameInput.focus();
      return;
    }
    if (body.trim() === '') {
      showToast('本文を入力してください', 'error');
      bodyTextarea.focus();
      return;
    }
    const input: SnippetInput = {
      name,
      body,
      secondary_body: secondaryTextarea.value === '' ? null : secondaryTextarea.value,
      memo: memoTextarea.value === '' ? null : memoTextarea.value,
      kind: kindInput.value.trim() === '' ? null : kindInput.value.trim(),
      favorite: favoriteCheckbox.checked,
    };
    setSaving(true);
    void (async () => {
      try {
        const saved = await snippetRepository.save(input, id ?? undefined);
        showToast('保存しました');
        location.hash = `#/snippets/${saved.id}`;
      } catch (error) {
        setSaving(false);
        if (error instanceof UnauthorizedError) {
          location.hash = '#/login';
          return;
        }
        showToast(error instanceof ApiError ? error.message : '保存に失敗しました', 'error');
      }
    })();
  });

  const backHref = id !== null ? `#/snippets/${id}` : '#/snippets';

  app.replaceChildren(
    h(
      'header',
      { class: 'app-header' },
      h('a', { class: 'header-link', href: backHref }, '← 戻る'),
      h('h1', { class: 'app-title' }, id === null ? 'パーツを新規作成' : 'パーツを編集'),
      headerSaveButton,
    ),
    h('main', { class: 'screen screen-with-action-bar' }, form),
    h('div', { class: 'action-bar' }, h('a', { class: 'button action-bar-button', href: backHref }, 'キャンセル'), saveButton),
  );

  // 保存ボタンはフォーム外（ヘッダー・アクションバー）にあるため、フォームと関連付ける。
  form.id = 'snippet-form';
  saveButton.setAttribute('form', 'snippet-form');
  headerSaveButton.setAttribute('form', 'snippet-form');
}

function field(labelText: string, control: HTMLElement, required = false): HTMLElement {
  return h(
    'div',
    { class: 'field' },
    h('span', { class: 'field-label' }, labelText, required ? h('span', { class: 'required-mark' }, ' *') : null),
    control,
  );
}
