# ブラウザーの中でのビルド（2026-12-30）

FRDM-MCXA153用のスケッチを、ブラウザーの中のclangとlldでコンパイル・リンクできた。書き込みと実機での動作は [FLASHING.md](FLASHING.md)。

## 再現の手順

要るもの: `python3`、`curl`、`git`、`arduino-cli`、Boards Managerで入れたツール（`arm-none-eabi-gcc` 14.2.1-1.1）、隣の`mcx-arduino-core`。
`brotli`があれば使う（無ければgzip）。Node.jsは要らない。

1. `python3 tools/fetch_toolchain.py` … npmからclangのwasm版を取り、ハッシュを確かめて`web/toolchain/`に置く。
   `bundle.js`は2か所だけ置き換える: 書き込みの速さと、`..`の扱い（下の「分かったこと」）
2. `python3 tools/make_sdk.py` … コア1.0.2をタグから取り出し、gccでビルドして`web/sdk/frdm_mcxa153/1.0.2.pack.gz`を作る。比較用のgccの結果は`build/ref/1.0.2/`。
   ほかの版は`--tag 1.0.1`のように指定する（[CORE_VERSIONS.md](CORE_VERSIONS.md)）
3. `python3 tools/make_probe.py` … 書き込みの部品（`probe-web`）を取り、esbuildでJavaScriptに変換して`web/probe/`に置く
4. `python3 tools/make_format.py` … コードの整形の部品（clang-format）を取り、`web/format/`に置く（[EDITOR.md](EDITOR.md)の「自動整形」）
5. `python3 tools/serve.py` … http://localhost:8153/ を開き、「ビルドだけ」を押す
6. 比較: ブラウザーのコンソールで次を実行してから、`python3 tools/compare.py`（終了コード0なら合格）

```js
const w = new Worker('/builder.js', { type: 'module' });
w.onmessage = async ({ data: r }) => { if (r.type === 'done') for (const [k, v] of Object.entries(r.files)) await fetch('/out/' + k, { method: 'PUT', body: v }); };
w.postMessage({ board: 'frdm_mcxa153', core: '1.0.2', name: 'BlinkSerial', files: { 'BlinkSerial.ino': await (await fetch('/examples/ja/BlinkSerial/BlinkSerial.ino')).text() } });
```

`web/toolchain/`・`web/sdk/`・`web/probe/`・`web/format/`・`build/`はGitに入れない。`make_sdk.py`は、コアのリポジトリの作業ツリーとブランチ、普段のArduinoの環境を変えない
（`git archive`と、使い捨てのデータフォルダーを使う）。

## しくみ

- `web/sketch.js`: `.ino`（複数なら、つなげて）をC++にする（`Arduino.h`と、関数の宣言を足す）
- `web/builder.js`: Workerの中でclangとlldを動かす。`.bin`はELFから自分で作る
- コンパイルとリンクの引数は`make_sdk.py`がgccのビルドの記録から作り、詰め合わせの先頭に入れる。手書きの一覧は無い
- コアはgccでビルドした`.a`・`.o`（デバッグ情報なし）。ヘッダーとnewlib nano・libstdc++・libgccはgccのもの。clangからは`stddef.h`などだけ使う
- 同梱ライブラリ（`EEPROM` `MsTimer2` `Servo` `TimerOne` `WDT` `mcxPinState` `mcxRCServo` `mcxTicker`）も、先にgccでコンパイルして
  詰め合わせに入れる。スケッチが読んだヘッダーをclangに書き出させ（`-MD`）、使ったライブラリだけをリンクする。
  `MCXEthernet`はN947用なので入れていない（`--skip-libraries`）
- 例は`<版>.examples.json.gz`に入る（106本、143KB）。名前が別ボード用のものと、詰め合わせに無いヘッダーを使うものは除く
- パッケージ付属のライブラリ（micro:bitのCortex-M4用、35MB）は読み込まない

## 確かめたこと

環境: MacBook（M1 Pro）、Claudeアプリの内蔵ブラウザー（Chromium 156）、手元のサーバー。

- `microbit-clang-wasm` 21.11.0-alpha.1の中身: ハッシュはnpmの登録値と一致。外部への通信は、同じ場所のwasmとtarの読み込みだけ。
  LLVMはApache-2.0（LLVM例外つき）、JavaScriptはISC
- Cortex-M33・FPUなし・`nodsp`のコードを出せる: ELFの属性がgccと同じ。`short * short + int`は`mla`、floatの掛け算は`__aeabi_fmul`になる
- 時間: 2回目以降は約0.5秒（コンパイル0.47、リンク0.01）。ページを開いて最初は約1.2秒（通信の時間はほぼ0の条件）
- ダウンロード（最初だけ）: brotliで17.8MB、gzipで22.5MB。内訳は、コンパイラーが14.8MB（gzipなら19.4MB）、SDKの詰め合わせが3.0MB
- Lチカ＋シリアル出力（`BlinkSerial`）をgccと比べた結果:

| | gcc | ブラウザー |
|---|---|---|
| `.text` | 40440 | 40388 |
| `.data` / `.bss` | 504 / 3304 | 504 / 3304 |
| `.ARM.exidx` | 8 | 16 |
| `.bin` | 40952 | 40908 |

  ベクターテーブル（91語）は、指しているシンボルが全部同じ。起動時のコピー表も各セクションと合う。シンボルの過不足は無い
