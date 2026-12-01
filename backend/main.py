import io
import json
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from groq import Groq
from pydantic import BaseModel
from pypdf import PdfReader

# 1. Configuration
BASE = Path(__file__).parent
load_dotenv(BASE / ".env")

MODEL = "openai/gpt-oss-120b"
CV = (BASE / "CV.md").read_text(encoding="utf-8")


def get_groq_client() -> Groq:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise HTTPException(503, "Service IA indisponible : configure GROQ_API_KEY.")
    return Groq(api_key=api_key)

# 2. Application
app = FastAPI(title="Portfolio IA")

# 3. Consigne donnée au LLM
SYSTEM = f"""Tu es l'assistant du portfolio de Faiz Walha. Tu réponds aux recruteurs et aux RH.
Règles :
- Utilise UNIQUEMENT les informations du profil ci-dessous.
- Si l'information n'y est pas, dis-le et invite à contacter Faiz par email.
- N'invente jamais de compétence, de date ou de chiffre.
- Réponds dans la langue de la question, en 5 phrases maximum.

PROFIL :
{CV}"""


# 4. Format des données reçues
class ChatIn(BaseModel):
    messages: list[dict]  # [{"role": "user", "content": "..."}]


# 5. Route du chatbot
@app.post("/api/chat")
def chat(body: ChatIn):
    msgs = [{"role": "system", "content": SYSTEM}] + body.messages[-10:]
    client = get_groq_client()
    r = client.chat.completions.create(model=MODEL, messages=msgs, temperature=0.3)
    return {"reply": r.choices[0].message.content}
# 6. Score de compatibilité
MATCH_PROMPT = """Compare le CV ci-dessous à l'offre ou au projet.
Réponds UNIQUEMENT avec un objet JSON de cette forme :
{{"skills": 0-100, "experience": 0-100, "education": 0-100,
  "strengths": ["..."], "gaps": ["..."], "advice": "..."}}

Règles :
- skills : part des compétences demandées que le CV couvre réellement.
- experience : pertinence des expériences par rapport au poste.
- education : adéquation de la formation.
- strengths et gaps : 3 éléments maximum chacun, courts et précis.
- N'invente rien : base-toi uniquement sur le CV. Sois honnête, ne gonfle pas les scores.
- Réponds dans la langue de l'offre.

CV :
{cv}

OFFRE / PROJET :
{offer}"""


def clamp(x) -> int:
    try:
        return max(0, min(100, int(x)))
    except (TypeError, ValueError):
        return 0


@app.post("/api/match")
async def match(text: str = Form(""), file: UploadFile | None = File(None)):
    # 1. Récupérer le texte de l'offre (zone de texte + PDF optionnel)
    offer = text
    if file and file.filename:
        try:
            reader = PdfReader(io.BytesIO(await file.read()))
            offer += "\n" + "\n".join(p.extract_text() or "" for p in reader.pages)
        except Exception:
            raise HTTPException(400, "PDF illisible")

    if len(offer.strip()) < 50:
        raise HTTPException(400, "Offre trop courte (50 caractères minimum)")

    # 2. Appeler le LLM en mode JSON
    client = get_groq_client()
    r = client.chat.completions.create(
        model=MODEL,
        messages=[{"role": "user", "content": MATCH_PROMPT.format(cv=CV, offer=offer[:8000])}],
        response_format={"type": "json_object"},
        temperature=0,
    )

    # 3. Lire le JSON et calculer le score nous-mêmes
    try:
        d = json.loads(r.choices[0].message.content)
    except json.JSONDecodeError:
        raise HTTPException(502, "Réponse IA invalide, réessaie")

    skills, exp, edu = clamp(d.get("skills")), clamp(d.get("experience")), clamp(d.get("education"))
    return {
        "score": round(0.5 * skills + 0.3 * exp + 0.2 * edu),
        "skills": skills,
        "experience": exp,
        "education": edu,
        "strengths": d.get("strengths", []),
        "gaps": d.get("gaps", []),
        
    }

@app.get("/api/portfolio")
def portfolio():
    return json.loads((BASE / "portfolio.json").read_text(encoding="utf-8"))

FRONTEND = BASE.parent / "frontend"
if FRONTEND.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="frontend")