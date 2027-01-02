# mcx-web-ide

NXPの**FRDM-MCX**ボード用の、ブラウザーの中だけで動くIDEです。スケッチの編集、ビルド、ボードへの書き込みを、何もインストールせず、ビルド用のサーバーも使わずに行います。ボードのプログラムを作ったことがない人に向けて作っていますが、Arduino IDEに慣れた人向けの画面にも切り替えられます。[mcx-arduino-core](https://github.com/teddokano/mcx-arduino-core)のArduino APIを使います。

English version → [README.md](README.md)

**はじめての人向け**（最初に出る画面）: ボードの図、ボタン1つ、次に試すこと

<p align="center"><img src="img/beginner.ja.jpg" alt="はじめての人向けの画面: 左にコード。右に、コードが使うLEDを示したボードの図、動かすボタン、次に試すこと、ボードからの文字" width="720"></p>

**経験者向け**（Arduino IDEに慣れた人へ）: 検証と書き込み、コンパイラーの出力、プロッター付きのシリアルモニター、動いているプログラムの変数

<p align="center"><img src="img/experienced.ja.jpg" alt="経験者向けの画面: 上と左のバーにアイコンのボタン、中央にコード。下に、加速度センサーのx、y、zをグラフにしたシリアルモニターと、動いているプログラムの変数のグラフ" width="720"></p>

<p align="center"><sub>画面のボードと、届いているデータは、シミュレーションのものです。</sub></p>

**開く → https://teddokano.github.io/mcx-web-ide/** （PCのChromeかEdgeで）

**ユーザーマニュアル → https://teddokano.github.io/mcx-web-ide/manual/index.ja.html**

**使い方の動画 → https://youtu.be/cHG_v6XfYSs** （約20分。[英語版](https://youtu.be/Egl5tCVV8sI)）

**ボードがまだないとき → [MCX Playground](https://teddokano.github.io/mcx-arduino-core/play/?lang=ja)**（ブラウザーの中のボードで、スケッチを試せます）

> **はじめのころのバージョン**（0.2.x）です。おもにMacのChromeで確かめています（[必要なもの](#必要なもの)）。

## できること

- **ボタン1つで動かす**: ビルド、WebUSBでの書き込み、照合、開始までを続けて行います。ビルドは、WebAssemblyにしたclangとlldで約1秒です。コアは、gccでコンパイルしたものを使います。「ボードリセット」で、プログラムを最初から動かせます
- **ボードの図**: ケーブルを挿す所と、コードが使うLED、ボタン、端子を示します
- **間違いの説明**: 書いている間に、その行の下に日本語で出します。多くは、1回押すと直せます
- **止まった行**: 配列の範囲を超えたときなど、ボードのプログラムが途中で止まると、止まった行と理由を出します。コアやライブラリの中で止まったときは、その関数の名前が出ます
- **コードの意味**: 気になる所を押すと、何をするかが出ます
- **お手本と「やってみよう」**: 配線なしで試せる4つと、コアの例があります
- **シリアルモニターとプロッター**: WebSerialで、自動でつながります。プロッターは`23.5,40`や`temp:23.5,hum:40`のような行をグラフにします。届いたものは、表（CSV）か文字のまま（TXT）で保存できます
- **変数を見る**: 動いているプログラムの変数の値を、表か、16本までのグラフで見られます。デバッグ用のプローブで読むので、コードに何も足さず、プログラムも止まりません。5種類のボードすべてで試しました。関数の中の変数は、`static`のものだけ見られます
- **ライブラリ**: コアに同梱のもの。ほかのものは、.zipかGitHubのアドレスから追加します。Arduinoのライブラリマネージャーの一覧からの検索は、公開しているページでは、いまは止めてあります（Arduinoに問い合わせ中）。自分のコンピューターで動かすときは使えます
- **画面の切り替え**: 初めて開いたときに、絵を見て選びます。あとからは、画面のいちばん下の行か、「メニュー → 画面の設定」で変えられます。はじめての人向け（図と案内）、経験者向け（検証と書き込みのボタン、出力、シリアルモニター、変数が並ぶ。シリアルモニターと変数は、左右にも置けます。左のバーに、よく使うものと、いちばん下に設定）、出すものと置き場所を自分で選ぶカスタムの3つです
- **AIに相談**: 質問、コード、エラー、ボードの説明を1つの文章にまとめます。お使いのチャットのAIに貼りつけ、返事を貼り戻すと、変わる所を見てから取り込めます。元にも戻せます。ページからAIには、何も送りません
- **パソコンのAIとの連携**（Claude Code、GitHub Copilotなど）: スケッチのフォルダーをつなぐと、AIが直したファイルを自動で取り込んでビルドします。エラーとボードから届いた文字は、AIが読めるように`.mcx-web-ide`に書き出します。自分の変更がフォルダーに入るのは、保存したときだけです
- **AIのためのコマンド**: つないだフォルダーで、AIは`sh .mcx-web-ide/ide build`のようなコマンド（Windowsでは`ide.ps1`）を使い、ビルド、書き込み、リセット、ボードの文字の読み書き、お手本や端子の確認ができます。実行するのは、開いているこのページです。ボードを動かすコマンドには、ボードごとに一度、人の承認が要ります。画面の「AIにボード操作を許可」で、いつでも止められます。AIが、同じネットワークの別のパソコンにあるときも使えます。そのパソコンで`desk.py`（ページからダウンロード。Python 3.9以降）を動かし、表示されたアドレスとコードをページに入れます
- **コードの整形**: メニューの「コードの形をととのえる」か、ショートカットで、字下げと空白をそろえます
- **ショートカット**: 経験者向けの画面では、Arduino IDEと同じです。Ctrl/⌘+Tなど、ブラウザーが先に取るものは、メニューの「専用のウィンドウで使う」で開いた窓で使えます。ふつうのタブでは、整形はMacが⌃T、ほかはShift+Alt+Fです
- **色と文字**: 明るい、暗い、紙の色、くっきり、パソコンの設定に合わせる、から選べます。ページ、コード、出力、シリアルモニターの色は1つずつ変えられ、名前を付けてテーマとして保存し、リンクで人に渡せます。フォントと文字の大きさも選べます
- **日本語、英語、中国語（簡体字）**: 画面のいちばん下の行か、「メニュー → 言語」で、その場で切り替わります。文は言語ごとのファイルに分けてあり、[ほかの言語も足せます](notes/LANGUAGES.md)
- **設定**: コアのバージョン、最適化、EEPROMなどは、ふだんは隠してあります。必要になったときに案内します
- **保存**: 入力のたびにブラウザーの中に残します。同じスケッチを2つのタブで開いていても、内容はそろいます。作ったものは全部まとめて1つのファイル（.zip）に残せ、そこから戻せます。フォルダーにも保存でき、形はArduino IDEと同じです。いつも使うフォルダーを決めておくと、場所をたずねずにその中へ保存します。コアのバージョン、設定、ライブラリは、arduino-cliと同じ形で`sketch.yaml`に書きます
- **共有リンク**: スケッチをURLの`#`より後ろに入れます。この部分はサーバーに送られません。リンクは、ブラウザーで開くか、「開く」の欄に貼って使います
- **GitHubから開く**: 公開のリポジトリやGistにあるスケッチを、アドレスを貼って開きます。`https://teddokano.github.io/mcx-web-ide/#github=<持ち主>/<リポジトリ>/tree/<ブランチ>/<フォルダー>`と`…/#gist=<番号>`の形で、READMEにリンクを置けます。アドレスを貼る欄は、経験者向けとカスタムの画面にあります
- **うまくいかないとき**: メニューから、まず試すことと、報告に要ること（ページのバージョン、ボード、ブラウザー、出力）をまとめた文章が出ます。コピーして[Issue](https://github.com/teddokano/mcx-web-ide/issues)に貼ってください。自動では何も送りません

## しくみ

```
ブラウザーの中                                                      ボード
  スケッチ（.ino） → C++ → clang → lld → .elf → probe-rs ─ WebUSB ─→ MCU-Link → MCX
                         （どれもWebAssembly）      文字 ← WebSerial ─ MCU-Link ← MCX
```

コンパイラーは、WebAssemblyにしたclangです。コンパイルするのはスケッチだけで、コアは、gccでコンパイルしておいたものを使います。
くわしい解説は、画面の「メニュー → このページのしくみ」にあります（[web/how.ja.html](web/how.ja.html)）。

## 必要なもの

- FRDM-MCXA153、FRDM-MCXA156、FRDM-MCXC444、FRDM-MCXN236、FRDM-MCXN947のどれか。MCU-LinkのUSBポートでつなぎます
- PCのChromeかEdgeの、バージョン129以上。FirefoxとSafariにはWebUSBがありません。Edgeで「Web上のセキュリティを強化する」が働いていると、ビルドに何倍もの時間がかかります（32.5秒が4秒になった例があります）。ページがそのことと、このサイトだけを外す方法を知らせます
- インターネットへの接続。最初のビルドで、約22.5MBを読み込みます。2回目からは、ブラウザーに残したものを使います
- Linuxでは、USBの機器を使うための設定（udevのルール）も要ります（[手順](LINUX.ja.md)）

試したのは、MacのChrome 159（上の5種類のボード）と、Windows 11とLinuxのChrome（どちらもFRDM-MCXA153で、書き込みとシリアルモニター）です。129は、使っている機能から調べた値です。WindowsのEdgeでは、書き込みと変数のグラフまで試しました。試したパソコンでは、Edgeの設定でフォルダーを使えませんでした。ネットワーク越しのコマンドは、ボードをつないだLinux機と、`desk.py`を動かしたMacの間で試しました。Windows機では、どちらの側でもまだ試せていません。

> **書き込むと、ボードに入っているスケッチは上書きされます。**

## 自分のコンピューターで動かす

ページを使うだけなら、この手順は要りません。ページを直したり、自分のコンピューターの中で動かしたりするためのものです。

コンパイラー、コンパイル済みのコア、書き込みの部品は、このリポジトリに入っていません。スクリプトで取得するか、作ります。スクリプトはAppleシリコンのMac用で、`python3`、`git`、`arduino-cli`と、Boards Managerで入れたmcx-arduino-core（その中のgcc）が必要です。

```bash
git clone https://github.com/teddokano/mcx-arduino-core.git
git clone https://github.com/teddokano/mcx-web-ide.git
cd mcx-web-ide
python3 tools/fetch_toolchain.py   # clangとlld。npmから約98MB
python3 tools/make_sdk.py          # gccでコンパイルしたコア
python3 tools/make_sdk.py --board frdm_mcxa156   # frdm_mcxc444、frdm_mcxn236、frdm_mcxn947も同じように
python3 tools/make_probe.py        # 書き込みに使うprobe-web
python3 tools/make_format.py       # コードの整形に使うclang-format
python3 tools/serve.py             # http://localhost:8153/ を開く
```

`python3 tools/make_site.py`で、静的なウェブサーバーに置くファイル一式を`build/site/`に作れます。

## 制限

- 対応しているボードは上の5枚だけです
- コンパイル済みの部品を含むライブラリは使えません
- clangはgccより厳しいところがあり、Arduino IDEではビルドできても、ここではビルドできないライブラリが少しあります

確かめたことと、決めた理由は[notes/](notes/)にあります: [ビルド](notes/BROWSER_BUILD.md)、[書き込み](notes/FLASHING.md)、[画面](notes/BEGINNER_UI.md)、[画面の切り替え](notes/VIEWS.md)、[色](notes/THEMES.md)、[言語](notes/LANGUAGES.md)、[エディター](notes/EDITOR.md)、[ライブラリ](notes/LIBRARIES.md)、[GitHub](notes/GITHUB.md)、[コアのバージョン](notes/CORE_VERSIONS.md)、[AIとの連携](notes/AI.md)、[公開の準備](notes/PUBLISHING.md)、[これからの予定](notes/ROADMAP.md)。

## ライセンス

[MIT](LICENSE)です。スクリプトが取得したり作ったりする部品には、それぞれのライセンスがあります。一覧は[web/licenses.ja.html](web/licenses.ja.html)にあります。主なものは、LLVM（Apache-2.0 with LLVM exceptions）、libgccとlibstdc++（GPLv3とGCC Runtime Library Exception）、newlib、[probe-web](https://github.com/beriberikix/probe-web)とprobe-rs（MITまたはApache-2.0）です。

独立したプロジェクトで、NXPやArduinoの公式のものではありません。ArduinoはArduino S.r.l.の商標です。
