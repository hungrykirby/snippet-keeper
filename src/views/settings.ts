import type { ExportData, ImportMode } from '../../shared/types';
import { ApiError, UnauthorizedError, exportData, importData, logout } from '../api';
import { appConfig, getLabels, setLabels } from '../app-config';
import { h } from '../dom';
import { showToast } from '../toast';

export async function renderSettings(app: HTMLElement): Promise<void> {
  const labels = getLabels();

  // エクスポート
  const exportButton = h('button', { class: 'button button-primary', type: 'button' }, 'JSONをダウンロード');
  exportButton.addEventListener('click', () => {
    void (async () => {
      try {
        const data = await exportData();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `snippet-keeper-export-${new Date().toISOString().slice(0, 10)}.json`;
        anchor.click();
        URL.revokeObjectURL(url);
        const entryCount = (data.entries ?? []).length;
        const snippetCount = (data.snippets ?? []).length;
        showToast(`エントリ${entryCount}件・パーツ${snippetCount}件をエクスポートしました`);
      } catch (error) {
        if (error instanceof UnauthorizedError) {
          location.hash = '#/login';
          return;
        }
        showToast('エクスポートに失敗しました', 'error');
      }
    })();
  });

  // インポート
  const fileInput = h('input', { class: 'field-input', type: 'file', accept: 'application/json,.json' });
  const mergeRadio = h('input', { type: 'radio', name: 'import-mode', value: 'merge', checked: true });
  const replaceRadio = h('input', { type: 'radio', name: 'import-mode', value: 'replace' });
  const importButton = h('button', { class: 'button', type: 'button' }, 'インポート実行');
  importButton.addEventListener('click', () => {
    const file = fileInput.files?.[0];
    if (!file) {
      showToast('JSONファイルを選択してください', 'error');
      return;
    }
    const mode: ImportMode = replaceRadio.checked ? 'replace' : 'merge';
    if (
      mode === 'replace' &&
      !window.confirm('ファイルに含まれる種類（エントリ/パーツ）の既存データを削除してから取り込みます。よろしいですか？')
    ) {
      return;
    }
    void (async () => {
      importButton.disabled = true;
      try {
        const text = await file.text();
        const data = JSON.parse(text) as ExportData;
        const imported = await importData(mode, data);
        showToast(`エントリ${imported.entries}件・パーツ${imported.snippets}件をインポートしました`);
      } catch (error) {
        if (error instanceof UnauthorizedError) {
          location.hash = '#/login';
          return;
        }
        if (error instanceof SyntaxError) {
          showToast('JSONの読み込みに失敗しました', 'error');
        } else {
          showToast(error instanceof ApiError ? error.message : 'インポートに失敗しました', 'error');
        }
      } finally {
        importButton.disabled = false;
      }
    })();
  });

  // ラベル設定
  const secondaryLabelInput = h('input', { class: 'field-input', type: 'text', value: labels.secondaryBody });
  const variantLabelInput = h('input', { class: 'field-input', type: 'text', value: labels.variant });
  const saveLabelsButton = h('button', { class: 'button', type: 'button' }, 'ラベルを保存');
  saveLabelsButton.addEventListener('click', () => {
    setLabels({
      secondaryBody: secondaryLabelInput.value.trim() || appConfig.defaultLabels.secondaryBody,
      variant: variantLabelInput.value.trim() || appConfig.defaultLabels.variant,
    });
    showToast('ラベルを保存しました');
  });

  // ログアウト
  const logoutButton = h('button', { class: 'button button-danger', type: 'button' }, 'ログアウト');
  logoutButton.addEventListener('click', () => {
    void (async () => {
      try {
        await logout();
      } catch {
        // Cookie失効済みなどの失敗は無視してログイン画面へ。
      }
      location.hash = '#/login';
    })();
  });

  app.replaceChildren(
    h(
      'header',
      { class: 'app-header' },
      h('a', { class: 'header-link', href: '#/' }, '← 一覧'),
      h('h1', { class: 'app-title' }, '設定'),
      h('span', { class: 'header-spacer' }),
    ),
    h(
      'main',
      { class: 'screen settings-screen' },
      h('section', { class: 'settings-section' }, h('h2', { class: 'section-label' }, 'エクスポート'), exportButton),
      h(
        'section',
        { class: 'settings-section' },
        h('h2', { class: 'section-label' }, 'インポート'),
        fileInput,
        h(
          'div',
          { class: 'radio-row' },
          h('label', { class: 'radio-label' }, mergeRadio, ' マージ（既存データに追加）'),
          h('label', { class: 'radio-label' }, replaceRadio, ' 全置換（既存データを削除して取り込み）'),
        ),
        importButton,
      ),
      h(
        'section',
        { class: 'settings-section' },
        h('h2', { class: 'section-label' }, 'ラベル設定'),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, '副本文の表示名'), secondaryLabelInput),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, '種別の表示名'), variantLabelInput),
        saveLabelsButton,
      ),
      h('section', { class: 'settings-section' }, h('h2', { class: 'section-label' }, 'セッション'), logoutButton),
    ),
  );
}
