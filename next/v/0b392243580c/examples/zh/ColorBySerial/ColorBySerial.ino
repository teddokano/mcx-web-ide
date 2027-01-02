// 从电脑发送一个字符，改变LED的颜色
// r：红，g：绿，b：蓝，0：熄灭

void setup() {
  pinMode(LEDR, OUTPUT);
  pinMode(LEDG, OUTPUT);
  pinMode(LEDB, OUTPUT);
  show(HIGH, HIGH, HIGH);

  Serial.begin(115200);
  Serial.println("请发送r、g、b或0");
}

void loop() {
  if (Serial.available() == 0) return;  // 还没有收到任何内容

  char c = Serial.read();
  if (c == 'r') show(LOW, HIGH, HIGH);
  if (c == 'g') show(HIGH, LOW, HIGH);
  if (c == 'b') show(HIGH, HIGH, LOW);
  if (c == '0') show(HIGH, HIGH, HIGH);
}

// 设为LOW的颜色会点亮
void show(int red, int green, int blue) {
  digitalWrite(LEDR, red);
  digitalWrite(LEDG, green);
  digitalWrite(LEDB, blue);
}
