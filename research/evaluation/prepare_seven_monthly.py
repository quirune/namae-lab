"""Local-only test cases. Never commit the generated file."""
import json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from monthly_rank_probe import extract
from seven_questions import kanji_data,details,basekey,M
kd=kanji_data()
Path(sys.argv[1]).write_text(json.dumps([[y,g,m,n,*divmod(basekey(s),M),*details(s,kd)] for y,m,g,s,n,r in extract() if y in [2025,2026]],ensure_ascii=False))
