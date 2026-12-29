@echo off
rem Starts the article editor. How to use it: docs/dev/writing.md, "Writing on a phone".
rem It shows the whole site by itself, run_local.bat does not have to be running.
cd /d "%~dp0.."
call bundle exec ruby _editor/server.rb
pause
