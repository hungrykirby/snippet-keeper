// アプリ全体の設定。secondary_body / variant の呼び方は用途によって変わるため、
// ここで既定ラベルを定義し、設定画面から上書きできるようにしている。

export interface FieldLabels {
  secondaryBody: string;
  variant: string;
}

export const appConfig = {
  appName: 'Snippet Keeper',
  defaultLabels: {
    secondaryBody: '副本文',
    variant: '種別',
  } satisfies FieldLabels,
  searchDebounceMs: 300,
  pageSize: 50,
};

const LABELS_STORAGE_KEY = 'snippet-keeper:labels';

export function getLabels(): FieldLabels {
  try {
    const raw = localStorage.getItem(LABELS_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as Partial<FieldLabels>;
      return {
        secondaryBody:
          typeof parsed.secondaryBody === 'string' && parsed.secondaryBody.trim() !== ''
            ? parsed.secondaryBody.trim()
            : appConfig.defaultLabels.secondaryBody,
        variant:
          typeof parsed.variant === 'string' && parsed.variant.trim() !== ''
            ? parsed.variant.trim()
            : appConfig.defaultLabels.variant,
      };
    }
  } catch {
    // 壊れた保存値は無視して既定値を使う。
  }
  return { ...appConfig.defaultLabels };
}

export function setLabels(labels: FieldLabels): void {
  localStorage.setItem(LABELS_STORAGE_KEY, JSON.stringify(labels));
}
