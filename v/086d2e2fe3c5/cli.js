// Commands for an AI on the computer: "sh .mcx-web-ide/ide upload" in the sketch's folder. A page cannot be called
// from outside, so the script (ide, or ide.ps1 on Windows) puts a file into the folder, the page does what it asks for and puts the answer
// beside it. What changes something on the board needs the switch in the page. notes/AI.md
import { pause } from './clock.js';
import { writeFiles } from './files.js';
import { say } from './lang.js';

const CODES = { ok: 0, code: 1, usage: 2, board: 3, notAllowed: 4, noPage: 5, time: 6, person: 7 };
const PLACE = 'cli';
const OLD = 20_000; // ms: whoever has asked before that no longer waits for it
const MOST = 200_000; // letters kept of what the board sends
const GIVEN = 20_000; // and given at once
const PATIENCE = 60_000; // ms to wait for the person's answer: an AI does not wait for ever for a command
const KEPT = 'mcx-web-ide.agentMay'; // in the tab: it stays over a reload, and goes with the tab

const $ = (id) => document.getElementById(id);

/** What has gone wrong, for the AI. kind: of CODES */
export class Trouble extends Error {
  constructor(kind, message) { super(message); this.code = CODES[kind]; }
}

export class Commands {
  #does;
  #shown;
  #root = null; // the folder of the page within the sketch's; null: not connected
  #turn = 0;
  #id = null; // the program's
  #refused = new Set();
  #asked = null; // { place, here } that the person is being asked about
  #allowed = new Set(); // the boards that it may use, each by itself: it can change to another one
  #jobs = []; // the first one is being done
  #seen = new Set();
  #looking = Promise.resolve();
  #heard = '';
  #marks = []; // [where in #heard, when] for each moment at which something has come
  #read = 0; // how much of it has been given already
  log = []; // { at, command, state: 'waits' | 'goes' | 'ok' | 'failed' }

