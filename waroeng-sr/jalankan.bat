@echo off
title Waroeng SR - Server Lokal
cd /d "%~dp0frontend"

where node >nul 2>nul
if errorlevel 1 goto nonode

if exist node_modules goto run
echo Memasang paket untuk pertama kali, tunggu 1-3 menit, butuh internet...
call npm install
if errorlevel 1 goto gagal

:run
echo.
echo Website berjalan di http://localhost:3000
echo Panel admin: http://localhost:3000/admin/login
echo Tutup jendela ini atau tekan Ctrl+C untuk berhenti.
echo.
call npm run dev -- --open
pause
exit /b

:nonode
echo Node.js belum terpasang.
echo Unduh versi LTS di https://nodejs.org lalu jalankan file ini lagi.
pause
exit /b

:gagal
echo Gagal memasang paket. Periksa koneksi internet lalu coba lagi.
pause
exit /b
