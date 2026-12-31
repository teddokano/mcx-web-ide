// 让开发板的绿色LED闪烁，并把次数发送到电脑
// 把500改成100，闪烁会变快

int count = 0;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(LED_BUILTIN, LOW);   // 点亮（这块开发板的LED在LOW时点亮）
  delay(500);
  digitalWrite(LED_BUILTIN, HIGH);  // 熄灭
  delay(500);

  count++;
  Serial.print("闪烁次数：");
  Serial.println(count);
}
