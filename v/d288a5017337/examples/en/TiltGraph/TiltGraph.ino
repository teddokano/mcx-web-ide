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
  Wire1.write(4);  // x, y and z are in the registers from 4 on, in this order
  Wire1.endTransmission(false);

  if (Wire1.requestFrom(SENSOR, 6) == 6) {
    float x = readAxis();
    float y = readAxis();
    float z = readAxis();

    Serial.print("x:");
    Serial.print(x);
    Serial.print(",y:");
    Serial.print(y);
    Serial.print(",z:");
    Serial.println(z);
  } else {
    Serial.println("Cannot read the sensor");
  }
  delay(100);
}

// One direction: the more it is that of gravity, the nearer to 1 or -1. Lying level, x and y are about 0 and z is about 1
float readAxis() {
  int low = Wire1.read();
  int high = Wire1.read();
  int16_t raw = (high << 12) | (low << 4);  // a number of 12 bits
  return (raw >> 4) / 1024.0;
}
