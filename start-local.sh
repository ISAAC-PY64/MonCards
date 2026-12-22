#!/bin/sh
# Serve o site em http://localhost:8000/MonCards/ (modo local de desenvolvimento).
cd "$(dirname "$0")"
echo "MonCards local em http://localhost:8000/MonCards/"
python3 -m http.server 8000
