# CLAUDE.md - PLaMo Translate Chrome Extension

このドキュメントは、将来の開発やメンテナンス時にAIアシスタント（Claude等）が参照するための技術情報です。

## プロジェクト概要

ローカルで動作するPLaMo翻訳モデルを使用したChrome拡張機能。選択したテキストを右クリックメニューから翻訳し、画面上にポップアップ表示する。

**主な特徴:**
- 完全ローカル動作（データを外部に送信しない）
- 英語⇔日本語の双方向翻訳
- シンプルなHTTPラッパーサーバー経由でplamo-translate CLIを利用

## アーキテクチャ

```
Chrome Extension (Manifest v3)
  ├── background.js (Service Worker)
  │   └── コンテキストメニュー処理、API呼び出し
  └── content.js (Content Script)
      └── ポップアップUI表示

         ↓ HTTP (localhost:8080)

Flask Server (Python + uv)
  └── translate_server.py
      └── plamo-translate CLI呼び出し（subprocess）

         ↓ CLI実行

plamo-translate (MLXベース)
  └── ローカルのPLaMoモデル
```

### なぜこのアーキテクチャか

#### 1. MCP直接利用ではなくCLI呼び出しを選んだ理由

**試行したアプローチ:**
- 最初、`plamo-translate server`（MCPサーバー）への直接接続を試みた
- MCPプロトコル（JSON-RPC over SSE）の実装が複雑だった
- セッション管理、ツール呼び出しパラメータの不明瞭さで400エラーが発生

**最終的な判断:**
- CLI呼び出しの方がシンプルで確実
- `subprocess.run()`でplamo-translate CLIを直接実行
- モデルは初回ロード後にキャッシュされるため、2回目以降は高速

**トレードオフ:**
- ✅ シンプルな実装
- ✅ 確実に動作
- ❌ 毎回新しいプロセス起動（ただし、モデルキャッシュにより実用上は問題なし）

#### 2. FlaskサーバーをHTTPラッパーとして挟んだ理由

**Chrome拡張からの制約:**
- Manifest v3のService Workerから直接CLIを実行できない
- Native Messaging APIは複雑でオーバースペック
- ローカル専用なのでHTTP経由がシンプル

**Flaskの役割:**
- Chrome拡張 ⇔ plamo-translate CLIの橋渡し
- CORS対応（flask-cors）
- エラーハンドリングとログ出力

## ファイル構造と役割

```
translate-extension/
├── CLAUDE.md                    # このファイル（開発者/AI向けドキュメント）
├── README.md                    # ユーザー向けドキュメント
│
├── server/
│   ├── pyproject.toml           # uv用プロジェクト設定
│   └── translate_server.py      # FlaskサーバーでCLI呼び出し
│
└── extension/
    ├── manifest.json            # Chrome拡張設定（Manifest v3）
    ├── background.js            # Service Worker（コンテキストメニュー、API呼び出し）
    ├── content.js               # Content Script（ポップアップUI）
    ├── icon*.png                # 拡張機能アイコン（緑の"T"）
    ├── create_icons.py          # アイコン生成スクリプト（オプション）
    └── debug.md                 # デバッグ手順
```

### 各ファイルの詳細

**translate_server.py:**
- `/translate` エンドポイント: POST リクエストで翻訳実行
- `/health` エンドポイント: サーバー稼働確認
- タイムアウト: 120秒（初回モデルロード考慮）
- ログレベル: INFO

**background.js:**
- Manifest v3のService Worker
- コンテキストメニュー2項目（英→日、日→英）
- chrome.tabs.sendMessage()でcontent scriptと通信
- エラーハンドリングとデバッグログ付き

**content.js:**
- 全ページに注入されるContent Script
- chrome.runtime.onMessage.addListener()でメッセージ受信
- ポップアップを右上に表示（fixed position）
- 10秒後に自動消去

## 開発履歴と学び

### 問題1: ポップアップが表示されない（開発時）

**原因:**
1. 拡張機能のコードに問題がありポップアップが表示されなかった
2. コードを修正したが、拡張機能のリロードをせずに動作確認していた
3. 拡張機能のコード変更は、拡張機能自体をリロードしないと反映されない

**解決策:**
- `chrome://extensions/`で拡張機能をリロード（開発時）
- コード変更後は必ず拡張機能をリロードしてから動作確認

**デバッグ方法:**
- ページのDevToolsで`[Content] PLaMo Translate content script loaded`を確認
- Service WorkerのDevToolsで`[Background]`ログを確認

### 問題2: MCPサーバーとの通信に失敗

**原因:**
- MCP JSON-RPCプロトコルの仕様が不明瞭
- セッションID、ツールパラメータ名が文書化されていない

**解決策:**
- MCP使用を断念し、CLI直接呼び出しに変更

### 問題3: サーバーポート競合

**原因:**
- 過去の起動プロセスがポート8080を占有

**解決策:**
- `lsof -ti:8080 | xargs kill -9`でプロセス終了
- デバッグモード（`debug=True`）での自動リロードによる複数プロセス起動

## 技術スタック

