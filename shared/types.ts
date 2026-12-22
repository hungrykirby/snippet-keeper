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

// 共通パーツ（snippet）: 別のプロンプトへ貼り付ける再利用テキスト断片。
// entries と似た構造だが、タグの代わりに kind（自由入力の分類）を持つ。
export interface Snippet {
  id: number;
  name: string;
  body: string;
  secondary_body: string | null;
  memo: string | null;
  kind: string | null;
  favorite: boolean;
  created_at: string;
  updated_at: string;
}

export interface SnippetInput {
  name: string;
  body: string;
  secondary_body?: string | null;
  memo?: string | null;
  kind?: string | null;
  favorite?: boolean;
}

export interface SnippetListParams {
  q?: string;
  kind?: string;
  favorite?: boolean;
  limit?: number;
  offset?: number;
}

export interface SnippetListResult {
  items: Snippet[];
  total: number;
  limit: number;
  offset: number;
}

export interface KindWithCount {
  kind: string;
  count: number;
}

export interface ExportedEntry extends Omit<Entry, 'id'> {
  id?: number;
}

export interface ExportedSnippet extends Omit<Snippet, 'id'> {
  id?: number;
}

// version 1 は entries のみ、version 2 で snippets が加わった。
// インポートは両バージョンを受け付け、ファイルに存在するセクションだけを
// 取り込む（全置換でも、無いセクションのデータには手を付けない）。
export interface ExportData {
  version: 1 | 2;
  exported_at: string;
  entries?: ExportedEntry[];
  snippets?: ExportedSnippet[];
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

export interface SnippetRepository {
  list(params: SnippetListParams): Promise<SnippetListResult>;
  get(id: number): Promise<Snippet | null>;
  save(input: SnippetInput, id?: number): Promise<Snippet>;
  delete(id: number): Promise<void>;
  search(query: string, params?: SnippetListParams): Promise<SnippetListResult>;
}
