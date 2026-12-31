# Linuxでの設定

English version → [LINUX.md](LINUX.md)

Linuxでは、ふつうのユーザーにボードのUSBを使わせる設定を、1回だけします。

> この手順は、**Linuxではまだ試していません**。うまくいかない所があれば、[Issue](https://github.com/teddokano/mcx-web-ide/issues)で教えてください。

## 1. ブラウザー

Google Chromeの`.deb`版か`.rpm`版（バージョン129以上）がおすすめです。snapやflatpakのChromiumは、下の設定をしてもUSBが使えないことがあります。

## 2. 設定ファイルを作る

```bash
sudo tee /etc/udev/rules.d/60-mcx-web-ide.rules > /dev/null <<'EOF'
SUBSYSTEM=="usb", ATTRS{idVendor}=="1fc9", ATTRS{idProduct}=="0143", TAG+="uaccess", ENV{ID_MM_DEVICE_IGNORE}="1"
SUBSYSTEM=="tty", ATTRS{idVendor}=="1fc9", ATTRS{idProduct}=="0143", TAG+="uaccess", ENV{ID_MM_DEVICE_IGNORE}="1"
EOF
```

- `1fc9:0143`は、ボードに載っているMCU-Linkの番号です
- `uaccess`は、その画面でログインしている人に使用を許します
- `ID_MM_DEVICE_IGNORE`は、モデム用のソフト（ModemManager）がポートをつかむのを防ぎます

## 3. 設定を読み込む

```bash
sudo udevadm control --reload-rules
```

```bash
sudo udevadm trigger
```

そのあと、ボードのUSBケーブルを抜いて、挿し直します。

## 4. 確かめる

```bash
lsusb -d 1fc9:0143
```

1行出れば、ボードは見えています。

```bash
ls -l /dev/ttyACM*
```

権限の欄の終わりに`+`が付いていれば（`crw-rw----+`）、設定が効いています。
そのあとChromeで https://teddokano.github.io/mcx-web-ide/ を開き、「ボードで動かす」を押します。

## うまくいかないとき

| 症状 | 見る所 |
|---|---|
| `lsusb`に出ない | MCU-LinkのUSB端子に挿しているか。充電専用のケーブルではないか |
| 一覧には出るが、書き込めない | 設定ファイルの中身。ケーブルを挿し直したか |
| 書き込めるが、ボードからの文字が届かない | ほかのソフトがポートを使っていないか。下の設定も試す |

文字が届かないときは、自分をシリアルポートのグループに足して、ログインし直します。

```bash
sudo usermod -aG dialout "$USER"
```

Arch系では、`dialout`の代わりに`uucp`です。
