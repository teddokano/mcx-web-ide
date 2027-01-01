// 只在按住开发板的SW2按钮时，绿色LED点亮

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(SW2, INPUT_PULLUP);  // 没按时为HIGH，按住时为LOW
}

void loop() {
  if (digitalRead(SW2) == LOW) {
    digitalWrite(LED_BUILTIN, LOW);   // 点亮
  } else {
    digitalWrite(LED_BUILTIN, HIGH);  // 熄灭
  }
}
