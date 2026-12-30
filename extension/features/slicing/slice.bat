rem Graal: slices the copies of your 3MFs that Graal puts in its folder's "slicing" with the slicers installed here.
rem What it does, all of it:
rem   1. finds the Graal folder (the one with slicing\<this run> in it) and the slicers;
rem   2. for each file Graal asks for, runs the slicer on the copy, in a folder of its own in %TEMP%;
rem   3. puts what the slicer said (its result, not the G-code) beside the copy, and removes that folder.
rem   4. when Graal asks for your presets (to update your 3MFs with them), copies the slicers' preset files there too:
rem      printers, print settings, filaments. Not your account or the slicers' other settings.
rem It installs nothing, uses no internet and changes no other files. Graal removes it when it's done.
rem Set above by Graal: JOB (this run's id), HINT (where the folder was last time), SAY_... (the texts in your language).
rem Kept in the Graal folder (Settings, Materials) it has no JOB: the folder is the one it's in, the run the one waiting there.

if "%~1"=="slice" goto slice

echo %SAY_start%
echo.

rem ---- 1. the Graal folder: Chrome doesn't tell where it is
set "GRAAL_ROOT="
if not defined JOB for /d %%J in ("%~dp0slicing\*") do (
  set "JOB=%%~nxJ"
  set "GRAAL_ROOT=%~dp0"
)
if defined GRAAL_ROOT set "GRAAL_ROOT=%GRAAL_ROOT:~0,-1%"
if not defined JOB (
  echo %SAY_alone%
  pause
  exit
)
if defined HINT if exist "%HINT%\slicing\%JOB%\" set "GRAAL_ROOT=%HINT%"
if not defined GRAAL_ROOT call :find
if not defined GRAAL_ROOT (
  echo %SAY_notFound%
  pause
  exit
)
set "DIR=%GRAAL_ROOT%\slicing\%JOB%"
rem what a run that was cut off left in %TEMP%
for /d %%D in ("%TEMP%\graal-slice-*") do rmdir /s /q "%%D" 2>nul

rem ---- the slicers: where they told Windows they are, else where they're installed by default
set "BAMBU="
set "ORCA="
set "PRUSA="
set "ORCA_VERSION="
for %%H in (HKLM HKCU) do (
  for /f tokens^=2^ delims^=^" %%P in ('reg query "%%H\Software\Classes\bambustudio\shell\open\command" /ve 2^>nul') do if exist "%%P" set "BAMBU=%%P"
  for /f tokens^=2^ delims^=^" %%P in ('reg query "%%H\Software\Classes\orcaslicer\shell\open\command" /ve 2^>nul') do if exist "%%P" set "ORCA=%%P"
  for /f "tokens=2,*" %%A in ('reg query "%%H\Software\Microsoft\Windows\CurrentVersion\Uninstall\PrusaSlicer_is1" /v InstallLocation 2^>nul') do if exist "%%Bprusa-slicer-console.exe" set "PRUSA=%%Bprusa-slicer-console.exe"
  for %%U in (Software\Microsoft Software\WOW6432Node\Microsoft) do for /f "tokens=2,*" %%A in ('reg query "%%H\%%U\Windows\CurrentVersion\Uninstall\OrcaSlicer" /v DisplayVersion 2^>nul') do set "ORCA_VERSION=%%B"
)
if not defined BAMBU if exist "%ProgramFiles%\Bambu Studio\bambu-studio.exe" set "BAMBU=%ProgramFiles%\Bambu Studio\bambu-studio.exe"
if not defined ORCA if exist "%ProgramFiles%\OrcaSlicer\orca-slicer.exe" set "ORCA=%ProgramFiles%\OrcaSlicer\orca-slicer.exe"
if not defined PRUSA if exist "%ProgramFiles%\Prusa3D\PrusaSlicer\prusa-slicer-console.exe" set "PRUSA=%ProgramFiles%\Prusa3D\PrusaSlicer\prusa-slicer-console.exe"
(
  set GRAAL_ROOT
  if defined BAMBU echo bambu=
  if defined ORCA echo orca=%ORCA_VERSION%
  if defined PRUSA echo prusa=
  echo ready
) > "%DIR%\ready.txt"

rem ---- 2. what Graal asks for: an empty file named <number>.<slicer>.<plate, 0: all>.<bed>.go
set /a QUIET=0
:next
(echo %TIME%)> "%DIR%\alive.txt"
if exist "%DIR%\presets.go" call :presets
for %%F in ("%DIR%\*.go") do for /f "tokens=1-4 delims=." %%A in ("%%~nF") do (
  del "%%F"
  start "" /b cmd /c ""%~f0" slice %%A %%B %%C %%D"
)
if exist "%DIR%\end" goto done
if not exist "%DIR%\" goto done
rem Graal says it's there every few seconds; five minutes without a word: its tab was closed
set /a QUIET+=1
if exist "%DIR%\here" (
  del "%DIR%\here"
  set /a QUIET=0
)
if %QUIET% gtr 300 goto done
timeout /t 1 /nobreak > nul
goto next

:done
(echo done)> "%DIR%\closed.txt"
exit

rem ---- 4. the presets: yours, and the slicers' own ones they're made from
:presets
del "%DIR%\presets.go"
for %%S in (BambuStudio OrcaSlicer) do for %%W in (user system) do for /d %%U in ("%APPDATA%\%%S\%%W\*") do for %%K in (machine process filament) do (
  if exist "%%U\%%K\" xcopy "%%U\%%K\*.json" "%DIR%\presets\%%S\%%W\%%~nxU\%%K\" /s /q /y > nul 2>&1
)
for %%K in (print filament printer vendor) do (
  if exist "%APPDATA%\PrusaSlicer\%%K\*.ini" xcopy "%APPDATA%\PrusaSlicer\%%K\*.ini" "%DIR%\presets\PrusaSlicer\%%K\" /q /y > nul 2>&1
)
(echo done)> "%DIR%\presets.txt"
goto :eof

rem ---- one run of a slicer: %2 number, %3 slicer, %4 plate, %5 bed
:slice
set "WORK=%TEMP%\graal-slice-%JOB%-%2-%4"
mkdir "%WORK%\data"
set "CODE=1"
rem (--debug 0: without it they write their inner messages into this window)
if "%3"=="bambu" start "" /wait /b /belownormal "%BAMBU%" --debug 0 --slice %4 --datadir "%WORK%\data" --outputdir "%WORK%" --export-3mf out.3mf "%DIR%\%2.3mf" > "%WORK%\log.txt" 2>&1
if "%3"=="orca" start "" /wait /b /belownormal "%ORCA%" --allow-newer-file --debug 0 --slice %4 --datadir "%WORK%\data" --outputdir "%WORK%" --export-3mf out.3mf "%DIR%\%2.3mf" > "%WORK%\log.txt" 2>&1
if "%3"=="prusa" if "%5"=="0" start "" /wait /b /belownormal "%PRUSA%" --datadir "%WORK%\data" --export-gcode -o "%WORK%\out.gcode" "%DIR%\%2.3mf" > "%WORK%\log.txt" 2>&1
if "%3"=="prusa" if not "%5"=="0" start "" /wait /b /belownormal "%PRUSA%" --datadir "%WORK%\data" --load "%DIR%\%2.ini" --center %5,%5 --export-gcode -o "%WORK%\out.gcode" "%DIR%\%2.3mf" > "%WORK%\log.txt" 2>&1
set "CODE=%ERRORLEVEL%"

rem ---- 3. what it said, for Graal
set "OUT=%DIR%\%2.%4"
if not exist "%DIR%\" (
  rmdir /s /q "%WORK%"
  exit
)
if exist "%WORK%\out.3mf" copy /y "%WORK%\out.3mf" "%OUT%.sliced.3mf" > nul
if exist "%WORK%\result.json" copy /y "%WORK%\result.json" "%OUT%.result.json" > nul
if exist "%WORK%\log.txt" copy /y "%WORK%\log.txt" "%OUT%.log.txt" > nul
if exist "%WORK%\out.gcode" findstr /b /c:"; filament used [g]" "%WORK%\out.gcode" > "%OUT%.grams.txt"
rmdir /s /q "%WORK%"
(echo %CODE%)> "%OUT%.exit.tmp"
ren "%OUT%.exit.tmp" "%2.%4.exit.txt"
exit

rem ---- looks through your user folder and the drives, five folders deep (hidden folders left out)
:find
echo %SAY_looking%
set "LEVEL=%TEMP%\graal-slice-%JOB%-folders"
(
  echo %USERPROFILE%
  for %%D in (C D E F G H I J K L M N O P Q R S T U V W X Y Z) do if exist %%D:\ echo %%D:
) > "%LEVEL%.1"
for %%L in (1 2 3 4 5) do if not defined GRAAL_ROOT call :level %%L
del "%LEVEL%.*" 2>nul
goto :eof

:level
set /a DEEPER=%1+1
type nul > "%LEVEL%.%DEEPER%"
(
  for /f "usebackq delims=" %%P in ("%LEVEL%.%1") do (
    if exist "%%P\slicing\%JOB%\" (
      set "GRAAL_ROOT=%%P"
      goto :eof
    )
    if /i not "%%~nxP"=="Windows" if /i not "%%~nxP"=="node_modules" for /d %%S in ("%%P\*") do echo %%S
  )
) > "%LEVEL%.%DEEPER%"
goto :eof
