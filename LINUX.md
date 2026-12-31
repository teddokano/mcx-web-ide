# Setting up Linux

日本語版はこちら → [LINUX.ja.md](LINUX.ja.md)

On Linux, you let an ordinary user use the board's USB, once.

> These steps **have not been tried on Linux yet**. If something does not work, please tell us in an [issue](https://github.com/teddokano/mcx-web-ide/issues).

## 1. The browser

Google Chrome from its `.deb` or `.rpm` package (version 129 or later) is recommended. A snap or flatpak Chromium may not reach USB even after the settings below.

## 2. Make the rules file

```bash
sudo tee /etc/udev/rules.d/60-mcx-web-ide.rules > /dev/null <<'EOF'
SUBSYSTEM=="usb", ATTRS{idVendor}=="1fc9", ATTRS{idProduct}=="0143", TAG+="uaccess", ENV{ID_MM_DEVICE_IGNORE}="1"
SUBSYSTEM=="tty", ATTRS{idVendor}=="1fc9", ATTRS{idProduct}=="0143", TAG+="uaccess", ENV{ID_MM_DEVICE_IGNORE}="1"
EOF
```

- `1fc9:0143` is the number of the MCU-Link on the board
- `uaccess` lets the person who is logged in at the screen use it
- `ID_MM_DEVICE_IGNORE` keeps the software for modems (ModemManager) off the port

## 3. Load the rules

```bash
sudo udevadm control --reload-rules
```

```bash
sudo udevadm trigger
```

Then unplug the board's USB cable and plug it in again.

## 4. Check

```bash
lsusb -d 1fc9:0143
```

One line means that the board is seen.

```bash
ls -l /dev/ttyACM*
```

A `+` at the end of the permissions (`crw-rw----+`) means that the rules are in effect.
Then open https://teddokano.github.io/mcx-web-ide/ in Chrome and press “Run on the board”.

## If it does not work

| What happens | What to look at |
|---|---|
| Nothing from `lsusb` | Is the cable in the MCU-Link USB port? Is it a cable for charging only? |
| The board is in the list, but writing fails | What is in the rules file. Did you plug the cable in again? |
| Writing works, but no text comes from the board | Is other software using the port? Try the setting below |

If no text comes, add yourself to the group of the serial ports, then log out and in again.

```bash
sudo usermod -aG dialout "$USER"
```

On Arch and its relatives the group is `uucp` instead of `dialout`.
