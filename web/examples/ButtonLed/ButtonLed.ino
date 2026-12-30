// ボードのボタンSW2を押している間だけ、緑のLEDが光る

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(SW2, INPUT_PULLUP);  // 押していないときはHIGH、押すとLOWになる
}

void loop() {
  if (digitalRead(SW2) == LOW) {
    digitalWrite(LED_BUILTIN, LOW);   // 点灯
  } else {
    digitalWrite(LED_BUILTIN, HIGH);  // 消灯
  }
}
