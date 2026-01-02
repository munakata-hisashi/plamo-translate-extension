# PLaMo Translate Chrome Extension

ローカルで動作するPLaMoモデルを使った翻訳Chrome拡張機能です。

## 必要な環境

- Python 3.10以上
- uv (インストール済み)
- plamo-translate CLI
- Chrome/Chromiumブラウザ

## セットアップ

### 1. HTTPサーバーの起動

Chrome拡張用のHTTPサーバーを起動します：

```bash
cd translate-extension/server

# 依存関係のインストールとサーバー起動
uv run translate_server.py
```

サーバーが http://localhost:8080 で起動します。

サーバーはPLaMo翻訳CLIをコマンドライン引数モードで実行した結果を返します。

あらかじめPLaMo翻訳CLIを`plamo-translate server`でサーバーモードで起動しておくと、翻訳モデルのロードが事前に行われるため、翻訳の処理時間が速くなります。


**注意**: 初回の翻訳はモデルのダウンロードとロードに時間がかかります（数分程度）。

### 2. Chrome拡張のインストール

1. Chromeで `chrome://extensions/` を開く
2. 右上の「デベロッパーモード」を有効化
3. 「パッケージ化されていない拡張機能を読み込む」をクリック
4. `translate-extension/extension` フォルダを選択

**重要**: 拡張機能をインストール・更新した後は、翻訳を使いたいページをリロード（F5）してください。

### 3. アイコンの準備（オプション）

拡張機能が正しく表示されるように、以下のアイコンファイルを `extension/` フォルダに配置してください：

- `icon16.png` (16x16)
- `icon48.png` (48x48)
- `icon128.png` (128x128)

または、以下のコマンドでプレースホルダーを作成：

```bash
# ImageMagickがインストールされている場合
cd extension
convert -size 16x16 xc:green icon16.png
convert -size 48x48 xc:green icon48.png
convert -size 128x128 xc:green icon128.png
```

## 使い方

1. サーバーが起動していることを確認
2. Webページ上でテキストを選択
3. 右クリックして以下のいずれかを選択：
   - **Translate to Japanese (PLaMo)** - 日本語に翻訳
   - **Translate to English (PLaMo)** - 英語に翻訳
4. 翻訳結果が画面右上にポップアップ表示されます

## トラブルシューティング

### ポップアップが表示されない

1. **拡張機能を読み込んだ後、ページをリロード（F5）してください**
2. chrome:// ページでは拡張機能は動作しません（通常のWebページで試してください）
3. DevToolsのConsoleでエラーを確認:
   - ページ上で右クリック → 検証 → Consoleタブ
   - `[Content] PLaMo Translate content script loaded` が表示されているか確認
4. Service Workerのログも確認:
   - `chrome://extensions/` → PLaMo Translate → 「サービスワーカー」をクリック

### サーバーが起動しない

```bash
# uvが正しくインストールされているか確認
uv --version

# 依存関係を明示的にインストール
cd server
uv pip install flask flask-cors
```

### 翻訳が動作しない

- サーバーが起動しているか確認: `curl http://localhost:8080/health`
- plamo-translateがインストールされているか確認: `plamo-translate --version`
- ブラウザのコンソールでエラーを確認

### CORS エラー

サーバー側で flask-cors が有効になっているため、通常は発生しません。
それでもエラーが出る場合は、サーバーを再起動してください。

## ファイル構成

```
translate-extension/
├── server/
│   ├── pyproject.toml          # Python プロジェクト設定
│   └── translate_server.py     # 翻訳APIサーバー
└── extension/
    ├── manifest.json            # 拡張機能の設定
    ├── background.js            # バックグラウンドスクリプト
    ├── content.js               # コンテンツスクリプト
    └── icon*.png                # アイコンファイル（要作成）
```

## 開発

### サーバーのテスト

```bash
# ヘルスチェック
curl http://localhost:8080/health

# 翻訳テスト
curl -X POST http://localhost:8080/translate \
  -H "Content-Type: application/json" \
  -d '{"text": "Hello world", "from": "English", "to": "Japanese"}'
```

## ライセンスと商用利用について

### このプロジェクトのライセンス

- **このChrome拡張機能**: MIT License
- **plamo-translate CLI**: Apache 2.0 License
- **PLaMoモデル**: PLaMo Community License

### 商用利用する場合

PLaMoモデルは以下の条件で商用利用が可能です：

- **個人または年間売上10億円以下の企業**: 無償で商用利用可能
  - 商用利用時は[PLaMo商用利用登録フォーム](https://docs.google.com/forms/d/e/1FAIpQLSfZAFmlW6mzm-ua5gK-X0NlW9kqT2bIBwbhTSqThoEYUUQr3A/viewform)で用途を送信してください
- **年間売上10億円超の企業**: 別途有償契約が必要です

### 注意事項

このChrome拡張機能はPLaMoモデルを実行するだけで、モデル自体を再配布するものではありません。
ユーザーは別途plamo-translate CLIをインストールする必要があります。

詳細は以下をご確認ください：
- [PLaMo Community License について（日本語）](https://plamo.preferredai.jp/info/plamo-community-license-ja)
- [PLaMo Community License 解説記事](https://tech.preferred.jp/ja/blog/plamo-community-license/)