- **言語**: Python 3.10+, JavaScript (ES6+)
- **パッケージマネージャ**: uv
- **Webフレームワーク**: Flask 3.0+
- **Chrome拡張**: Manifest v3
- **翻訳エンジン**: plamo-translate CLI (MLX)
- **依存関係**:
  - flask
  - flask-cors

## 既知の問題と制約

### 制約事項

1. **Chromium系ブラウザのみ対応**
   - Manifest v3のため、Firefox非対応（Manifest v2が必要）

2. **chrome:// ページでは動作しない**
   - Content Scriptの注入制限

3. **初回翻訳は遅い**
   - モデルのダウンロード＆ロードに数分かかる
   - 2回目以降はキャッシュされ高速化

4. **ローカル専用**
   - localhost:8080への通信が必須
   - リモートサーバーへのデプロイは想定外

### 既知のバグ

なし（現時点）

## パフォーマンス

- **初回翻訳**: 30秒〜数分（モデルロード込み）
- **2回目以降**: 1〜3秒（モデルキャッシュ済み）
- **メモリ使用量**:
  - Flaskサーバー: ~50MB
  - plamo-translateプロセス: ~2GB（モデルロード時）

## デバッグ方法

### サーバーログ確認

```bash
# バックグラウンド起動時
tail -f /tmp/claude/-Users-hisashi-work-Claude-work/tasks/*.output

# フォアグラウンド起動時
# ターミナルに直接出力される
```

### Chrome拡張デバッグ

1. **Service Worker (background.js)**
   - `chrome://extensions/` → PLaMo Translate → 「サービスワーカー」クリック
   - `[Background]` プレフィックスのログを確認

2. **Content Script (content.js)**
   - 翻訳したいページでF12 → Consoleタブ
   - `[Content]` プレフィックスのログを確認

3. **ネットワーク通信**
   - DevTools → Networkタブ
   - `localhost:8080/translate` のリクエスト/レスポンスを確認

## 今後の改善案

### 優先度: 高

1. **翻訳速度の最適化**
   - `plamo-translate server`をバックグラウンド起動し続けることで、毎回のプロセス起動を回避
   - MCPプロトコルの実装を再検討

2. **エラーハンドリングの改善**
   - サーバー未起動時の明確なエラーメッセージ
   - タイムアウト時の再試行機能

### 優先度: 中

3. **機能追加**
   - ショートカットキー対応（例: Ctrl+Shift+T）
   - 翻訳履歴の保存
   - 他言語ペアの追加（中国語、韓国語等）
   - 翻訳結果のコピーボタン

4. **UI/UX改善**
   - ポップアップ位置のカスタマイズ
   - ダークモード対応
   - アニメーション効果

### 優先度: 低

5. **設定画面**
   - オプションページの追加
   - サーバーURL変更機能
   - デフォルト言語ペア設定

6. **テスト**
   - ユニットテスト（pytest）
   - E2Eテスト（Playwright）

## セキュリティ考慮事項

- **ローカル専用**: 外部ネットワークへの露出なし
- **CORS**: localhost:8080のみ許可
- **XSS対策**: ポップアップ内でinnerHTMLを使用しているが、翻訳結果のみ表示（ユーザー入力は選択テキストのみ）
- **CSP**: Manifest v3のデフォルトCSPに準拠

## 参考リンク

- [plamo-translate GitHub](https://github.com/pfnet/plamo-translate-cli)
- [Chrome Extension Manifest v3](https://developer.chrome.com/docs/extensions/mv3/)
- [Flask Documentation](https://flask.palletsprojects.com/)

## 開発環境

- **OS**: macOS (Apple Silicon)
- **Python**: 3.14.2（uv管理）
- **uv**: 最新版
- **Chrome**: 最新版

## メンテナンス注意事項

1. **拡張機能更新時**
   - manifest.jsonのバージョン番号を更新
   - `chrome://extensions/`でリロード
   - テストページをリロード（F5）

2. **サーバー更新時**
   - プロセスを停止（Ctrl+C）
   - `uv run translate_server.py`で再起動
   - 既存の拡張機能はそのまま動作

3. **plamo-translate更新時**
   - `pip install --upgrade plamo-translate`
   - サーバー再起動で反映

## ライセンス

### このプロジェクトのライセンス

- **このChrome拡張機能**: MIT License
- **plamo-translate CLI**: Apache 2.0 License
- **PLaMoモデル**: PLaMo Community License

### 商用利用について

このChrome拡張機能自体はMIT Licenseのため自由に利用・改変・再配布が可能です。

ただし、依存するPLaMoモデルには以下の制限があります：

- **個人または年間売上10億円以下の企業**: 無償で商用利用可能
  - 商用利用時は[PLaMo商用利用登録フォーム](https://docs.google.com/forms/d/e/1FAIpQLSfZAFmlW6mzm-ua5gK-X0NlW9kqT2bIBwbhTSqThoEYUUQr3A/viewform)で用途を送信
- **年間売上10億円超の企業**: 別途有償契約が必要

詳細: [PLaMo Community License](https://tech.preferred.jp/ja/blog/plamo-community-license/)

---

**最終更新**: 2026-01-02
**作成者**: Claude Sonnet 4.5 + Human
