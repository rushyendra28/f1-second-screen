import os
from google import genai
from google.genai import types

def test_genai():
    client = genai.Client(api_key="FAKE")
    try:
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents='test'
        )
        print(hasattr(response, 'function_calls'))
    except Exception as e:
        print(e)
    
test_genai()
