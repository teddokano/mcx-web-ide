// Sends what the temperature sensor of the board (P3T1755) measures, every 0.2 seconds
// See it as a graph, and put a finger near the sensor: the line moves

#include <Wire.h>

const int SENSOR = 0x48;  // the address of the sensor

void setup() {
  Serial.begin(115200);
  Wire1.begin();  // the sensor is on Wire1
}

void loop() {
  Wire1.beginTransmission(SENSOR);
  Wire1.write(0);  // the temperature is in register 0
  Wire1.endTransmission(false);

  if (Wire1.requestFrom(SENSOR, 2) == 2) {
    int high = Wire1.read();
    int low = Wire1.read();
    int16_t raw = (high << 8) | low;
    float celsius = (raw >> 5) * 0.125;  // the upper 11 bits are the temperature, and 1 is 0.125 degrees

    Serial.print("temperature:");
    Serial.println(celsius, 3);
  } else {
    Serial.println("Cannot read the sensor");
  }
  delay(200);
}
