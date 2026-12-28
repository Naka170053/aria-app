# Aria 今日あといくら

買う前に、明日からの1日予算がわかる家計アプリ。登録不要。記録は端末内だけに保存します。

- `index.html` 画面の枠 / `style.css` 見た目 / `app.js` 操作と画面
- `core.js` 計算とデータ検証（画面に依存しない）
- `sw.js` 通信なしでも開くための仕組み。**公開内容を変えたら `CACHE` の番号を上げる**
- `tests/` 計算のテスト。`node --test "tests/*.test.js"`

感想フォームを出すには、`app.js` の `FEEDBACK_URL` にURLを入れます。

データは `localStorage` の `aria_YYYY-MM-DD` など。v5と同じキーを使います。公開URL（ドメイン）を変えると記録は引き継がれないため、変更前にバックアップが必要です。
