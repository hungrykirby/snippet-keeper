// フロントエンドとPages Functionsで共有する型定義。

export interface Entry {
  id: number;
  title: string;
  body: string;
  secondary_body: string | null;
  memo: string | null;
  variant: string | null;
  favorite: boolean;
  created_at: string;
  updated_at: string;
  tags: string[];
}

export interface EntryInput {
  title: string;
  body: string;
  secondary_body?: string | null;
  memo?: string | null;
  variant?: string | null;
  favorite?: boolean;
  tags?: string[];
}

export interface ListParams {
  q?: string;
  tags?: string[];
  favorite?: boolean;
  limit?: number;
  offset?: number;
}

export interface EntryListResult {
  items: Entry[];
  total: number;
  limit: number;
  offset: number;
}

export interface TagWithCount {
  id: number;
  name: string;
  count: number;
}

export interface ExportedEntry extends Omit<Entry, 'id'> {
  id?: number;
}

export interface ExportData {
  version: 1;
  exported_at: string;
  entries: ExportedEntry[];
}

export type ImportMode = 'merge' | 'replace';

export interface ImportRequest {
  mode: ImportMode;
  data: ExportData;
}

// ストレージ層の抽象化。MVPではD1アダプタ（サーバ側）とHTTP APIアダプタ
// （クライアント側）を実装する。将来IndexedDBアダプタを追加できるよう、
// データアクセスは必ずこのインターフェース経由に統一する。
export interface EntryRepository {
  list(params: ListParams): Promise<EntryListResult>;
  get(id: number): Promise<Entry | null>;
  save(input: EntryInput, id?: number): Promise<Entry>;
  delete(id: number): Promise<void>;
  search(query: string, params?: ListParams): Promise<EntryListResult>;
}
