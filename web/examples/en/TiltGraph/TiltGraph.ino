// Sends what the board's acceleration sensor (FXLS8974CF) measures, every 0.1 seconds
// Look at it as a graph, and tilt the board: the lines move

#include <Wire.h>

const int SENSOR = 0x18;  // the sensor's address

void setup() {
  Serial.begin(115200);
  Wire1.begin();  // the sensor is on Wire1

  Wire1.beginTransmission(SENSOR);
  Wire1.write(0x15);  // a 1 in register 0x15 has it start to measure
  Wire1.write(1);
  Wire1.endTransmission();
}

void loop() {
  Wire1.beginTransmission(SENSOR);
  Wire1.write(4);  // x and then y are in the registers from 4 on
  Wire1.endTransmission(false);

  if (Wire1.requestFrom(SENSOR, 4) == 4) {
    float x = readAxis();
    float y = readAxis();

    Serial.print("x:");
    Serial.print(x);
    Serial.print(",y:");
    Serial.println(y);
  } else {
    Serial.println("Cannot read the sensor");
  }
  delay(100);
}

// One direction: 0 when it is level, near 1 or -1 when it is upright
float readAxis() {
  int low = Wire1.read();
  int high = Wire1.read();
  int16_t raw = (high << 12) | (low << 4);  // a number of 12 bits
  return (raw >> 4) / 1024.0;
}
