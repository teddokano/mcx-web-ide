// パソコンから文字を送って、LEDの色を変える
// r: 赤、g: 緑、b: 青、0: 消灯

void setup() {
  pinMode(LEDR, OUTPUT);
  pinMode(LEDG, OUTPUT);
  pinMode(LEDB, OUTPUT);
  show(HIGH, HIGH, HIGH);

  Serial.begin(115200);
  Serial.println("r、g、b、0のどれかを送ってください");
}

void loop() {
  if (Serial.available() == 0) return;  // まだ何も届いていない

  char c = Serial.read();
  if (c == 'r') show(LOW, HIGH, HIGH);
  if (c == 'g') show(HIGH, LOW, HIGH);
  if (c == 'b') show(HIGH, HIGH, LOW);
  if (c == '0') show(HIGH, HIGH, HIGH);
}

// LOWにした色が光る
void show(int red, int green, int blue) {
  digitalWrite(LEDR, red);
  digitalWrite(LEDG, green);
  digitalWrite(LEDB, blue);
}
