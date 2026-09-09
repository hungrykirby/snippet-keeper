import './styles.css';
import { UnauthorizedError } from './api';
import { h } from './dom';
import { renderDetail } from './views/detail';
import { renderEdit } from './views/edit';
import { renderList } from './views/list';
import { renderLogin } from './views/login';
import { renderSettings } from './views/settings';
import { renderSnippetDetail } from './views/snippet-detail';
import { renderSnippetEdit } from './views/snippet-edit';
import { renderSnippetList } from './views/snippet-list';

const app = document.getElementById('app');
if (!app) throw new Error('#app が見つかりません');

async function renderRoute(): Promise<void> {
  const hash = location.hash === '' ? '#/' : location.hash;
  const detailMatch = /^#\/entry\/(\d+)$/.exec(hash);
  const editMatch = /^#\/edit\/(\d+)$/.exec(hash);
  const snippetDetailMatch = /^#\/snippets\/(\d+)$/.exec(hash);
  const snippetEditMatch = /^#\/snippets\/(\d+)\/edit$/.exec(hash);
  try {
    if (hash === '#/') {
      await renderList(app!);
    } else if (hash === '#/new') {
      await renderEdit(app!, null);
    } else if (detailMatch) {
      await renderDetail(app!, Number(detailMatch[1]));
    } else if (editMatch) {
      await renderEdit(app!, Number(editMatch[1]));
    } else if (hash === '#/snippets') {
      await renderSnippetList(app!);
    } else if (hash === '#/snippets/new') {
      await renderSnippetEdit(app!, null);
    } else if (snippetEditMatch) {
      await renderSnippetEdit(app!, Number(snippetEditMatch[1]));
    } else if (snippetDetailMatch) {
      await renderSnippetDetail(app!, Number(snippetDetailMatch[1]));
    } else if (hash === '#/settings') {
      await renderSettings(app!);
    } else if (hash === '#/login') {
      renderLogin(app!);
    } else {
      location.hash = '#/';
      return;
    }
    window.scrollTo(0, 0);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      renderLogin(app!);
      return;
    }
    console.error(error);
    app!.replaceChildren(
      h(
        'main',
        { class: 'screen' },
        h('p', { class: 'error-message' }, '読み込みに失敗しました。通信環境を確認してください。'),
        h('button', { class: 'button', type: 'button', onClick: () => void renderRoute() }, '再読み込み'),
      ),
    );
  }
}

window.addEventListener('hashchange', () => void renderRoute());
// ログイン成功時など、ハッシュを変えずに再描画したい場合に使う内部イベント。
window.addEventListener('app:navigate', () => void renderRoute());
void renderRoute();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service Worker が使えなくてもアプリ自体は動作する。
    });
  });
}
