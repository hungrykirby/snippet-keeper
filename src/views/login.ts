import { ApiError, UnauthorizedError, login } from '../api';
import { appConfig } from '../app-config';
import { h } from '../dom';
import { showToast } from '../toast';

export function renderLogin(app: HTMLElement): void {
  const passwordInput = h('input', {
    class: 'field-input',
    type: 'password',
    autocomplete: 'current-password',
    placeholder: 'パスワード',
    required: true,
  });
  const submitButton = h('button', { class: 'button button-primary login-button', type: 'submit' }, 'ログイン');

  const form = h('form', { class: 'login-form' }, passwordInput, submitButton);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const password = passwordInput.value;
    if (password === '') {
      showToast('パスワードを入力してください', 'error');
      return;
    }
    submitButton.disabled = true;
    void (async () => {
      try {
        await login(password);
        // ログイン画面はハッシュを変えずに表示されることがあるため、
        // 明示的に再描画イベントを発火する。
        if (location.hash === '#/login') {
          location.hash = '#/';
        } else {
          window.dispatchEvent(new Event('app:navigate'));
        }
      } catch (error) {
        submitButton.disabled = false;
        if (error instanceof UnauthorizedError) {
          showToast('パスワードが正しくありません', 'error');
        } else {
          showToast(error instanceof ApiError ? error.message : 'ログインに失敗しました', 'error');
        }
      }
    })();
  });

  app.replaceChildren(
    h(
      'main',
      { class: 'screen login-screen' },
      h('h1', { class: 'app-title login-title' }, appConfig.appName),
      form,
    ),
  );
  passwordInput.focus();
}
