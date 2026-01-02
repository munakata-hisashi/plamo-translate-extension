# Chrome拡張のデバッグ手順

## 1. Service Worker (background.js) のログ確認

1. `chrome://extensions/` を開く
2. **PLaMo Translate** の「詳細」をクリック
3. 「サービスワーカー」の横にある **「service worker」** のリンクをクリック
4. DevToolsのConsoleタブでエラーを確認

## 2. Content Script (content.js) のログ確認

1. 翻訳を試すWebページ（例：google.com）を開く
2. ページ上で右クリック → 「検証」（Inspect）
3. DevToolsのConsoleタブを開く
4. テキストを選択して翻訳メニューを実行
5. コンソールにエラーメッセージがないか確認

## 3. よくあるエラー

- `Cannot access contents of url "chrome://..."` → chrome:// ページでは動作しません
- `Uncaught TypeError` → JavaScriptのエラー
- メッセージが表示されない → content scriptが読み込まれていない

## 4. 確認すべきポイント

- [ ] 拡張機能が有効になっている
- [ ] サーバーが起動している (http://localhost:8080/health)
- [ ] chrome:// ページ以外でテストしている
- [ ] ページをリロードした（拡張機能を読み込んだ後）
