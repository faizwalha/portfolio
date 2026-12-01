import os
from pathlib import Path

from dotenv import load_dotenv
from groq import Groq

load_dotenv(Path(__file__).parent / ".env")
client = Groq(api_key=os.environ["GROQ_API_KEY"])

for m in client.models.list().data:
    print(m.id)