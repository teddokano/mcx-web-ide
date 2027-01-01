// 每0.1秒发送一次开发板加速度传感器（FXLS8974CF）的值
// 用图表查看，把开发板倾斜，线就会变化

#include <Wire.h>

const int SENSOR = 0x18;  // 传感器的地址

void setup() {
  Serial.begin(115200);
  Wire1.begin();  // 传感器连接在Wire1上

  Wire1.beginTransmission(SENSOR);
  Wire1.write(0x15);  // 向0x15号寄存器写入1，开始测量
  Wire1.write(1);
  Wire1.endTransmission();
}

void loop() {
  Wire1.beginTransmission(SENSOR);
  Wire1.write(4);  // 从4号寄存器开始，依次是x、y、z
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
    Serial.println("无法读取传感器");
  }
  delay(100);
}

// 一个方向的值。与重力方向越一致，越接近1或-1。水平放置时，x和y约为0，z约为1
float readAxis() {
  int low = Wire1.read();
  int high = Wire1.read();
  int16_t raw = (high << 12) | (low << 4);  // 12位的值
  return (raw >> 4) / 1024.0;
}
