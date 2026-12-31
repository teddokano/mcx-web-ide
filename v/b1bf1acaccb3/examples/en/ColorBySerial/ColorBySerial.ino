// Send a letter from the computer to change the colour of the LED
// r: red, g: green, b: blue, 0: off

void setup() {
  pinMode(LEDR, OUTPUT);
  pinMode(LEDG, OUTPUT);
  pinMode(LEDB, OUTPUT);
  show(HIGH, HIGH, HIGH);

  Serial.begin(115200);
  Serial.println("Please send r, g, b or 0");
}

void loop() {
  if (Serial.available() == 0) return;  // nothing has come yet

  char c = Serial.read();
  if (c == 'r') show(LOW, HIGH, HIGH);
  if (c == 'g') show(HIGH, LOW, HIGH);
  if (c == 'b') show(HIGH, HIGH, LOW);
  if (c == '0') show(HIGH, HIGH, HIGH);
}

// The colours that are LOW light up
void show(int red, int green, int blue) {
  digitalWrite(LEDR, red);
  digitalWrite(LEDG, green);
  digitalWrite(LEDB, blue);
}
