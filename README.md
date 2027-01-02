# mcx-web-ide

An IDE for NXP's **FRDM-MCX** boards that runs entirely in the browser: edit a sketch, build it and
write it to the board, with nothing to install and no build server. It is made for people who have
never programmed a board, and has another view for those who know the Arduino IDE. It uses the
Arduino API of [mcx-arduino-core](https://github.com/teddokano/mcx-arduino-core).

日本語版はこちら → [README.ja.md](README.ja.md)

**For beginners** (what comes up first): the board, one button, and what to try next

<p align="center"><img src="img/beginner.en.jpg" alt="The view for beginners: the code on the left; on the right a drawing of the board with the LED that the code uses, the button that runs it, what to try next, and the text from the board" width="720"></p>

**For those who know the Arduino IDE**: verify and upload, the compiler's output, the serial monitor with its plotter, and the variables of the running program

<p align="center"><img src="img/experienced.en.jpg" alt="The view for experienced users: buttons as icons at the top and in a bar on the left, the code, and below it the serial monitor that draws the x, y and z of an acceleration sensor, next to a graph of the variables of the running program" width="720"></p>

<p align="center"><sub>In these pictures the board and what it sends are simulated.</sub></p>

**Open it → https://teddokano.github.io/mcx-web-ide/** (Chrome or Edge on a PC)

**User manual → https://teddokano.github.io/mcx-web-ide/manual/**

**How to use it, as a video → https://youtu.be/Egl5tCVV8sI** (17 minutes; [in Japanese](https://youtu.be/cHG_v6XfYSs))

**No board yet? → [MCX Playground](https://teddokano.github.io/mcx-arduino-core/play/?lang=en)** (sketches on a board inside the browser)

> **This is an early version** (0.2.x), tried mostly on a Mac with Chrome: see [what you need](#what-you-need).

## What it does

- **One button** builds the sketch, writes it to the board over WebUSB, verifies it and starts it. “Reset Board” starts the program anew.
  clang and lld, compiled to WebAssembly, take about a second; the core itself comes compiled by gcc
- **A drawing of the board** shows where to plug in the cable, and the LEDs, buttons and pins that the code uses
- **Mistakes** are shown under their line as you type, in plain words, and many are put right by a press
- **The line where it stopped**: when the program on the board cannot go on, as after writing beyond the end of an array, the page
  shows the line and the reason. In the core or a library, it gives the name of the function
- **The meaning of the code**: press a place in it to see what it does
- **Examples with something to try next**: four that need no wiring, and the core's own
- **Serial monitor and plotter** over WebSerial, connected by themselves. The plotter draws lines
  such as `23.5,40` or `temp:23.5,hum:40`. What has come in can be saved as a table (CSV) or as text
- **Variables of the running program**, as a table or as a graph of up to 16 of them, read through the debug probe: nothing has to be added
  to the code, and the program goes on. Tried on all five kinds of boards. Variables inside functions can be seen only if they are `static`
- **Libraries**: those that come with the core; others from a .zip or an address on GitHub. The search of Arduino's
  Library Manager is off on the published page for now (Arduino has been asked), and on when you run the page yourself
- **Three views**. The page asks at first which to begin with; later, change it at the bottom of the page or in the menu: for beginners (the drawing, and what to do next), for
  those who know the Arduino IDE (verify and upload buttons, the compiler's output and the serial
  monitor and the variables beside each other or one above the other), and one that you put together yourself. In the second, a bar on the left has the usual
  things to do, and the settings at its bottom
- **Asking an AI**: the page puts your question, the code, its errors and the facts of the board into one text for the chat AI
  that you use. Paste its answer back to see what would change, take it, or undo it. The page itself sends nothing to any AI
- **Working with an AI on your computer** (Claude Code, GitHub Copilot…): connect the folder of the sketch. What the AI changes there
  comes into the page and is built, and the AI finds the errors and the serial output in `.mcx-web-ide`. Your own changes go
  into the folder only when you save them
- **Commands for that AI**: in the connected folder it can run `sh .mcx-web-ide/ide build` and the like (`ide.ps1` on Windows) to build,
  upload, reset, read and send serial text, and look up examples and pins. The open page does the work. What moves the board needs your
  approval once for each board, and you can take it back at any time. The AI may also be on another computer of the same
  network. Run `desk.py` there (the page has it to download; Python 3.9 or later), and enter the address and the code that it shows in the page
- **Auto format**, from the menu or with a key, puts the indents and spaces in order
- **Keys** are those of the Arduino IDE in the view for those who know it. A browser keeps a few, such as Ctrl/⌘+T, for
  its tabs: they work when the page is installed in a window of its own. In a tab, auto format is ⌃T on a Mac and Shift+Alt+F elsewhere
- **Colors, fonts and sizes**: light, dark, paper and high contrast, or as the computer is set. Each color of
  the page, the code, the output and the serial monitor can be changed, saved as a theme with a name, and given to others as a link.
  Fonts can be chosen too
- **English, Japanese and Chinese** (simplified), switched on the spot at the bottom of the page or in the menu. The texts are in a file for each language: [how to add one](notes/LANGUAGES.md) (in Japanese)
- **Settings** such as the core's version, optimisation and EEPROM stay out of sight, and are offered when a sketch needs them
- **Sketches are kept in the browser** as you type, stay the same in two tabs, can all be exported to one file (.zip) and brought back, and can be saved in folders, as the Arduino IDE
  keeps them. Choose a default folder, and new ones go there without asking where. The core's version, the options and the libraries are written to `sketch.yaml`, in the form that arduino-cli uses
- **Links that carry a sketch**: it is in the part after the `#`, which is not sent to the server. Open such a link in the browser, or paste it under “Open”
- **Sketches on GitHub**: paste the address of a public repository, a folder or file in it, or a gist. For a link in your
  README, use `https://teddokano.github.io/mcx-web-ide/#github=<owner>/<repository>/tree/<branch>/<folder>` or `…/#gist=<number>`. The field for the address
  is in the view for those who know the Arduino IDE, and in the custom one
- **When something does not work**, the menu has what to try first, and a text with what a report needs (the page's version, board, browser and
  output) to copy into an [issue](https://github.com/teddokano/mcx-web-ide/issues). Nothing is sent by itself

## How it works

```
your browser                                                        the board
  sketch (.ino) → C++ → clang → lld → .elf → probe-rs  ── WebUSB ──→  MCU-Link → MCX
                          (all WebAssembly)      text  ←─ WebSerial ─  MCU-Link ← MCX
```

The compiler is clang, turned into WebAssembly. Only your sketch is compiled: the core comes compiled by gcc.
The page itself tells it in full, under “Menu → How this page works” ([web/how.html](web/how.html)).

## What you need

- A FRDM-MCXA153, FRDM-MCXA156, FRDM-MCXC444, FRDM-MCXN236 or FRDM-MCXN947, connected by its MCU-Link USB port
- Chrome or Edge on a PC, version 129 or later: Firefox and Safari have no WebUSB. Where “Enhance your security on the web” is at work in Edge, a build takes many times as long (32.5 s instead of 4 s in one case); the page then says so, and how to exempt this site alone
- A connection to the internet. The first build downloads about 22.5 MB; after that, what the browser has kept is used
- On Linux, also the settings that let a browser use a USB device (udev rules): [how to set them](LINUX.md)

Tried on a Mac with Chrome 159 (all five kinds of boards) and with Chrome on Windows 11 and Linux (writing and the serial monitor, with an FRDM-MCXA153). 129 comes from looking up the features that the page uses. With Edge on Windows, building, writing and the graph of variables have been tried; the settings of Edge on that computer blocked the use of folders. The commands over the network have been tried between a Linux PC with the board and a Mac with `desk.py`, not yet with Windows on either side.

> **Writing a sketch replaces the one on the board.**

## Running it yourself

To use the page you need none of this. It is for changing the page, or running it on your own computer.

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

What has been tested, and why things are as they are, is in [notes/](notes/) (in Japanese):
[building](notes/BROWSER_BUILD.md), [writing to the board](notes/FLASHING.md),
[the page](notes/BEGINNER_UI.md), [its views](notes/VIEWS.md), [colors](notes/THEMES.md), [languages](notes/LANGUAGES.md), [the editor](notes/EDITOR.md), [libraries](notes/LIBRARIES.md),
[GitHub](notes/GITHUB.md), [versions of the core](notes/CORE_VERSIONS.md), [working with an AI](notes/AI.md), [publishing](notes/PUBLISHING.md), [what comes next](notes/ROADMAP.md).

## License

[MIT](LICENSE). The parts that the scripts fetch or make have licenses of their own, listed in
[web/licenses.html](web/licenses.html): among them LLVM (Apache-2.0 with LLVM exceptions), libgcc and
libstdc++ (GPLv3 with the GCC Runtime Library Exception), newlib, and
[probe-web](https://github.com/beriberikix/probe-web) with probe-rs (MIT or Apache-2.0).

This is an independent project, not an official one of NXP or Arduino. Arduino is a trademark of
Arduino S.r.l.
