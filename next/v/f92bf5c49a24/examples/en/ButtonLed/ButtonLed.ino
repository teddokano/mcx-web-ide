// The green LED is on while the button SW2 of the board is pressed

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(SW2, INPUT_PULLUP);  // HIGH when it is not pressed, LOW when it is
}

void loop() {
  if (digitalRead(SW2) == LOW) {
    digitalWrite(LED_BUILTIN, LOW);   // on
  } else {
    digitalWrite(LED_BUILTIN, HIGH);  // off
  }
}
