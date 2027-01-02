// Blinks the green LED of the board, and sends the count to the computer
// Change the 500s to 100, and it blinks faster

int count = 0;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(LED_BUILTIN, LOW);   // on (the LEDs of this board light up with LOW)
  delay(500);
  digitalWrite(LED_BUILTIN, HIGH);  // off
  delay(500);

  count++;
  Serial.print("Blink number ");
  Serial.println(count);
}
