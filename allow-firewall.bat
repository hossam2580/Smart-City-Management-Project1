@echo off
:: Run this file ONCE as Administrator (right-click -> Run as administrator).
:: It lets phones on your Wi-Fi/hotspot reach the CITY OS server on port 3000.
netsh advfirewall firewall delete rule name="CITY OS 3000" >nul 2>nul
netsh advfirewall firewall add rule name="CITY OS 3000" dir=in action=allow protocol=TCP localport=3000 profile=private,public
if errorlevel 1 (echo FAILED - please run as Administrator.) else (echo Done. Phones on the same network can now open the site.)
pause
