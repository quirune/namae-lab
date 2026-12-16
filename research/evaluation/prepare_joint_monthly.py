"""Local-only cases for independent recent monthly rank evaluation, never published."""
import json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from monthly_rank_probe import extract
from joint_inference import MORE_THEMES
from statistical_research import spelling_profile
sets=[set(t) for _,t in MORE_THEMES]
def mask(s):return sum(1<<i for i,z in enumerate(sets) if any(c in z for c in s))
out=Path(sys.argv[1]);out.write_text(json.dumps([[y,g,m,n,spelling_profile(s)[0],mask(s)] for y,m,g,s,n,r in extract() if y in [2025,2026]],ensure_ascii=False))
print('Prepared local evaluation cases:',out)
