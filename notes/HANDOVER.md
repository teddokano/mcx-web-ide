# ブラウザーだけで動くIDE（仮称 mcx-web-ide）の引き継ぎメモ（2026-12-30）

続き: ブラウザーの中でのビルドは確認済み。手順と結果は [BROWSER_BUILD.md](BROWSER_BUILD.md)。
編集・ビルド・書き込み・シリアルモニターを1画面にまとめ、A153の実機で動作も確認済み: [FLASHING.md](FLASHING.md)。
色分け・保存・例の一覧: [EDITOR.md](EDITOR.md)。コアの版の切り替え: [CORE_VERSIONS.md](CORE_VERSIONS.md)。
3rd-partyのライブラリ: [LIBRARIES.md](LIBRARIES.md)。
公開（0.1.0を2026-12-31に。https://teddokano.github.io/mcx-web-ide/ ）: [PUBLISHING.md](PUBLISHING.md)。
はじめての人のための画面（いまの`web/index.html`。12月31日に本番の画面にした）: [BEGINNER_UI.md](BEGINNER_UI.md)。
画面の種類の切り替え（はじめての人向け、経験者向け、カスタム）と、フォントと文字の大きさ: [VIEWS.md](VIEWS.md)。
色とテーマ: [THEMES.md](THEMES.md)。日本語、英語、中国語と、言語の足し方: [LANGUAGES.md](LANGUAGES.md)。
使う人に向けた、しくみの解説（メニューの「このページのしくみ」）: `web/how.html`（英語。日本語は`how.ja.html`、中国語は`how.zh.html`）。
A156、N236、N947への対応と、ボードの足し方: [BOARDS.md](BOARDS.md)。
AIとの連携（チャットのAI、パソコンのAI）: [AI.md](AI.md)。
これからの予定と、ユーザーの判断を待つもの: [ROADMAP.md](ROADMAP.md)。人と機械で試す表: [TRIALS.md](TRIALS.md)。
リリース番号と、前のバージョンの残し方: [RELEASES.md](RELEASES.md)。GitHubからのライブラリの追加とスケッチを開く機能、Gistに公開する試作（このMacだけ）: [GITHUB.md](GITHUB.md)。

## ユーザーが決めたこと
- 目標: Arduino IDEと同等の「編集・ビルド・書き込み」を、ローカルへのインストールなしで行う
- サーバーは使わない（費用・監視・安全対策は、いまは無理）。ビルドはブラウザーの中で行う
- GitHubへのサインインに要る中継役も、今はインターネットに置かない（2026-12-31）
- gccとclangの差は気にしない
- mcx-arduino-coreのスコープ外なので、別リポジトリ・別セッションにしたい、という意見（リポジトリの名前と作成は未決定）

## 構成の案
静的なページ: エディター（Monacoの案） → clang + lld（wasm） → probe-web（WebUSB、probe-rsのwasm版） → MCU-Link → ボード。
最初はA153だけ、ライブラリは同梱のものだけ。

## 部品（どちらも、まだ動かしていない）
- コンパイラ: npm `microbit-clang-wasm` 21.11.0-alpha.1（展開後約98MB。llvm.core.wasm 63MB、sysroot 35MB。Cortex-M4用のsysroot。試作版）。
  ダウンロードはユーザーの返事待ち。ほかに pmnmalo/clang-arm（約28MBのtgz、LLVM 22.1.0、ライセンスはNOASSERTION）
- 書き込み: https://github.com/beriberikix/probe-web （MIT/Apache-2.0、probe-rsの改造版、2026-09に開始）。
  作者がFRDM-MCXA153の実機で確認済みと記載。公開ページは手元の.elfも選べる: https://beriberikix.github.io/probe-web/flash/
  PCのChrome・Edge・Operaだけ。Linuxはudevのルールが要る。ほかのボードは[BOARDS.md](BOARDS.md)
- 前例: https://mokxi.com/docs/compile （Arduinoのスケッチをブラウザーのclangとlldでビルドするサービス）

## Macで確かめたこと（A153、1.1.0-devのコア、Apple clang 21 + rustupのrust-lld）
- コアと起動コードはgccでビルドした.a/.oのまま、スケッチとライブラリだけをclangで。ヘッダーとライブラリ（newlib nano・libstdc++・libgcc）はgccのもの
- 例226本: ビルドできた129、clang/lldだけの失敗0、gccでも通らない97（外部ライブラリなし・別ボード用など）
- リンカースクリプトは変更なしでlldに通る。textの差は-52〜+116バイト
- 要る設定: `--target=thumbv8m.main-none-eabi -mfloat-abi=soft -mfpu=none -fshort-enums -U_GNU_SOURCE`、
  `__UINT32_TYPE__`・`__INT32_TYPE__`・`__UINT_LEAST32_TYPE__`・`__INT_LEAST32_TYPE__`をlongに（gccと関数名のマングリングを合わせる。無いと未定義参照になる）
- 最初の60本は、`-U_GNU_SOURCE`と型の設定を足す前に通ったもので、最終の設定では流し直していない
- 大きさ（gzip後）: core.a（デバッグ情報なし）約95KB、コアとA153のヘッダー約500KB。標準ライブラリは別
- 実機では一度も動かしていない。ブラウザーの中でのビルドも未確認

## ファイル
- `clang_wrapper.py`: gccの代わりに呼ばれ、clangとlldに回す（コンパイルの引数はここが正）。`arm-none-eabi-gcc/g++/c++`の名前でリンクし、
  ほかのツールは本物へのリンクにしたフォルダーを `--build-property compiler.path=<フォルダー>/` で渡す。環境変数`WLOG`にログのパス
- `sweep.py` / `sweep2.py`: 例をまとめて流すスクリプト（パスは作業フォルダー前提）

## 次の順番
1. ブラウザー用clangでLチカをビルドする（Cortex-M33を出せるか） 2. probe-webでA153に書いて動かす（スケッチを上書きするので、先に声をかける） 3. 1画面にまとめる