- 1.0.2の例のうち、ライブラリを使わない1ファイルのもの84本: 79本がビルドでき、5本は別ボード用でgccでも失敗。成否は84本ともgccと一致。
  `.bin`の大きさの差は-368〜+2328バイト（中央値-12）
- 例の一覧に出る106本（ライブラリを使う30本と、複数ファイルの2本を含む）: 全部ビルドでき、gccでも全部成功。使うライブラリの判定も106本ともarduino-cliと同じ。
  `.bin`の大きさの差は-368〜+4736バイト（中央値-8）。実機で動かしたのは`BlinkSerial`と、`mcxTicker`の`Blink`（ユーザーの確認）だけ
- `.c`と`.cpp`と複数の`.ino`が混ざったスケッチをビルドできる。2つ目以降のファイルのエラーも、そのファイルの行番号で出る
- `.ino`の変換は、arduino-cliと82本を比べて72本が同じ。10本は`#if`のあるスケッチで、宣言の数か位置が違う（下の制限。ビルドの成否は同じ）
- ふつうのChrome（159、同じMac）でもビルドできる。その`.elf`を書いたボードの中身は、内蔵ブラウザーで作った`.bin`と全バイト同じ
- 文法エラーと未定義の関数は、終了コード1と行番号つきのメッセージになる

## まだのこと

- スケッチの中の`src/`フォルダー
- Edge、Windows、遅い回線や非力なPCでの動作と時間。使うメモリーの量
- `.ino`の変換の制限: `#if`で外れた側の関数にも宣言を出す。引数の既定値がある関数とテンプレートには宣言を出さない

公開については [PUBLISHING.md](PUBLISHING.md)。

## ビルドの設定と使用量（2026-12-30）

- 「最適化」（-O2 / -Os）と「EEPROM」（あり / なし）を選べる。コアの`boards.txt`のメニューから作る。スケッチごとに持ち、保存すると`sketch.yaml`の
  `fqbn`に`opt=os,eeprom=off`の形で書く。ほかのメニューの指定は、そのまま残す
- `make_sdk.py`が、組み合わせごとにgccでビルドする。既定と違うファイルだけを`web/sdk/<ボード>/<版>/<設定>.pack.gz`に入れる（最大約128KB）
- フラッシュとRAMの使用量は、`platform.txt`の数え方で出す（arduino-cliと同じ区画）。RAMにはヒープの8KBを含む
- EEPROMなしで`EEPROM.h`を使うと、コアの`#error`で止まる（Arduino IDEと同じ）
- 確かめたこと（コア1.0.2）: 例106本は既定で全部成功。-Os・EEPROMなしでは101本が成功し、残り5本はEEPROMを使う例。
  `tools/compare.py --options os-off`も合格（`.bin`はgccより32バイト小さい）。
  -Osは実機でも問題なし（ユーザーの確認、2026-12-30）。EEPROMなしは実機では未確認

## 番地と行の対応（2027-01-01）

- スケッチのコンパイルだけに`-g`（変数も引くため。2027-01-02までは`-gline-tables-only`）を付けた。止まった番地から行を引くため: [BEGINNER_UI.md](BEGINNER_UI.md)。ライブラリに付けないのは、できたものをブラウザーに残していて、作り直しになるため
- 付けても、ボードに書く`.bin`と使用量は変わらない。例106本を、A153とC444で全部、A156、N236、N947で10本ほどずつ比べ、全バイト同じ。コンパイルの時間の差は1%ほど。`.elf`は約1KB大きくなる
- リンクには`-z dead-reloc-in-nonalloc=.debug_*=0xffffffff`を付けた。リンカが捨てた関数（使わないもの、呼ぶ所に埋め込まれたもの）の行の表は、そのままだと番地0から始まるものとして残る。
  空の関数を呼んで番地0で止まると、関係のない行が出た（A153の実物で見つけた、2027-01-02）。使わない長い関数があると、コアの中の番地でも違う行が出る。付けても`.bin`は変わらない（A153、C444、N947で、例を12〜14本ずつ）

## 分かったこと

- `-specs=nano.specs`のgccは`include/newlib-nano`を最初に読む。`clang_trial/clang_wrapper.py`にはこれが無い。今回は入れた
- `__UINT32_TYPE__`などは、`-U`してから`-D`しないと警告が4つ出る
- このパッケージの`objcopy`は、出力ファイルを書けない（`Function not implemented`）
- このパッケージの`bundle.js`は、書き込むたびに出力全体をコピーし直すので、大きい出力ほど急に遅くなる。
  U8g2のフォント（出力14MB）で58秒。置き換えたあとは、U8g2全体（134ファイル）で9秒
- このパッケージのファイル置き場は、パスの中の`..`を無視する（`a/../b.h`を`a/b.h`として探す）ので、`#include "../b.h"`が見つからなかった。
  スケッチの`src`フォルダーを試していて気づき、1つ上へ進むように置き換えた（2026-12-31）。ライブラリの中の`../`も同じ。
  コアの例106本の`.bin`は、置き換える前と同じ
- gccは`__cxa_pure_virtual`への参照を弱いシンボルで出すが、clangは普通のシンボルで出す。`provide.ld`で0を与えて同じにした
- 波かっこの中で値が狭まる変換は、gccでは警告、clangではエラー。`-Wno-c++11-narrowing`で通す
- alpha.2・alpha.3も出ている（未確認）
