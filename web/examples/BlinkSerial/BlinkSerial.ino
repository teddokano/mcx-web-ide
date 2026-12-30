// Blinks the on-board LED and reports each change on the serial port
unsigned long count = 0;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  report("on");
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  report("off");
  delay(500);
}

void report(const char *state) {
  Serial.print("LED ");
  Serial.print(state);
  Serial.print(", count = ");
  Serial.print(count++);
  Serial.print(", seconds = ");
  Serial.println(millis() / 1000.0f, 3);
}
