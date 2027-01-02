release: 0.2.0
title: mcx-web-ide user manual
about: How to write and run programs for NXP FRDM-MCX boards entirely in the browser.

## What you need {#need}

| What | Which |
|---|---|
| Board | FRDM-MCXA153, FRDM-MCXA156, FRDM-MCXC444, FRDM-MCXN236 or FRDM-MCXN947 |
| USB cable | One that carries data. Cables for charging only do not work |
| Computer and browser | Chrome or Edge on a PC, version 129 or later. Firefox and Safari cannot write to the board |
| Internet | The first build downloads about 22.5 MB. After that, what the browser has kept is used |

- There is nothing to install
- On Linux, USB has to be set up once: [Setting up Linux](https://github.com/teddokano/mcx-web-ide/blob/main/LINUX.md)
- Tried with: Chrome on a Mac (all five boards), and Chrome on Windows 11 and Linux (uploading and the Serial Monitor, with an FRDM-MCXA153). With Edge on Windows, building, uploading and the graph of variables have been tried

> Uploading a sketch replaces the program that is on the board.

## Your first program {#first}

This runs the example that blinks an LED.

1. Open [https://teddokano.github.io/mcx-web-ide/](https://teddokano.github.io/mcx-web-ide/) in Chrome or Edge
2. Choose a view to begin with. If in doubt, take [[view.mode.beginner]]. You can change it at any time

![What you see at first](welcome)

3. Connect the board with the USB cable. With the USB connectors at the top, use the one **on the right, marked “MCU-Link”**
4. Press [[bar.run:b]]
5. In the list that the browser shows, choose “MCU-LINK…” and press “Connect”. The list comes up only the first time that you use the board
6. Then choose the port for the text from the board as well: press [[talk.choose:b]] and choose “MCU-LINK…” once more. This, too, is needed only once for each board

When the green LED blinks and the text from the board appears at the lower right, it works.

![The program is running](running)

Now change the code as the yellow box [[guide.try]] says, and press [[bar.run:b]] again.

- If there is no “MCU-LINK…” in the list, see [When something does not work](#trouble)
- If you have no board yet, [[menu.play]] in the menu gives you one inside the browser

## The screen {#screen}

There are two views, and you can switch between them at any time in the line at the bottom. Both can do the same. They differ in what they show, and in their words.

### For beginners

![The view for beginners](beginner)

1. **[[bar.run:b]]** builds, writes and starts the program in one go. Below it you see the state, and what to do next
2. **The picture of the board** shows where the cable goes, and the LEDs, buttons and pins that the code uses. Press the name of the board to choose another one
3. **The code**: click on a function or a constant, and the line below says what it means
4. **[[bar.menu]]**: saving, sharing, libraries, asking an AI, settings and more
5. **Language and view**. The number at the right is the version of the page

### For experienced users

This view is for those who know the Arduino IDE. The buttons are icons: point at one to see its name.

![The view for experienced users](experienced)

1. **[[bar.verify]]** only builds the sketch. It needs no board
2. **[[bar.run]]** builds and uploads. The round arrow beside it is [[talk.again]]
3. **The board** in use. The green dot says that it is connected
4. **The bar on the left**: [[bar.new]], [[bar.open]], [[bar.save]], [[bar.examples]], [[bar.libraries]], [[bar.search]], [[bar.tidy]] and [[bar.ai]]. At its bottom are the [[bar.prefs]]
5. **The code**. The tabs above it are the files; “+” adds one
6. **The output**: memory used, time taken, and errors
7. **[[bar.monitor]]**: text to and from the board
8. Shows or hides the **[[bar.monitor]]**
9. Shows or hides the **[[watch.heading]]**. The “⌄” beside it arranges the two
10. **The line at the bottom**: cursor, board, core version, build settings, language and view

Drag the edges between the areas to change their sizes. A double-click sets them back.

### Your own view

Choose [[view.mode.custom]] in the line at the bottom to decide for each part whether it is shown, and where.

### The names in the two views

The rest of this manual uses the words of the view for experienced users. A “sketch” is a program, as Arduino calls it.

| Experienced users | Beginners |
|---|---|
| [[bar.run]] | [[bar.run:b]] |
| [[menu.verify]] | [[menu.verify:b]] |
| [[bar.monitor]] | [[bar.monitor:b]] |
| [[menu.examples]] | [[menu.examples:b]] |
| [[menu.save]] | [[menu.save:b]] |
| [[menu.share]] | [[menu.share:b]] |
| [[menu.tidy]] | [[menu.tidy:b]] |
| [[menu.libraries]] | [[menu.libraries:b]] |
| [[menu.settings]] | [[menu.settings:b]] |

## Writing a sketch {#sketch}

### Starting and opening

- [[bar.new]] makes an empty sketch
- [[bar.open]] has the sketches that you have made, examples that need no wiring, and folders on your computer. For [[shelf.openFolder]], choose a folder with an `.ino` of the same name in it, as in the Arduino IDE
- [[bar.examples]] searches the examples of the core and its libraries

### Saving

**What you write is saved in the browser by itself.** It is there the next time, even if you never press a button for it.

If you clear the browser’s data, it goes too. Keep what matters in one of these ways:

- [[menu.save]] (Ctrl/⌘ + S) writes a folder in the form of the Arduino IDE. The core version, the settings and the libraries go into `sketch.yaml`. Set a [[menu.place]], and you are not asked where each time
- [[backup.pack]] (under [[bar.open]]) puts all your sketches into one file. [[backup.unpack]] brings them back

### Finding mistakes

When you stop typing for a moment, the code is compiled in the background, and mistakes are shown in their line. Where the page knows the remedy, one press puts it right.

![A mistake is shown](mistake)

### Help with writing

- [[menu.find]]: Ctrl/⌘ + F
- [[menu.tidy]] puts indents and spaces in order. What the code does stays the same
- Turn lines into comments and back: Ctrl/⌘ + /
- What a word means: in the view for beginners, click on it in the code

## Building and uploading {#build}

- [[bar.verify]] only checks that the sketch can be built
- [[bar.run]] builds, writes, reads back to compare, and starts the program
- [[talk.again]] starts the program on the board from the beginning

The build runs in your browser. Your code is not sent to a server.

### Choosing the board

- Each sketch remembers which board it is for. Press the name of the board to change it
- Connect a new board with [[bar.newBoard]]
- However many boards are connected, only the chosen one is written to
- If only another kind of board is connected, the page tells you what would be replaced

### Size and settings

[[menu.settings]] in the menu has these. Usually you can leave them alone.

| Setting | When to use it |
|---|---|
| [[settings.core.term]] | A sketch works only with an earlier version |
| [[settings.opt.term]] | Take [[settings.opt.os]] when the sketch does not fit |
| [[settings.eeprom.term]] | Only on boards that have the choice. [[settings.eeprom.off]] leaves 16 KB more for the sketch |

The files that were built (`.elf` and others) can be downloaded there too.

### When the program stops

If the program cannot go on, for example after writing beyond the end of an array, the red LED blinks. The page shows the line where it stopped, and why.

## Serial Monitor and plotter {#serial}

This is where the output of `Serial.print()` appears. It connects by itself after an upload.

| Control | What it does |
|---|---|
| [[talk.speed]] | “auto” follows `Serial.begin()` in the sketch |
| [[talk.ending]] | What is put after the text that you send. Usually LF |
| [[talk.stamp]] | Puts the time of arrival before each line |
| [[talk.follow]] | Keeps the last line in sight |
| [[talk.record]] | Lines of numbers as CSV, or all of the text as TXT |
| [[talk.clear]] | Clears what has come in |

To send text to the board, type it into the field at the bottom and press Enter.

### Drawing a graph

[[talk.graph]] draws lines of numbers, up to 8 curves.

```
23.5,40
temp:23.5,hum:40
```

To name the curves, join `name:value` with commas, as in the second line.

![A graph of numbers sent over serial](plotter)

## Watching variables {#variables}

**You can see the variables of the running program without stopping it, and without adding anything to the code.** Press the button with the eye at the upper right, or [[watch.title]] in the menu.

![Variables as a table](table)

- [[watch.more]] adds the lowest and highest values, how often each is read, and the type
- [[watch.quick]] reads a variable as often as possible
- Press the name of an array or a structure to see what is in it

### As a graph

Press [[watch.graph]], and then the names of the variables that you want to see, up to 16.

![Variables as a graph](graph)

- [[watch.apart]] gives each variable its own scale. [[watch.together]] draws them on one
- The width can be 5 seconds to 5 minutes
- [[talk.pause]] holds the graph. [[watch.wipeIt]] drops the lines so far
- The number at the upper right is how often the variables are really read in a second. Faster changes in between do not show

### What can be seen, and what cannot

- Variables outside functions, and those that are `static`. Ordinary variables inside functions cannot be seen
- The program on the board has to be the same as the code in the page. If it is not, press [[bar.run]] first
- **Reading stops while the page is hidden**: when you go to another tab, minimize the window, or the display turns off. The Serial Monitor goes on receiving

## Libraries {#libraries}

Servo, EEPROM, TimerOne, MsTimer2, Wire and SPI come with the core. Use them as they are.

Other libraries are added to each sketch, in [[menu.libraries]]:

- paste an address on GitHub and press Enter, or
- choose a downloaded `.zip` with [[library.zip]]

Searching Arduino’s list of libraries is off on the published page for now (Arduino has been asked). Libraries with precompiled parts (`.a`) and those made only for AVR do not work.

## Sharing, and opening from GitHub {#share}

- [[menu.share]] copies a link that carries the whole sketch. The sketch is not sent to a server. Whoever opens the link gets a copy. Libraries added from a `.zip` are not in it
- Paste a shared link, or an address on GitHub (a repository, folder, `.ino` or gist), into the field under [[bar.open]]. This is in the view for experienced users

A README can have a link that opens a sketch on GitHub:

```
https://teddokano.github.io/mcx-web-ide/#github=<owner>/<repository>/tree/<branch>/<folder>
https://teddokano.github.io/mcx-web-ide/#gist=<number>
```

> Read a sketch from somebody you do not know before you upload it.

## Working with an AI {#ai}

### Asking a chat AI

Press [[bar.ai]] and write what you want to know.

![Asking an AI](ai)

1. [[ai.copy]] puts your question, the code, its errors and the facts of the board into one text. Paste it into the AI that you use
2. Copy the whole answer and paste it into the lower field. Look at the changes, then press [[ai.apply]]. [[ai.undo]] takes them back

The page itself sends nothing to any AI.

### An AI that changes the files itself

You can connect an AI that works on files in a folder, such as Claude Code or GitHub Copilot.

1. Open [[agent.title]] at the bottom of [[bar.ai]], and press [[agent.connect]]
2. Start the AI in that folder, and give it the text from [[agent.copy]] first

What the AI changes comes into the page and is built. Your own changes go into the folder only when you save them.

### Commands for the AI

They work in the connected folder while the page is open. On Windows, use `ide.ps1`. You can use them in a terminal yourself, too.

```
sh .mcx-web-ide/ide build
```

| Command | What it does |
|---|---|
| `status` | What is connected, the result of the build, the line where the program stopped |
| `board` | Lists the boards, and changes the one in use |
| `examples`, `pins` | Looks up example sketches, and what the pins can do |
| `build` | Builds, and shows the errors |
| `upload`, `reset`, `send` | Writes to the board, resets it, sends it text (needs your approval) |
| `serial` | Reads what the board has sent |
| `view` | Arranges the Serial Monitor, variables and graph, and reads the values |
| `help` | All the details |

### Your approval

`upload`, `reset` and `send` work **only on boards that you have allowed in the page**. It asks you when the AI wants to use one. The approval lasts until you close the tab, and you can take it back at any time by unticking [[agent.may]].

### When the AI is on another computer

Within one network, the board and the AI can be on two computers.

1. On the computer with the AI, open this page and download `desk.py` from [[desk.title]] under [[bar.ai]] (it needs Python 3.9 or later)
2. Run `desk.py` with the folder of the sketch. It shows an address and a code
3. Enter them on the computer with the board. The code is needed only the first time

> Nothing of this is encrypted. Use it only in a network that you trust, such as the one at home. It has been tried between a Linux PC and a Mac, and not yet with Windows.

## Colors, fonts and language {#look}

Press [[bar.prefs]] at the lower left, or [[menu.view]] in the menu.

- **Colors**: [[view.theme.light]], [[view.theme.dark]], [[view.theme.warm]], [[view.theme.contrast]] or [[view.theme.auto]]. You can also change single colors and save them under a name
- **Fonts** and their sizes, for the code, the output and the Serial Monitor
- **Language**: English, 日本語 or 简体中文
- **[[menu.window]]** opens the page like an app. Keys that the browser keeps for itself then work too

## Keys {#keys}

On a Mac, use ⌘ in place of Ctrl.

| Key | What it does |
|---|---|
| Ctrl + U, Ctrl + Enter | [[bar.run]] |
| Ctrl + S | [[menu.save]] |
| Ctrl + F | [[menu.find]] |
| Ctrl + / | Comment or uncomment |
| Ctrl + Shift + M | [[bar.monitor]] |
| ⌃T on a Mac, Shift + Alt + F elsewhere | [[menu.tidy]] |

These work in the view for experienced users:

| Key | What it does |
|---|---|
| Ctrl + R | [[bar.verify]] (it no longer reloads the page) |
| Ctrl + O | [[bar.open]] |
| Ctrl + G, Ctrl + Shift + G | Find next, find previous |
| Ctrl + B | Show or hide the bar on the left |
| Ctrl + Shift + I | [[menu.libraries]] |
| Ctrl + Shift + B | [[menu.settings]] |
| Ctrl + , | [[menu.view]] |

## When something does not work {#trouble}

| What happens | What to try |
|---|---|
| There is no “MCU-LINK…” in the list | Is the cable in the connector marked “MCU-Link”? Is it a cable for charging only? |
| Uploading fails | Unplug the cable and plug it in again, close other apps and tabs that use the board, and press the button again |
| No text comes from the board | Have you chosen the port ([[talk.choose]])? Is another app using it? |
| The text is unreadable | Set [[talk.speed]] to “auto”. If that does not help, choose the speed of `Serial.begin()` by hand |
| The variables do not appear | Is the program on the board the same as the code in the page? If not, press [[bar.run]] |
| The variables or the graph stand still | Is the page hidden, or the display off? |
| The board is locked (FRDM-MCXC444) | This can happen when the cable is pulled out during an upload. Press [[guide.eraseAll]] |
| A build in Edge takes tens of seconds | “Enhance your security on the web” is at work. Exempt this site alone, as the page explains, or use Chrome |
| Folders cannot be used | The settings of the browser block them. On a computer of a company or school, follow its rules. Saving in the browser still works |
| Uploading fails on Linux | [Setting up Linux](https://github.com/teddokano/mcx-web-ide/blob/main/LINUX.md) |

If that does not help, open [[report.title]] in the menu. It makes a text with the version, the board and so on, which you can paste into an [issue on GitHub](https://github.com/teddokano/mcx-web-ide/issues). Nothing is sent by itself.

## Your data, and versions {#data}

- Your sketches and settings are in this browser. They do not move to another browser or computer by themselves: use [[backup.pack]] for that
- Your code is never sent out to be built. [[menu.how]] in the menu has the details
- The usual address always has the newest version. Press the number at the right end of the bottom line to read what has changed, or to go back to an earlier version
- This manual is for the newest published version. In its pictures, the board and what it sends are simulated

mcx-web-ide is an independent project, not an official one of NXP or Arduino. Arduino is a trademark of Arduino S.r.l. The source code is on [GitHub](https://github.com/teddokano/mcx-web-ide) (MIT license).
