#!/bin/bash
cd /home/claude/v2/tests/mobile
SHOT=1 TAG=final timeout 3000 python3 run_audit.py 320x568,360x800,390x844,412x915,800x360,915x412 > out/final.log 2>&1
TAG=final2 timeout 2400 python3 run_audit.py 360x640,360x740,375x667,393x873,430x932,480x960,600x960,768x1024,1024x768 home,more,projects,project-detail,sales-editor,sales-preview,ms-editor,ledger,claims-list,claims-editor,admin-members,settings-company,catalog-modal,saved-modal,solar > out/final2.log 2>&1
DARK=1 SHOT=1 TAG=dark timeout 1500 python3 run_audit.py 390x844 > out/dark.log 2>&1
echo ALLDONE >> out/dark.log
