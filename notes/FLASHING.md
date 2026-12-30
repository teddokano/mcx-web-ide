# ブラウザーからの書き込みと実機での動作（2026-12-30）

ブラウザーで作った`.elf`を、ChromeからWebUSBでFRDM-MCXA153に書き、動くことを確かめた。
最初の試験では、`probe-web`（0.7.0、MIT/Apache-2.0）の作者の公開ページを使った。そのあと自分のページに組み込んだ（下の「1画面にまとめたページ」）。

## 公開ページでの手順（最初の試験）

1. [BROWSER_BUILD.md](BROWSER_BUILD.md) のページをChromeで開き、ビルドして`.elf`をダウンロードする
2. 次のURLをChromeで開く（見本の設定を外したもの。理由は下）

```
https://beriberikix.github.io/probe-web/flash/?manifest=data%3Aapplication%2Fjson%2C%7B%22name%22%3A%22mcx-web-ide%22%2C%22chip%22%3A%22MCXA153%22%2C%22protocol%22%3A%22Swd%22%2C%22images%22%3A%5B%5D%2C%22options%22%3A%7B%22verify%22%3Atrue%7D%7D
```

3. Connect → Authorize device…（MCU-LINKを選ぶ） → Attach → `.elf`を選ぶ（formatが`elf`になる） → Flash
4. ボードのRESETを押す。`probe-web`のタブを閉じる（開いている間は、ほかの道具がボードを使えない）

この手順とリンクは、画面の「ほかの方法で書き込む」にもある。チップ全体の消去や照合だけなど、汎用の書き込みに使える。
作者のページをそのまま開くだけなので、向こうの変更で動かなくなることがある。

## 確かめたこと

環境: MacBook（M1 Pro）、Chrome 159、MCU-LinkのファームウェアはCMSIS-DAP V3.167。

- フラッシュを公式の`probe-rs` 0.32.0で読み出すと、`BlinkSerial.ino.bin`（40908バイト）と全部同じ
- 消えたのは書いた範囲の8KBセクターだけ（`0x0`〜`0xA000`）。その上は、EEPROMの領域も含めて書く前と同じ
- LEDが点滅する（ユーザーが目で確認）。`LED on/off, count, seconds`が0.5秒ごとに届き、約98秒・198行で抜けも化けも無い
  （`tools/serial_log.py`）。`String`でない文字列、整数、float（小数3桁）、`millis()`、`delay()`が動いている

## 分かったこと

- **公開ページをそのまま開いて`.elf`を選んではいけない。** 見本の設定（形式`bin`、番地`0x1F000`）が残り、EEPROMの領域に`.elf`の生データを書こうとする
  （ソースを読んで見つけた。試してはいない）
- **書いたあとRESETが要る。** 公開ページのFlashは書くだけで、`session.boot()`を呼ばない。自分のページでは、
  `const b = await session.flash(…); await session.boot(b);` として自動で動き出すようにした
- `probe-rs`での読み出しのあとも、スケッチは動き続ける

## まだのこと

- Edge、Windows、Linux。ほかのボード。`mcxTicker`（同梱）と`Waveshare_TFT_Touch`（追加）以外のライブラリの実機での動作

## 1画面にまとめたページ

`python3 tools/make_probe.py`のあと、`python3 tools/serve.py`で http://localhost:8153/ を開く。
「ビルドして書き込む」で、ビルド・書き込み・照合・起動まで行う。シリアルモニターも同じ画面にある。

- `web/flash.js`: 書き込み。`@probe-web/client` 0.7.0を使う。書く範囲のセクターだけを消し、書いたあと`session.boot()`で起動し、ボードを放す
- `web/serial.js`: シリアルモニター（WebSerial、部品なし）
- MCU-Linkが名乗るボード名に`MCXA153`が無ければ、書き込まずに止める
- 書き込みの部品のダウンロードは、brotliで約2.5MB（書き込むときだけ）
- esbuild（0.28.2、MIT）は開発するときだけ使う。`build/esbuild`に置く

ボードなしで確かめたこと（最初の版。偽のボードを使う入り口は、そのあと外した）: 偽のボード（`probe-web`付属）でA153への接続まで。ボードの選択、別のボードの拒否、キャンセル、
シリアルの受信・送信・エラーからの復帰・切断は、ブラウザーの機能を差し替えて確かめた。
偽のボードは書き込みに対応していない（止まる）ので、書き込みと起動は実機でしか確かめられない。

実機で確かめたこと（Chrome 159、2026-12-30）:

- ユーザーの確認: `delay`を100にして「ビルドして書き込む」→ RESETなしで速い点滅、シリアルモニターで受信、
  接続したまま500に戻して書き込み → 遅い点滅に変わり受信も続く、という手順で「動いた」
- 読み出しての確認: フラッシュは`delay(500)`の版と全バイト同じ。`0xA000`から上は最初の控えと同じ（EEPROMの領域も）。
  RAMの`count`から逆算した起動時刻は14:01:30で、1回目の書き込み（14:01:18に開始）よりあと。書き込みのあとに動き出したことと合う
- 書き込みにかかった時間は記録していない（画面には出る）
