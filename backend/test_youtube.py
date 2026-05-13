import urllib.request
import urllib.parse
import re
import ssl

def get_highlights(year, location):
    query = urllib.parse.quote(f"F1 {year} {location} Race Highlights Formula 1")
    url = f"https://www.youtube.com/results?search_query={query}"
    
    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        html = urllib.request.urlopen(req, context=ctx).read().decode('utf-8')
        video_ids = re.findall(r"watch\?v=([a-zA-Z0-9_-]{11})", html)
        if video_ids:
            return video_ids[0]
    except Exception as e:
        print(e)
    return None

print(get_highlights(2023, "Las Vegas"))
