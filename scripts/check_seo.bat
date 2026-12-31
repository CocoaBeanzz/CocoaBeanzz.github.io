@echo off
rem Checks the site before publishing. What it looks for is at the top of check_seo.rb.
cd /d "%~dp0.."
call bundle exec ruby scripts/check_seo.rb
pause
