# mcx-web-ide

An IDE for NXP's **FRDM-MCX** boards that runs entirely in the browser: edit a sketch, build it and
write it to the board, with nothing to install and no build server. It is made for people who have
never programmed a board, and has another view for those who know the Arduino IDE. It uses the
Arduino API of [mcx-arduino-core](https://github.com/teddokano/mcx-arduino-core).

日本語版はこちら → [README.ja.md](README.ja.md)

<p align="center"><img src="img/screen.jpg" alt="The page: the code on the left; on the right a drawing of the board with the LED that the code uses, the button that runs it, what to try next, and the text from the board" width="720"></p>

> **This is a prototype.** It is not on the web yet: for now you run it on your own computer, as
> described [below](#running-it).

## What it does

- **One button** builds the sketch, writes it to the board over WebUSB, verifies it and starts it.
  clang and lld, compiled to WebAssembly, take about a second; the core itself comes compiled by gcc
- **A drawing of the board** shows where to plug in the cable, and the LEDs, buttons and pins that the code uses
- **Mistakes** are shown under their line as you type, in plain words, and many are put right by a press
- **The meaning of the code**: press a place in it to see what it does
- **Examples with something to try next**: four that need no wiring, and the core's own
- **Serial monitor and plotter** over WebSerial, connected by themselves. The plotter draws lines
  such as `23.5,40` or `temp:23.5,hum:40`
- **Libraries**: those that come with the core; others from Arduino's Library Manager, a .zip, or an address on GitHub
- **Three views**, chosen in the menu: for beginners (the drawing, and what to do next), for
  those who know the Arduino IDE (verify and upload buttons, the compiler's output and the serial
  monitor side by side), and one that you put together yourself
- **Asking an AI**: the page puts your question, the code, its errors and the facts of the board into one text for the chat AI
  that you use. Paste its answer back to see what would change, take it, or undo it. The page itself sends nothing to any AI
- **Working with an AI on your computer** (Claude Code, Cursor…): connect the folder of the sketch. What the AI changes there
  comes into the page and is built, and the AI finds the errors and the serial output in `.mcx-web-ide`. Your own changes go
  into the folder only when you save them, and only you write to the board
- **Auto format**, from the menu or with a key, puts the indents and spaces in order
- **Keys** are those of the Arduino IDE in the view for those who know it. A browser keeps a few, such as Ctrl/⌘+T, for
  its tabs: they work when the page is installed in a window of its own. In a tab, auto format is ⌃T on a Mac and Shift+Alt+F elsewhere
- **Colours, fonts and sizes**: light, dark, paper and high contrast, or as the computer is set. Each colour of
  the page, the code, the output and the serial monitor can be changed, and so can their fonts
- **English and Japanese**, switched on the spot. The texts are in a file for each language: [how to add one](notes/LANGUAGES.md) (in Japanese)
- **Settings** such as the core's version, optimisation and EEPROM stay out of sight, and are offered when a sketch needs them
- **Sketches are kept in the browser** as you type, and can be saved in folders, as the Arduino IDE
  keeps them. The core's version, the options and the libraries are written to `sketch.yaml`, in the form that arduino-cli uses
- **Links that carry a sketch**: it is in the part after the `#`, which is not sent to the server
- **Sketches on GitHub**: paste the address of a public repository, a folder or file in it, or a gist. For a link in your
  README, use `…/#github=<owner>/<repository>/tree/<branch>/<folder>` or `…/#gist=<number>`. The field for the address
  is in the view for those who know the Arduino IDE, and in the custom one

## What you need

- A FRDM-MCXA153, FRDM-MCXA156, FRDM-MCXC444, FRDM-MCXN236 or FRDM-MCXN947, connected by its MCU-Link USB port
- Chrome or Edge on a PC: Firefox and Safari have no WebUSB

Tried on a Mac with Chrome only. Edge, Windows and Linux have not been tried, nor have other boards.

> **Writing a sketch replaces the one on the board.**

## Running it

The compiler, the compiled core and the part that writes to the board are not in this repository:
scripts fetch or make them. They are made for a Mac with Apple silicon, and need `python3`, `git`,
`arduino-cli`, and mcx-arduino-core installed with the Boards Manager (for its gcc).

```bash
git clone https://github.com/teddokano/mcx-arduino-core.git
git clone https://github.com/teddokano/mcx-web-ide.git
cd mcx-web-ide
python3 tools/fetch_toolchain.py   # clang and lld, about 98 MB, from npm
python3 tools/make_sdk.py          # the core, compiled by gcc
python3 tools/make_sdk.py --board frdm_mcxa156   # and so for frdm_mcxc444, frdm_mcxn236 and frdm_mcxn947
python3 tools/make_probe.py        # probe-web, which writes to the board
python3 tools/make_format.py       # clang-format, which puts the code in order
python3 tools/serve.py             # then open http://localhost:8153/
```

`python3 tools/make_site.py` makes the files for a static web host, in `build/site/`.

## Limits

- Only the five boards above
- Libraries with precompiled parts cannot be used
- clang is stricter than gcc in places, so a few libraries that build in the Arduino IDE do not build here

What has been tested, and how it works, is in [notes/](notes/) (in Japanese):
[building](notes/BROWSER_BUILD.md), [writing to the board](notes/FLASHING.md),
[the page](notes/BEGINNER_UI.md), [its views](notes/VIEWS.md), [colours](notes/THEMES.md), [languages](notes/LANGUAGES.md), [the editor](notes/EDITOR.md), [libraries](notes/LIBRARIES.md),
[GitHub](notes/GITHUB.md), [versions of the core](notes/CORE_VERSIONS.md), [publishing](notes/PUBLISHING.md).

## License

[MIT](LICENSE). The parts that the scripts fetch or make have licenses of their own, listed in
[web/licenses.en.html](web/licenses.en.html): among them LLVM (Apache-2.0 with LLVM exceptions), libgcc and
libstdc++ (GPLv3 with the GCC Runtime Library Exception), newlib, and
[probe-web](https://github.com/beriberikix/probe-web) with probe-rs (MIT or Apache-2.0).

This is an independent project, not an official one of NXP or Arduino. Arduino is a trademark of
Arduino S.r.l.
