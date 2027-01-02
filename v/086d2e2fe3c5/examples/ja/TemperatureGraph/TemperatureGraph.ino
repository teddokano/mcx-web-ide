// ボードの温度センサー（P3T1755）の値を、0.2秒ごとに送る
// グラフで見て、センサーに指を近づけると、線が動く

#include <Wire.h>

const int SENSOR = 0x48;  // センサーのアドレス

void setup() {
  Serial.begin(115200);
  Wire1.begin();  // センサーはWire1につながっている
}

void loop() {
  Wire1.beginTransmission(SENSOR);
  Wire1.write(0);  // 0番のレジスターに温度が入っている
  Wire1.endTransmission(false);

  if (Wire1.requestFrom(SENSOR, 2) == 2) {
    int high = Wire1.read();
    int low = Wire1.read();
    int16_t raw = (high << 8) | low;
    float celsius = (raw >> 5) * 0.125;  // 上の11ビットが温度で、1が0.125度

    Serial.print("temperature:");
    Serial.println(celsius, 3);
  } else {
    Serial.println("センサーを読めません");
  }
  delay(200);
}
