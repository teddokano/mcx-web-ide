// The examples for a first try, in their order: what to look at on the board, and what to change next.
// They need nothing but the board. Each sketch is in examples/<name>/

/**
 * look: what there is to see. tries: done(code) tells whether the change has been made, and look is then this
 * one's; code is without comments and strings
 */
export const LESSONS = {
  BlinkSerial: {
    title: 'LEDを点滅させる',
    about: 'まずはここから。光って消えてをくり返す',
    look: 'ボードの左下で、緑のLEDが点滅しています。',
    tries: [
      { say: 'コードの500を2つとも100に変えて、もう一度動かす', done: (code) => !/delay\(500\)/.test(code), look: '点滅の速さが変わりましたか？' },
      { say: 'LED_BUILTINを3つともLEDRに変えて動かす。何色になる？', done: (code) => !/LED_BUILTIN/.test(code), look: '点滅する色が変わりましたか？' },
    ],
    next: 'ButtonLed',
  },
  ButtonLed: {
    title: 'ボタンで光らせる',
    about: '押している間だけ、LEDが光る',
    look: 'ボードの左下のボタン（SW2）を押している間だけ、緑のLEDが光ります。',
    tries: [
      { say: 'SW2を2つともSW3に変えて動かす。押すのは右下のボタン', done: (code) => !/\bSW2\b/.test(code), look: 'ボードの右下のボタン（SW3）を押している間だけ、光ります。' },
    ],
    next: 'TemperatureGraph',
  },
  TemperatureGraph: {
    title: '温度をグラフで見る',
    about: 'ボードのセンサーで測り、パソコンに線で出す',
    look: '図のセンサーの所に指を当てると、グラフの線が動きます。',
    tries: [
      { say: 'delayの200を50に変えて動かす。何が変わる？', done: (code) => !/delay\(200\)/.test(code), look: '測る回数が変わったので、線の流れる速さが変わります。' },
    ],
    next: 'ColorBySerial',
  },
  ColorBySerial: {
    title: '文字でLEDの色を変える',
    about: 'パソコンから1文字送ると、その色に光る',
    look: '下の欄に「r」と書いて送ると、赤く光ります。「g」と「b」も送れます。',
    tries: [
      { say: '「y」で黄色にする。「if (c == \'y\') show(LOW, LOW, HIGH);」の1行を足して動かす', done: (code, text) => /'y'/.test(text), look: '下の欄に「y」と書いて送ると、黄色に光ります。' },
    ],
    next: null,
  },
};

export async function lessonFiles(name) {
  const file = `${name}.ino`;
  const response = await fetch(`./examples/${name}/${file}`);
  if (!response.ok) throw new Error(`お手本を読み込めません（${response.status}）`);
  return { [file]: await response.text() };
}

export const EMPTY = `void setup() {
  // ここは、はじめに1回だけ動く

}

void loop() {
  // ここは、ずっとくり返す

}
`;
