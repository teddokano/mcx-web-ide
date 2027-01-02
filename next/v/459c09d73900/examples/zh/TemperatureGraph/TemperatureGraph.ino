// 每0.2秒发送一次开发板温度传感器（P3T1755）的值
// 用图表查看，把手指靠近传感器，线就会变化

#include <Wire.h>

const int SENSOR = 0x48;  // 传感器的地址

void setup() {
  Serial.begin(115200);
  Wire1.begin();  // 传感器连接在Wire1上
}

void loop() {
  Wire1.beginTransmission(SENSOR);
  Wire1.write(0);  // 温度在0号寄存器中
  Wire1.endTransmission(false);

  if (Wire1.requestFrom(SENSOR, 2) == 2) {
    int high = Wire1.read();
    int low = Wire1.read();
    int16_t raw = (high << 8) | low;
    float celsius = (raw >> 5) * 0.125;  // 高11位是温度，1表示0.125度

    Serial.print("temperature:");
    Serial.println(celsius, 3);
  } else {
    Serial.println("无法读取传感器");
  }
  delay(200);
}
