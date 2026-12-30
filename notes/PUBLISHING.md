# 公開の準備（2026-12-30）

リポジトリは公開した（2026-12-30、ユーザーの決定）。ページ（GitHub Pages）はまだ公開していない。公開用の一式を作るところまでできている。

## 作り方と試し方

1. 部品をそろえる（[BROWSER_BUILD.md](BROWSER_BUILD.md)、[CORE_VERSIONS.md](CORE_VERSIONS.md)、`tools/make_probe.py`）
2. `python3 tools/make_site.py` … `build/site/mcx-web-ide/`に一式を作る（70ファイル、41.9MB、いちばん大きいファイルは19.4MB。前の画面の`classic.*`は入れない）
3. `python3 tools/serve.py 8154 build/site` … http://localhost:8154/mcx-web-ide/ で、公開先と同じ下の階層に置いた形を試す

- `index.html`以外は、中身から作った名前のフォルダー（`v/…/`）に入る。更新の途中で、古いファイルと新しいファイルが混ざらない
- コンパイラーは`.gz`で置き、ページの中で展開する。置き場所の圧縮の設定に左右されない。最初のビルドで22.5MBを読み込む
- コンパイラーとコアの部品は、中身のハッシュを名前にしてブラウザー（Cache API）に残す。2回目からは読み込まない。サイトを更新しても、変わらない部品は取り直さない
- 手元で開く`web/`は、これまでどおり圧縮も保存もしない（`web/config.js`の`ASSETS`が`null`）

## 置き場所

WebUSBとWebSerialは、HTTPSかlocalhostでしか動かない。特別なHTTPヘッダーは要らないので、静的な置き場所ならどこでもよい。
GitHub Pagesを使う場合、公式の制限は、サイト1GB、1か月100GB（目安）。初めての人が1人22.5MBとすると、月に約4000人。

決定: GitHub Pagesを、このリポジトリから出す。アドレスは https://teddokano.github.io/mcx-web-ide/ になる。
部品はGitに入れていないので、`tools/make_site.py`が作った一式を、`main`とは別のブランチに置く形になる。

## ライセンス

`web/licenses.html`（メニューの「このページの部品とライセンス」からリンク）に、部品、ライセンス、ソースの場所を書いた。全文は`tools/make_sdk.py`などが部品と一緒に置く。
法律の専門家の確認は受けていない。

- libgcc・libstdc++（GPLv3＋GCC Runtime Library Exception 3.1）: `libgcc.a`そのものを配るので、GPLv3の条件に従う。
  第6条dは、ソースが第三者のサーバーにあってもよいとし、場所をはっきり示すことと、必要な間は手に入るようにしておく責任を求めている。
  Armのソース（約311MB）へのリンクを載せた。リンクが切れたら、自分で置く必要がある
- 作ったスケッチ: 例外条項は「GCCに基づくものを使わないコンパイル」も認めているので、clangでコンパイルしたスケッチも対象になる
- probe-webのwasmに入っているRustのライブラリ（多めに数えて222個。ほとんどがMIT/Apache-2.0）: 著作権表示を`web/probe-licenses.txt`にまとめた。[RUST_CRATES.md](RUST_CRATES.md)
- このリポジトリ自身: MIT（コアと同じ。ユーザーの決定）。`LICENSE`

## Arduinoの配布サーバー（`downloads.arduino.cc`）

結論: 公開したページから使ってよいかは、規約からは決められない。**公開版では既定で切った。**

- 規約（https://www.arduino.cc/en/terms-conditions、2026-12-30に確認）の8.4は、Platformの内容をほかのウェブサイトで使うことと、
  ほかのサーバーへ写すことを、書面の許可なしには認めていない。オープンソースのライセンスで得たものは除く
- ライブラリの一覧（`library_index.json`）がPlatformの内容に当たるかは書かれていない。サーバーは、ほかのサイトからの読み込みを技術的には許している（CORSが`*`）。
  一覧の元の登録リスト（arduino/library-registry）はCC0だが、一覧そのもののライセンスの記載は見つからなかった
- 切ると、ライブラリの追加は`.zip`だけになる。`sketch.yaml`や共有リンクに名前のあるライブラリは、取得できないと表示する
- 許可が得られたら`python3 tools/make_site.py --library-list`で入れる
- 画面の名前に「Arduino」は入れず、公式のものではないことをメニューの下に書いた

## 公開する前に決めること・試すこと

1. このリポジトリのライセンス → 決定（MIT）
2. Arduinoへの問い合わせをするか、一覧なしで公開するか
3. 置き場所 → 決定（上）
4. Rustのライブラリの著作権表示 → 済み
5. ユーザーのリスト（2026-12-30）: 選択で文字が消える不具合、エディターの拡大、書き込みとシリアルモニターの高さ、初心者向けの画面 → 作り、本番の画面にした（[BEGINNER_UI.md](BEGINNER_UI.md)）。ふだんのChromeと実機で「動きました」との報告（2026-12-31）
6. Windows、Edge、Linux、遅い回線、メモリーの少ないPCでの確認。HTTPSの置き場所からの、実機への書き込み
