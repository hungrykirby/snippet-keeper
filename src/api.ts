import type {
  Entry,
  EntryInput,
  EntryListResult,
  EntryRepository,
  ExportData,
  ImportMode,
  ListParams,
  TagWithCount,
} from '../shared/types';

export class UnauthorizedError extends Error {}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, { ...init, headers });
  if (response.status === 401) throw new UnauthorizedError();
  if (!response.ok) {
    let message = `エラーが発生しました (HTTP ${response.status})`;
    try {
      const data = (await response.json()) as { error?: string };
      if (typeof data.error === 'string') message = data.error;
    } catch {
      // JSONでないレスポンスはそのまま既定メッセージを使う。
    }
    throw new ApiError(response.status, message);
  }
  return (await response.json()) as T;
}

// EntryRepository の HTTP API 実装（クライアント側アダプタ）。
// 画面からのデータアクセスは必ずこのインターフェース経由に統一し、
// 将来 IndexedDB アダプタへ差し替えられるようにしておく。
export class HttpEntryRepository implements EntryRepository {
  async list(params: ListParams): Promise<EntryListResult> {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    for (const tag of params.tags ?? []) search.append('tag', tag);
    if (params.favorite) search.set('favorite', '1');
    if (params.limit !== undefined) search.set('limit', String(params.limit));
    if (params.offset) search.set('offset', String(params.offset));
    const query = search.toString();
    return request<EntryListResult>(`/api/entries${query === '' ? '' : `?${query}`}`);
  }

  async search(query: string, params: ListParams = {}): Promise<EntryListResult> {
    return this.list({ ...params, q: query });
  }

  async get(id: number): Promise<Entry | null> {
    try {
      return await request<Entry>(`/api/entries/${id}`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }

  async save(input: EntryInput, id?: number): Promise<Entry> {
    if (id === undefined) {
      return request<Entry>('/api/entries', { method: 'POST', body: JSON.stringify(input) });
    }
    return request<Entry>(`/api/entries/${id}`, { method: 'PUT', body: JSON.stringify(input) });
  }

  async delete(id: number): Promise<void> {
    await request<{ ok: boolean }>(`/api/entries/${id}`, { method: 'DELETE' });
  }
}

export const repository: EntryRepository = new HttpEntryRepository();

export async function login(password: string): Promise<void> {
  await request<{ ok: boolean }>('/api/login', { method: 'POST', body: JSON.stringify({ password }) });
}

export async function logout(): Promise<void> {
  await request<{ ok: boolean }>('/api/logout', { method: 'POST' });
}

export async function fetchTags(): Promise<TagWithCount[]> {
  const result = await request<{ items: TagWithCount[] }>('/api/tags');
  return result.items;
}

export async function exportData(): Promise<ExportData> {
  return request<ExportData>('/api/export');
}

export async function importData(mode: ImportMode, data: ExportData): Promise<number> {
  const result = await request<{ imported: number }>('/api/import', {
    method: 'POST',
    body: JSON.stringify({ mode, data }),
  });
  return result.imported;
}
