import type { EntryInput } from '../../shared/types';
import { ApiError, UnauthorizedError, fetchTags, repository } from '../api';
import { getLabels } from '../app-config';
import { h } from '../dom';
import { showToast } from '../toast';

export async function renderEdit(app: HTMLElement, id: number | null): Promise<void> {
  const [entry, allTags] = await Promise.all([
    id !== null ? repository.get(id) : Promise.resolve(null),
    fetchTags().catch((error: unknown) => {
      if (error instanceof UnauthorizedError) throw error;
      return [];
    }),
  ]);
  if (id !== null && entry === null) {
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
  const tagNames = allTags.map((tag) => tag.name);
  const selectedTags = new Set<string>(entry?.tags ?? []);

  const titleInput = h('input', { class: 'field-input', type: 'text', value: entry?.title ?? '', autocomplete: 'off' });
  const bodyTextarea = h('textarea', { class: 'field-textarea mono field-body', value: entry?.body ?? '' });
  const secondaryTextarea = h('textarea', { class: 'field-textarea mono', value: entry?.secondary_body ?? '' });
  const memoTextarea = h('textarea', { class: 'field-textarea', value: entry?.memo ?? '' });
  const variantInput = h('input', { class: 'field-input', type: 'text', value: entry?.variant ?? '', autocomplete: 'off' });
  const favoriteCheckbox = h('input', { type: 'checkbox', checked: entry?.favorite ?? false });

  // タグ入力（インクリメンタル補完付き）。未登録タグは保存時に新規作成される。
  const tagChipsEl = h('div', { class: 'tag-edit-chips' });
  const tagInput = h('input', {
    class: 'field-input',
    type: 'text',
    placeholder: 'タグを入力して Enter で追加',
    autocomplete: 'off',
    enterKeyHint: 'done',
  });
  const suggestionsEl = h('div', { class: 'tag-suggestions' });

  function addTag(name: string): void {
    const trimmed = name.trim();
    if (trimmed === '') return;
    selectedTags.add(trimmed);
    tagInput.value = '';
    renderTagChips();
    renderSuggestions();
  }

  function renderTagChips(): void {
    tagChipsEl.replaceChildren(
      ...[...selectedTags].map((name) =>
        h(
          'span',
          { class: 'chip chip-static' },
          name,
          h(
            'button',
            {
              class: 'chip-remove',
              type: 'button',
              'aria-label': `タグ「${name}」を削除`,
              onClick: () => {
                selectedTags.delete(name);
                renderTagChips();
                renderSuggestions();
              },
            },
            '×',
          ),
        ),
      ),
    );
  }

  function renderSuggestions(): void {
    const text = tagInput.value.trim().toLowerCase();
    const candidates = tagNames
      .filter((name) => !selectedTags.has(name))
      .filter((name) => text === '' || name.toLowerCase().includes(text))
      .slice(0, 10);
    suggestionsEl.replaceChildren(
      ...candidates.map((name) =>
        h('button', { class: 'chip', type: 'button', onClick: () => addTag(name) }, `+ ${name}`),
      ),
    );
  }

  tagInput.addEventListener('input', renderSuggestions);
  tagInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addTag(tagInput.value);
    }
  });

  renderTagChips();
  renderSuggestions();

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
    field('タイトル', titleInput, true),
    field('主本文', bodyTextarea, true),
    field(labels.secondaryBody, secondaryTextarea),
    field('メモ', memoTextarea),
    field(labels.variant, variantInput),
    h('label', { class: 'favorite-field' }, favoriteCheckbox, ' お気に入り'),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'タグ'), tagChipsEl, tagInput, suggestionsEl),
  );

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = titleInput.value.trim();
    const body = bodyTextarea.value;
    if (title === '') {
      showToast('タイトルを入力してください', 'error');
      titleInput.focus();
      return;
    }
    if (body.trim() === '') {
      showToast('主本文を入力してください', 'error');
      bodyTextarea.focus();
      return;
    }
    const input: EntryInput = {
      title,
      body,
      secondary_body: secondaryTextarea.value === '' ? null : secondaryTextarea.value,
      memo: memoTextarea.value === '' ? null : memoTextarea.value,
      variant: variantInput.value.trim() === '' ? null : variantInput.value.trim(),
      favorite: favoriteCheckbox.checked,
      tags: [...selectedTags],
    };
    setSaving(true);
    void (async () => {
      try {
        const saved = await repository.save(input, id ?? undefined);
        showToast('保存しました');
        location.hash = `#/entry/${saved.id}`;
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

  const backHref = id !== null ? `#/entry/${id}` : '#/';

  app.replaceChildren(
    h(
      'header',
      { class: 'app-header' },
      h('a', { class: 'header-link', href: backHref }, '← 戻る'),
      h('h1', { class: 'app-title' }, id === null ? '新規作成' : '編集'),
      headerSaveButton,
    ),
    h('main', { class: 'screen screen-with-action-bar' }, form),
    h('div', { class: 'action-bar' }, h('a', { class: 'button action-bar-button', href: backHref }, 'キャンセル'), saveButton),
  );

  // 保存ボタンはフォーム外（ヘッダー・アクションバー）にあるため、フォームと関連付ける。
  form.id = 'entry-form';
  saveButton.setAttribute('form', 'entry-form');
  headerSaveButton.setAttribute('form', 'entry-form');
}

function field(labelText: string, control: HTMLElement, required = false): HTMLElement {
  return h(
    'div',
    { class: 'field' },
    h('span', { class: 'field-label' }, labelText, required ? h('span', { class: 'required-mark' }, ' *') : null),
    control,
  );
}
