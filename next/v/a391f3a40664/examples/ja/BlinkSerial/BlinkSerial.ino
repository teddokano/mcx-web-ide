// ボードの緑のLEDを点滅させて、その回数をパソコンに送る
// 500を100に変えると、点滅が速くなる

int count = 0;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(LED_BUILTIN, LOW);   // 点灯（このボードのLEDは、LOWで光る）
  delay(500);
  digitalWrite(LED_BUILTIN, HIGH);  // 消灯
  delay(500);

  count++;
  Serial.print(count);
  Serial.println("回 点滅しました");
}
