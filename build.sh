#!/bin/sh
# Joins the readable source files into one self-contained index.html (no minifying).
cd "$(dirname "$0")/src" && { cat 00_head.html 0[1-9]_*.js 1[0-9]_*.js; printf '</script>\n</body>\n</html>\n'; } > ../index.html && wc -c ../index.html