  /**
   * @param {{ build: () => Promise<string>, status: () => Promise<string>, upload: () => Promise<string>, reset: () => Promise<string>,
   *   send: (permit, text: string) => Promise<string>, deaf: () => { why: string, soon: boolean } | null,
   *   examples: (words: string) => Promise<string>, pins: () => Promise<string>, view: (words: string) => Promise<string>, board: (name: string) => Promise<string>, place: () => string, settled: () => Promise<void> }} does
   *   permit, for upload and reset too: asks the person if need be, and throws Trouble; asks: the title of the page is to say so or no more;
   *   place: which board it is; places: all that are plugged in; settled: it is known whether that is plugged in. The others: each gives what to answer, or throws Trouble; deaf: why nothing can be heard from the board, soon: that may change by itself
   * @param {() => void} shown called when the page has something else to show
   */
  constructor(does, shown) {
    this.#does = does;
    this.#shown = shown;
    const answers = (id, answer) => {
      $(id).onclick = () => {
        if (!this.#asked || performance.now() - this.#asked.at < 500) return; // it was meant for what was there before
        answer(this.#asked);
        this.#hide();
        this.#keep();
      };
    };
    answers('allow-no', ({ place }) => this.#refused.add(place));
    answers('allow-this', ({ place }) => this.#allow(place));
    answers('allow-all', ({ here }) => here.forEach((place) => this.#allow(place)));
  }

  get may() { return this.#allowed.has(this.#does.place()); }
  set may(on) {
    const place = this.#does.place();
    if (on) this.#allow(place);
    else this.#allowed.delete(place);
    if (on && this.#asked?.place === place) this.#hide();
    this.#keep();
  }
  /** Whether the person is being asked */
  get asks() { return this.#asked !== null; }

  #allow(place) { this.#allowed.add(place); this.#refused.delete(place); }
  #keep() {
    try { sessionStorage.setItem(KEPT, JSON.stringify({ id: this.#id, boards: [...this.#allowed] })); } catch { /* until the next reload */ }
    this.#shown();
  }
  #hide() {
    this.#asked = null;
    if ($('allow').matches(':popover-open')) $('allow').hidePopover();
    this.#does.asks();
  }

  /** Asks for the board in use, if it has not been allowed yet. Throws Trouble when it may not be used */
  async #permit(job) {
    if (this.may) return;
    const place = this.#does.place();
    const not = (why) => new Trouble('notAllowed', `"${job.command}" has not been done: ${why} Do not look for another way to the board.`);
    const inPage = `"${say('agent.may')}" in the page (in the line above the code)`;
    if (this.#refused.has(place)) throw not(`the person has refused it for this board. If they have changed their mind, they can switch on ${inPage}.`);
    const here = await this.#does.places();
    if (job.stopped) throw not('it has been stopped.');
    // No dialog that takes the keys: somebody may be typing, and the next Enter is not to allow anything
    this.#asked = { place, here, at: performance.now() };
    $('allow-title').textContent = say(`agent.asks.${job.command}`, { board: this.#does.name() });
    $('allow-about').textContent = say(`agent.asksAbout.${job.command}`, { sketch: this.#does.sketch(), text: (job.args[0] ?? '').slice(0, 80) });
    $('allow-all').hidden = here.length < 2;
    $('allow-all').textContent = say('agent.allowAll', { n: here.length });
    if (!$('allow').matches(':popover-open')) $('allow').showPopover();
    this.#does.asks();
    for (const until = performance.now() + PATIENCE; performance.now() < until;) {
      await pause(100);
      if (job.stopped) { this.#hide(); throw not('it has been stopped.'); }
      if (this.#refused.has(place)) throw not('the person has refused it.');
      if (this.#does.place() !== place) { if (this.#asked) this.#hide(); throw not('the board has changed meanwhile. Try again.'); }
      if (this.may) return;
    }
    throw not(`the person has not answered yet. The page asks them whether the AI may use this board. Tell them to answer there, and run the command again after that.`);
  }

  /** @param {FileSystemDirectoryHandle} root @param {string} id of the program: what has been allowed for another one does not count */
  async start(root, id) {
    this.#root = root;
    this.#id = id;
    try {
      const kept = JSON.parse(sessionStorage.getItem(KEPT));
      if (kept?.id === id) this.#allowed = new Set(kept.boards);
      else sessionStorage.removeItem(KEPT);
    } catch { /* none */ }
    const turn = this.#turn;
    try {
      const place = await root.getDirectoryHandle(PLACE, { create: true });
      // What was asked for when nobody was here is not to be done now
      for (const name of await this.#names(place)) {
        const id = /^ask-(.+)$/.exec(name)?.[1];
        const age = Date.now() - await place.getFileHandle(name).then((h) => h.getFile()).then((f) => f.lastModified, () => 0);
        if (turn !== this.#turn) return;
        if (id && age < OLD) { this.#seen.add(id); await this.#answer(root, id, CODES.noPage, 'The page was not connected when you asked. It is now: ask again.'); }
        if (id || age > OLD) await place.removeEntry(name).catch(() => {});
      }
    } catch (error) { console.warn('no commands:', error); }
  }

  /** Not connected any more */
  stop() {
    this.#turn++;
    for (const job of this.#jobs) job.stopped = true;
    this.#jobs = [];
    this.#root = null;
    this.#allowed = new Set();
    this.#refused.clear();
    if (this.#asked) this.#hide();
    this.#seen.clear();
    this.log = [];
  }

  /** Takes away what is in the folder, and what has been allowed */
  static remove(root) {
    sessionStorage.removeItem(KEPT);
    return root.removeEntry(PLACE, { recursive: true }).catch(() => {});
  }

  /** What the board sends */
  hears(text) {
    const now = Date.now();
    if (this.#marks.at(-1)?.[1] !== now) this.#marks.push([this.#heard.length, now]);
    this.#heard += text.replaceAll('\r', '');
    // Not a little with each piece, of which there can be hundreds a second: all that is kept would be copied each time
    if (this.#heard.length <= MOST * 1.2) return;
    const more = this.#heard.length - MOST;
    this.#heard = this.#heard.slice(more);
    this.#read = Math.max(0, this.#read - more);
    const marks = this.#marks.map(([at, when]) => [at - more, when]);
    this.#marks = marks.filter((_, i) => i === marks.length - 1 || marks[i + 1][0] > 0);
  }
  /** It begins anew: what has come before was from another run */
  fresh() { this.#heard = ''; this.#read = 0; this.#marks = []; }

  /** Something may have been asked for */
  look() { return this.#looking = this.#looking.then(() => this.#look()).catch((error) => console.warn('commands:', error)); }

  async #names(place) {
    const names = [];
    for await (const name of place.keys()) names.push(name);
    return names.sort();
  }

  async #look() {
    const [turn, root] = [this.#turn, this.#root];
    if (!root) return;
    const place = await root.getDirectoryHandle(PLACE, { create: true });
    for (const name of await this.#names(place)) {
      const [, kind, id] = /^(ask|stop)-([\w-]+)$/.exec(name) ?? [];
      if (!kind) continue;
      const text = await place.getFileHandle(name).then((h) => h.getFile()).then((f) => f.text()).catch(() => null);
      if (turn !== this.#turn) return;
      if (text === null || !text && kind === 'ask') continue; // it is gone, or not all there yet
      await place.removeEntry(name).catch(() => {}); // by this the script knows that somebody is here
      if (turn !== this.#turn) return;
      if (kind === 'stop') {
        const job = this.#jobs.find((j) => j.id === id);
        if (job) job.stopped = true;
      } else if (!this.#seen.has(id)) {
        this.#seen.add(id);
        const [command, ...args] = text.replace(/\n$/, '').split('\n');
        const entry = { at: Date.now(), command: [command, ...args].join(' ').trim().slice(0, 80), state: 'waits' };
        this.log = [...this.log, entry].slice(-20);
        this.#jobs.push({ id, command, args, entry, turn, root, stopped: false });
        if (this.#jobs.length === 1) this.#go();
      }
    }
  }

  /** One after the other */
  async #go() {
    const { turn } = this.#jobs[0];
    while (turn === this.#turn && this.#jobs.length) {
      const [job] = this.#jobs;
      let [code, text] = [CODES.ok, ''];
      if (!job.stopped) {
        job.entry.state = 'goes';
        this.#shown();
        try { text = await this.#do(job); } catch (error) {
          code = error.code && error instanceof Trouble ? error.code : CODES.board;
          text = error.message;
        }
      }
      job.entry.state = job.stopped || code ? 'failed' : 'ok';
      if (!job.stopped) await this.#answer(job.root, job.id, code, text).catch((error) => console.warn('no answer:', error));
      if (turn !== this.#turn) return;
      this.#jobs.shift();
      this.#shown();
    }
  }

  #answer(root, id, code, text) { return writeFiles(root, { [`${PLACE}/answer-${id}`]: `${code}\n${text}\n` }); }

  async #do(job) {
    const { command, args } = job;
    await this.#does.settled();
    if (command === 'serial') return this.#serial(job);
    if (command === 'board') return this.#does.board(args[0] ?? '');
    if (command === 'examples') return this.#does.examples(args[0] ?? '');
    if (command === 'pins') return this.#does.pins();
    if (command === 'view') return this.#does.view(args[0] ?? '');
    if (command === 'send') return this.#does.send(() => this.#permit(job), args[0] ?? '');
    if (['build', 'status', 'upload', 'reset'].includes(command)) return this.#does[command](() => this.#permit(job));
    throw new Trouble('usage', `The page does not know "${command}".`);
  }

  async #serial(job) {
    const [given, until = '', times = ''] = job.args;
    const seconds = Math.min(60, Math.max(0, Number(given) || 0));
    const since = performance.now();
    let end = since + seconds * 1000;
    let found = 0; // when
    let heard = this.#does.deaf() === null;
    for (;;) {
      const deaf = this.#does.deaf();
      const now = performance.now();
      const fresh = this.#heard.slice(this.#read);
      if (!deaf && !heard) { heard = true; end = now + seconds * 1000; } // after an upload the port has to be found first
      if (deaf && !fresh && !(deaf.soon && now - since < 8000)) throw new Trouble('board', deaf.why);
      const at = until ? fresh.indexOf(until) : -1;
      if (at >= 0) {
        found ||= now;
        const line = fresh.indexOf('\n', at + until.length - 1);
        if (line >= 0 || now - found > 500) return this.#give(line >= 0 ? line + 1 : fresh.length, times);
      }
      if (job.stopped) return '';
      if (deaf ? !deaf.soon || now - since > 8000 : now >= end) break;
      await pause(100);
    }
    const all = this.#give(Infinity, times);
    if (until) throw new Trouble('time', `${all}\n(${JSON.stringify(until)} has not come within ${seconds} s)`);
    if (!all && !seconds) return '(nothing new)';
    if (!all) throw new Trouble('time', `(the board has sent nothing new within ${seconds} s)`);
    const deaf = this.#does.deaf();
    return deaf && seconds ? `${all}\n(This came before. Nothing more comes now: ${deaf.why})` : all; // or it is taken for what the board sends now
  }

  #give(length, times) {
    let text = this.#heard.slice(this.#read, this.#read + length);
    if (times && text) {
      let at = this.#read;
      let mark = 0;
      const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 });
      const last = text.endsWith('\n') ? '\n' : '';
      text = text.slice(0, text.length - last.length).split('\n').map((line) => {
        while (mark + 1 < this.#marks.length && this.#marks[mark + 1][0] <= at) mark++;
        at += line.length + 1;
        return `${clock.format(this.#marks[mark][1])}  ${line}`;
      }).join('\n') + last;
    }
    this.#read = Math.min(this.#heard.length, this.#read + length);
    return (text.length > GIVEN ? `(${text.length - GIVEN} letters before this are left out)\n${text.slice(-GIVEN)}` : text).replace(/\n$/, '');
  }
}

const help = (call) => `usage: ${call} COMMAND

  status                         what is connected, in which browser, what is allowed, what runs on the board. When the program has
                                 stopped ("error: HardFault ..." in what it sends): why, and in which line
  board                          the boards: which are plugged in, which one is used
  board NAME                     use another one, such as N947: for build and all that follows.
                                 Of two of a kind, the one with that number: "N947#1234"
  examples [WORDS]               the example sketches for this board, or those with all of the WORDS
  examples NAME                  the code of that one
  pins                           what each pin of the board can do, and which ones the sketch names
  build                          build the sketch as it is in the folder, and show the errors
  upload                         build it, write it to the board, check it and start it
  reset                          start the program on the board anew
  serial [SECONDS] [--until TEXT] [--times]
                                 what the board has sent since the last "serial" (since its start, after an upload
                                 or a reset), and what it sends in the next SECONDS (5; 0 to 60). With --until
                                 (10 seconds) it ends with the first line that has TEXT in it, among what has not been
                                 read yet. With --times each line begins with the time at which the page got it.
                                 "serial 0" only gives what is there: use it first to have nothing old in the next one
  view                           what the page shows beside the code: the serial monitor, the variables of the running
                                 program, which of them are in the graph, and the values that are seen now
  view KEY=VALUE ...             change that. The rest stays as it is:
                                   serial=open|closed   plot=auto|on|off (the graph of numbers sent by serial)
                                   variables=table|graph|closed   lines=NAME,NAME ... or none (in the graph, 16 at most)
                                   scales=shared|separate   span=5|10|30|60|300 (seconds)
                                   panes=stacked|side   first=serial|variables (above, or on the left)
                                   build=open|folded (what the build says; it opens by itself when something is wrong)
                                   details=on|off   fast=NAME,NAME ... or none (read as often as possible)
                                 Names with brackets need quotation marks: "lines=count,path[0].x,rounds (loop)"
  view save NAME                 keep it in the file NAME.view in the folder of the sketch
  view load NAME                 and have it like that again
  send TEXT                      send TEXT and a line feed (\\n, no \\r) to the board. Whether the board has
                                 understood it: see what it answers, with "serial"
  help                           this

upload, reset and send: the page asks the person once for each board, and the command waits up to a minute for that.
If they have not answered by then, tell them that the page asks, and run it again.

exit code: 0 done   1 the code has errors   2 wrong usage   3 no board, or it failed there   4 not allowed
           5 the page is closed or not connected   6 what was waited for has not come   7 the person has to do something first
`;

/** For macOS and Linux, also Git Bash. The page cannot make it executable, so it is called with sh */
export const SCRIPT = `#!/bin/sh
# Commands for the sketch in the folder above, done by the page (mcx-web-ide) that has it open. The page writes this file
help() {
  cat <<'END'
${help('sh .mcx-web-ide/ide')}END
}
wrong() { echo "$1" >&2; echo 'See: sh .mcx-web-ide/ide help' >&2; exit ${CODES.usage}; }

command=\${1:-help}
[ $# -gt 0 ] && shift
first= second= third=
case $command in
  help|-h|--help) help; exit 0 ;;
  status|build|upload|reset|pins) [ $# -eq 0 ] || wrong "$command takes nothing more" ;;
  examples|view) first="$*" ;;
  board) [ $# -le 1 ] || wrong 'board takes one name'; first=\${1:-} ;;
  send) [ $# -eq 1 ] || wrong 'send takes one text: put it in quotation marks'; first=$1 ;;
  serial)
    while [ $# -gt 0 ]; do
      case $1 in
        --until) [ -n "\${2:-}" ] || wrong '--until needs a text'; second=$2; shift 2 ;;
        --times) third=times; shift ;;
        *[!0-9]*|'') wrong "serial: not a number of seconds: $1" ;;
        *) [ "$1" -le 60 ] || wrong 'serial: 60 seconds at the most'; first=$1; shift ;;
      esac
    done
    [ -n "$first" ] || { [ -n "$second" ] && first=10 || first=5; } ;;
  *) wrong "no such command: $command" ;;
esac
case $first$second in *'
'*) wrong 'the text has to be one line' ;; esac

here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)/${PLACE} || exit ${CODES.noPage}
id=$(date +%s)-$$
taken=
finish() {
  rm -f "$here/new-$id" "$here/ask-$id" "$here/answer-$id"
  # Given up in the middle: the page is not to go on with it
  [ -z "$taken" ] || { echo > "$here/stop-$id"; } 2>/dev/null
}
trap finish EXIT
trap 'exit 130' INT TERM HUP
closed() {
  echo 'The page does not answer: it is closed, or no longer connected with this folder. Ask the person to open the sketch in mcx-web-ide and to press "Connect" there.' >&2
  exit ${CODES.noPage}
}
mkdir -p "$here" && printf '%s\\n' "$command" "$first" "$second" "$third" > "$here/new-$id" && mv "$here/new-$id" "$here/ask-$id" || exit ${CODES.noPage}

since=$(date +%s)
while [ -e "$here/ask-$id" ]; do
  [ $(($(date +%s) - since)) -lt 15 ] || closed
  sleep 0.1
done
taken=yes
while [ ! -s "$here/answer-$id" ]; do
  [ $(($(date +%s) - since)) -lt 300 ] || { echo 'No answer within 5 minutes.' >&2; exit ${CODES.time}; }
  sleep 0.1
done
taken=
code=$(head -n 1 "$here/answer-$id")
tail -n +2 "$here/answer-$id"
exit "$code"
`;

/** How it is called on Windows: so in PowerShell, in cmd and in Git Bash. Scripts from a file are not allowed there without the option, which is for this call only */
export const CALL_ON_WINDOWS = 'powershell -NoProfile -ExecutionPolicy Bypass -File .mcx-web-ide/ide.ps1';

/** The same for the PowerShell 5.1 that Windows comes with. Only ASCII: it takes a file without a mark for one in the old code page */
export const SCRIPT_FOR_WINDOWS = `# Commands for the sketch in the folder above, done by the page (mcx-web-ide) that has it open. The page writes this file
$ErrorActionPreference = 'Stop'
$given = @($args | ForEach-Object { [string]$_ })
$utf8 = New-Object System.Text.UTF8Encoding $false
$lf = [string][char]10

function Show-Help {
  [Console]::Out.Write(@'
${help(CALL_ON_WINDOWS)}
'@)
}
function Stop-Wrong([string]$why) {
  [Console]::Error.WriteLine($why)
  [Console]::Error.WriteLine('See: ${CALL_ON_WINDOWS} help')
  exit ${CODES.usage}
}

$command = 'help'
$rest = @()
if ($given.Count -gt 0) { $command = $given[0] }
if ($given.Count -gt 1) { $rest = @($given[1..($given.Count - 1)]) }
$first = ''
$second = ''
$third = ''
if (@('help', '-h', '--help') -ccontains $command) { Show-Help; exit 0 }
elseif (@('status', 'build', 'upload', 'reset', 'pins') -ccontains $command) {
  if ($rest.Count -ne 0) { Stop-Wrong "$command takes nothing more" }
}
elseif (@('examples', 'view') -ccontains $command) { $first = $rest -join ' ' }
elseif ($command -ceq 'board') {
  if ($rest.Count -gt 1) { Stop-Wrong 'board takes one name' }
  if ($rest.Count -eq 1) { $first = $rest[0] }
}
elseif ($command -ceq 'send') {
  if ($rest.Count -ne 1) { Stop-Wrong 'send takes one text: put it in quotation marks' }
  $first = $rest[0]
}
elseif ($command -ceq 'serial') {
  for ($i = 0; $i -lt $rest.Count; $i++) {
    if ($rest[$i] -ceq '--until') {
      $i++
      if ($i -ge $rest.Count -or $rest[$i] -eq '') { Stop-Wrong '--until needs a text' }
      $second = $rest[$i]
    }
    elseif ($rest[$i] -ceq '--times') { $third = 'times' }
    elseif ($rest[$i] -notmatch '^[0-9]{1,9}$') { Stop-Wrong "serial: not a number of seconds: $($rest[$i])" }
    elseif ([int]$rest[$i] -gt 60) { Stop-Wrong 'serial: 60 seconds at the most' }
    else { $first = $rest[$i] }
  }
  if ($first -eq '') { if ($second -ne '') { $first = '10' } else { $first = '5' } }
}
else { Stop-Wrong "no such command: $command" }
if (($first + $second).Contains($lf)) { Stop-Wrong 'the text has to be one line' }

$here = Join-Path $PSScriptRoot '${PLACE}'
$id = [string][DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + '-' + $PID
$new = Join-Path $here "new-$id"
$ask = Join-Path $here "ask-$id"
$answer = Join-Path $here "answer-$id"
$taken = $false
$code = ${CODES.noPage}
$text = ''
$trouble = ''
$clock = [Diagnostics.Stopwatch]::StartNew()
try {
  [void][IO.Directory]::CreateDirectory($here)
  [IO.File]::WriteAllText($new, $command + $lf + $first + $lf + $second + $lf + $third + $lf, $utf8)
  [IO.File]::Move($new, $ask)
  while ([IO.File]::Exists($ask) -and $clock.Elapsed.TotalSeconds -lt 15) { Start-Sleep -Milliseconds 100 }
  if ([IO.File]::Exists($ask)) {
    $trouble = 'The page does not answer: it is closed, or no longer connected with this folder. Ask the person to open the sketch in mcx-web-ide and to press "Connect" there.'
  }
  else {
    $taken = $true
    $all = ''
    while ($all -eq '' -and $clock.Elapsed.TotalSeconds -lt 300) {
      # The page or a virus scanner may have it open at this moment
      if ([IO.File]::Exists($answer)) { try { $all = [IO.File]::ReadAllText($answer, $utf8) } catch [IO.IOException] { $all = '' } catch [UnauthorizedAccessException] { $all = '' } }
      if ($all -eq '') { Start-Sleep -Milliseconds 100 }
    }
    if ($all -eq '') { $trouble = 'No answer within 5 minutes.'; $code = ${CODES.time} }
    else {
      $taken = $false
      $end = $all.IndexOf($lf)
      $code = [int]$all.Substring(0, $end)
      $text = $all.Substring($end + 1)
    }
  }
}
catch { $trouble = "The folder cannot be used: $($_.Exception.Message)" }
finally {
  foreach ($file in @($new, $ask, $answer)) { try { [IO.File]::Delete($file) } catch { } }
  # Given up in the middle: the page is not to go on with it
  if ($taken) { try { [IO.File]::WriteAllText((Join-Path $here "stop-$id"), $lf, $utf8) } catch { } }
}
# The board and the page send UTF-8, which the code page of the console may not have
$before = $null
try { $before = [Console]::OutputEncoding; [Console]::OutputEncoding = $utf8 } catch { }
if ($text -ne '') { [Console]::Out.Write($text); [Console]::Out.Flush() }
if ($trouble -ne '') { [Console]::Error.WriteLine($trouble) }
if ($null -ne $before) { try { [Console]::OutputEncoding = $before } catch { } }
exit $code
`;
