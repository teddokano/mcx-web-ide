#!/usr/bin/env python3
"""Print what a serial port sends, with the time of each piece (macOS, 115200 baud, read only).

    tools/serial_log.py /dev/cu.usbmodemXXXX 60
"""
import os, select, sys, termios, time
f=os.open(sys.argv[1],os.O_RDONLY|os.O_NOCTTY|os.O_NONBLOCK)
a=termios.tcgetattr(f); a[0]=a[1]=a[3]=0; a[2]=termios.CS8|termios.CREAD|termios.CLOCAL; a[4]=a[5]=termios.B115200; termios.tcsetattr(f,termios.TCSANOW,a)
t=time.time(); b=b''
while time.time()-t<float(sys.argv[2]):
    if select.select([f],[],[],.2)[0]:
        try: d=os.read(f,4096)
        except BlockingIOError: continue
        for l in d.splitlines(True): sys.stdout.write(f'{time.time()-t:7.3f} {l!r}\n')
        sys.stdout.flush()
