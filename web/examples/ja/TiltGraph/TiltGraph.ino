// ボードの加速度センサー（FXLS8974CF）の値を、0.1秒ごとに送る
// グラフで見て、ボードを傾けると、線が動く

#include <Wire.h>

const int SENSOR = 0x18;  // センサーのアドレス

void setup() {
  Serial.begin(115200);
  Wire1.begin();  // センサーはWire1につながっている

  Wire1.beginTransmission(SENSOR);
  Wire1.write(0x15);  // 0x15番のレジスターに1を書くと、測り始める
  Wire1.write(1);
  Wire1.endTransmission();
}

void loop() {
  Wire1.beginTransmission(SENSOR);
  Wire1.write(4);  // 4番のレジスターから、x、y、zの順に入っている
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
    Serial.println("センサーを読めません");
  }
  delay(100);
}

// 1つの向きの値。重力の向きに合うほど、1か-1に近づく。水平に置くと、xとyは0、zは1くらい
float readAxis() {
  int low = Wire1.read();
  int high = Wire1.read();
  int16_t raw = (high << 12) | (low << 4);  // 12ビットの値
  return (raw >> 4) / 1024.0;
}
