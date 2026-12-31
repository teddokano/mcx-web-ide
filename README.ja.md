# mcx-web-ide

NXPの**FRDM-MCX**ボード用の、ブラウザーの中だけで動くIDEです。スケッチの編集、ビルド、ボードへの書き込みを、何もインストールせず、ビルド用のサーバーも使わずに行います。ボードのプログラムを作ったことがない人に向けて作っていますが、Arduino IDEに慣れた人向けの画面にも切り替えられます。[mcx-arduino-core](https://github.com/teddokano/mcx-arduino-core)のArduino APIを使います。

English version → [README.md](README.md)

<p align="center"><img src="img/screen.jpg" alt="画面: 左にコード。右に、コードが使うLEDを示したボードの図、動かすボタン、次に試すこと、ボードからの文字" width="720"></p>

> **試作です。** まだウェブには公開していません。いまは、[下の手順](#動かし方)で自分のコンピューターの中で動かします。

## できること

- **ボタン1つで動かす**: ビルド、WebUSBでの書き込み、照合、開始までを続けて行います。ビルドは、WebAssemblyにしたclangとlldで約1秒です。コアは、gccでコンパイルしたものを使います
- **ボードの図**: ケーブルを挿す所と、コードが使うLED、ボタン、端子を示します
- **間違いの説明**: 書いている間に、その行の下に日本語で出します。多くは、1回押すと直せます
- **コードの意味**: 気になる所を押すと、何をするかが出ます
- **お手本と「やってみよう」**: 配線なしで試せる4つと、コアの例があります
- **シリアルモニターとプロッター**: WebSerialで、自動でつながります。プロッターは`23.5,40`や`temp:23.5,hum:40`のような行をグラフにします
- **ライブラリ**: コアに同梱のもの。ほかのものは、Arduinoのライブラリマネージャーの一覧、.zip、GitHubのアドレスから追加します
- **画面の切り替え**: 「メニュー → 画面の設定」で選びます。はじめての人向け（図と案内）、経験者向け（検証と書き込みのボタン、出力、シリアルモニターが並ぶ）、出すものと置き場所を自分で選ぶカスタムの3つです
- **AIに相談**: 質問、コード、エラー、ボードの説明を1つの文章にまとめます。お使いのチャットのAIに貼りつけ、返事を貼り戻すと、変わる所を見てから取り込めます。元にも戻せます。ページからAIには、何も送りません
- **パソコンのAIとの連携**（Claude Code、Cursorなど）: スケッチのフォルダーをつなぐと、AIが直したファイルを自動で取り込んでビルドします。エラーとボードから届いた文字は、AIが読めるように`.mcx-web-ide`に書き出します。自分の変更がフォルダーに入るのは、保存したときだけです。ボードへの書き込みも、自分でボタンを押したときだけです
- **コードの整形**: メニューの「コードの形をととのえる」か、ショートカットで、字下げと空白をそろえます
- **ショートカット**: 経験者向けの画面では、Arduino IDEと同じです。Ctrl/⌘+Tなど、ブラウザーが先に取るものは、メニューの「専用のウィンドウで使う」で開いた窓で使えます。ふつうのタブでは、整形はMacが⌃T、ほかはShift+Alt+Fです
- **色と文字**: 明るい、暗い、紙の色、くっきり、パソコンの設定に合わせる、から選べます。ページ、コード、出力、シリアルモニターの色は1つずつ変えられ、フォントと文字の大きさも選べます
- **日本語と英語**: その場で切り替わります。文は言語ごとのファイルに分けてあり、[ほかの言語も足せます](notes/LANGUAGES.md)
- **設定**: コアの版、最適化、EEPROMなどは、ふだんは隠してあります。必要になったときに案内します
- **保存**: 入力のたびにブラウザーの中に残します。フォルダーにも保存でき、形はArduino IDEと同じです。コアの版、設定、ライブラリは、arduino-cliと同じ形で`sketch.yaml`に書きます
- **共有リンク**: スケッチをURLの`#`より後ろに入れます。この部分はサーバーに送られません
- **GitHubから開く**: 公開のリポジトリやGistにあるスケッチを、アドレスを貼って開きます。`…/#github=<持ち主>/<リポジトリ>/tree/<ブランチ>/<フォルダー>`と`…/#gist=<番号>`の形で、READMEにリンクを置けます。アドレスを貼る欄は、経験者向けとカスタムの画面にあります

## 必要なもの

- FRDM-MCXA153、FRDM-MCXA156、FRDM-MCXC444、FRDM-MCXN236、FRDM-MCXN947のどれか。MCU-LinkのUSBポートでつなぎます
- PCのChromeかEdge。FirefoxとSafariにはWebUSBがありません

試したのは、MacのChromeだけです。Edge、Windows、Linux、ほかのボードでは試していません。

> **書き込むと、ボードに入っているスケッチは上書きされます。**

## 動かし方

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

確かめたことと、しくみは[notes/](notes/)にあります: [ビルド](notes/BROWSER_BUILD.md)、[書き込み](notes/FLASHING.md)、[画面](notes/BEGINNER_UI.md)、[画面の切り替え](notes/VIEWS.md)、[色](notes/THEMES.md)、[言語](notes/LANGUAGES.md)、[エディター](notes/EDITOR.md)、[ライブラリ](notes/LIBRARIES.md)、[GitHub](notes/GITHUB.md)、[コアの版](notes/CORE_VERSIONS.md)、[公開の準備](notes/PUBLISHING.md)。

## ライセンス

[MIT](LICENSE)です。スクリプトが取得したり作ったりする部品には、それぞれのライセンスがあります。一覧は[web/licenses.html](web/licenses.html)にあります。主なものは、LLVM（Apache-2.0 with LLVM exceptions）、libgccとlibstdc++（GPLv3とGCC Runtime Library Exception）、newlib、[probe-web](https://github.com/beriberikix/probe-web)とprobe-rs（MITまたはApache-2.0）です。

独立したプロジェクトで、NXPやArduinoの公式のものではありません。ArduinoはArduino S.r.l.の商標です。
