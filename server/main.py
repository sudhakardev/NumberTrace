import re
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional

app = FastAPI(title="NumberTrace API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ParseRequest(BaseModel):
    rawText: str
    context: str

class Pin(BaseModel):
    id: str
    rawText: str
    parsedValue: Optional[float]
    context: str
    url: str
    title: str
    timestamp: int
    tags: List[str]

class ReconcileRequest(BaseModel):
    pins: List[Pin]

@app.post("/api/parse")
def parse_number(req: ParseRequest):
    val_str = req.rawText.lower().strip()
    ctx_str = req.context.lower().strip()
    
    is_negative = False
    if val_str.startswith('(') and val_str.endswith(')'):
        is_negative = True
        val_str = val_str[1:-1]
    elif val_str.startswith('-'):
        is_negative = True
        
    is_percentage = '%' in val_str
    
    val_str = re.sub(r',', '', val_str)
    val_str = re.sub(r'[^\d.-]', '', val_str)
    
    try:
        val = float(val_str)
    except ValueError:
        return {"parsedValue": None, "tags": []}
        
    if is_negative:
        val = -abs(val)
        
    multiplier = 1
    lower_raw = req.rawText.lower().strip()
    if re.search(r't(rillion)?$', lower_raw): multiplier = 1e12
    elif re.search(r'b(illion|n)?$', lower_raw): multiplier = 1e9
    elif re.search(r'm(illion)?$', lower_raw): multiplier = 1e6
    elif re.search(r'k$', lower_raw) or 'thousand' in lower_raw: multiplier = 1e3
    else:
        idx = ctx_str.find(lower_raw)
        if idx != -1:
            next_words = ctx_str[idx + len(lower_raw):].strip()
            if next_words.startswith('trillion'): multiplier = 1e12
            elif next_words.startswith('billion') or next_words.startswith('bn'): multiplier = 1e9
            elif next_words.startswith('million'): multiplier = 1e6
            elif next_words.startswith('thousand'): multiplier = 1e3
            
    val *= multiplier
    if is_percentage and multiplier == 1:
        val /= 100
        
    tags = []
    if '$' in req.rawText or 'usd' in ctx_str or 'dollar' in ctx_str: tags.append('USD ($)')
    elif '€' in req.rawText or 'eur' in ctx_str or 'euro' in ctx_str: tags.append('EUR (€)')
    elif '£' in req.rawText or 'gbp' in ctx_str or 'pound' in ctx_str: tags.append('GBP (£)')
    
    abs_val = abs(val)
    if abs_val >= 1e12 or 'trillion' in ctx_str: tags.append('Trillions')
    elif abs_val >= 1e9 or 'billion' in ctx_str or 'bn' in ctx_str: tags.append('Billions')
    elif abs_val >= 1e6 or 'million' in ctx_str: tags.append('Millions')
    elif abs_val >= 1e3 or 'thousand' in ctx_str: tags.append('Thousands')
    
    if 'gaap' in ctx_str and 'non-gaap' not in ctx_str: tags.append('GAAP')
    if 'non-gaap' in ctx_str or 'nongaap' in ctx_str: tags.append('Non-GAAP')
    if re.search(r'\bnet\b', ctx_str): tags.append('Net')
    if re.search(r'\bgross\b', ctx_str): tags.append('Gross')
    if re.search(r'\byoy\b|\byear over year\b', ctx_str): tags.append('YoY')
    if re.search(r'\bmom\b|\bmonth over month\b', ctx_str): tags.append('MoM')
    
    if re.search(r'\b(users|mau|dau|customers|subscribers)\b', ctx_str): tags.append('Users')
    if re.search(r'\b(views|impressions|clicks)\b', ctx_str): tags.append('Traffic')
    
    return {"parsedValue": val, "tags": tags}

@app.post("/api/reconcile")
def reconcile(req: ReconcileRequest):
    pins = req.pins
    if len(pins) < 2:
        return {"diff": 0, "pctDiff": 0, "statusClass": "nt-success", "statusText": "", "hints": [], "formula": None}
        
    p1 = pins[0]
    p2 = pins[1]
    
    v1 = p1.parsedValue or 0
    v2 = p2.parsedValue or 0
    
    diff = abs(v1 - v2)
    avg = (v1 + v2) / 2
    
    if avg == 0:
        pct_diff = 0 if diff == 0 else 100
    else:
        pct_diff = (diff / abs(avg)) * 100
        
    statusClass = 'nt-success'
    if 0 < pct_diff <= 5: statusClass = 'nt-warning'
    elif pct_diff > 5: statusClass = 'nt-danger'
    
    statusText = 'Exact Match'
    if 0 < pct_diff <= 5: statusText = 'Minor Variance (<5%)'
    elif pct_diff > 5: statusText = 'Mismatch (>5%)'
    
    hints = []
    
    if v1 > 0 and v2 > 0:
        ratio = max(v1, v2) / min(v1, v2)
        if 900 <= ratio <= 1100:
            hints.append('Possible Scale Mismatch (1000x off).')
        elif 900000 <= ratio <= 1100000:
            hints.append('Possible Scale Mismatch (1,000,000x off).')
            
    def check_tag_diff(group):
        g1 = [t for t in p1.tags if t in group]
        g2 = [t for t in p2.tags if t in group]
        if g1 and g2 and g1[0] != g2[0]:
            hints.append(f"Semantic Mismatch: Comparing {g1[0]} to {g2[0]}")
        elif (g1 and not g2) or (g2 and not g1):
            present = g1[0] if g1 else g2[0]
            hints.append(f"Unbalanced Semantics: One value is explicitly {present}, the other is unspecified.")
            
    check_tag_diff(['USD ($)', 'EUR (€)', 'GBP (£)'])
    check_tag_diff(['GAAP', 'Non-GAAP'])
    check_tag_diff(['Gross', 'Net'])
    check_tag_diff(['YoY', 'MoM'])
    check_tag_diff(['Users', 'Traffic'])
    
    if (v1 > 0 and v2 < 0) or (v1 < 0 and v2 > 0):
        hints.append('Sign Mismatch: One value is positive, the other is negative.')
        
    approx_regex = r'(rounded|approx|estimated|~|projected|forecast)'
    if re.search(approx_regex, p1.context, re.I) or re.search(approx_regex, p2.context, re.I):
        hints.append('Values may be estimated or projected according to context.')
        
    formula = None
    if len(pins) >= 3:
        p3 = pins[2]
        v3 = p3.parsedValue or 0
        vals = sorted([v1, v2, v3])
        if abs((vals[0] + vals[1]) - vals[2]) < 0.01:
            formula = f"{vals[0]:,.2f} + {vals[1]:,.2f} = {vals[2]:,.2f}"
            
    return {
        "diff": diff,
        "pctDiff": pct_diff,
        "statusClass": statusClass,
        "statusText": statusText,
        "hints": hints,
        "formula": formula
    }
