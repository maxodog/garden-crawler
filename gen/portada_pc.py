"""Genera la portada horizontal de PC con Gemini a partir de la portada móvil de Max.

Uso: GEMINI_API_KEY=... python3 gen/portada_pc.py SALIDA_DIR [N] [MODELO]
La clave se lee de la variable de entorno (nunca se guarda). Escribe SALIDA_DIR/portada-pc-K.png.
"""
import base64, json, os, sys, urllib.request

PROMPT = """Using the attached vertical cover art as the exact style and character reference, create a WIDE
16:9 landscape version of the same video game cover for a PC screen.

Keep everything that defines the original: the same detailed pixel-art painting style, the same sunlit
magical forest with tall grass, dandelions, mossy fallen logs, stone slabs, red and purple mushrooms,
floating fireflies and soft god rays; and the SAME six animal heroes with the same outfits, colors and poses:
the purple cat mage with lightning staff, the red fox archer with green tunic, the badger warrior with sword and
acorn shield, the hooded squirrel rogue with two daggers, the hedgehog guardian with dandelion shield and spiked
mace, and the purple-winged owl mentalist casting magic.

Layout for the wide format: the title "GARDEN CRAWLER" in the same carved-wood letters wrapped with green vines
and tiny mushrooms, on one or two lines, centered near the top. Spread the six heroes across the width in the
middle and lower-middle of the image, as a group standing on rocks and logs in the clearing. Keep the bottom
center calm and darker (forest floor, roots, shadow) because a text menu will be placed over it.
Exact title text: GARDEN CRAWLER. No other text, no logos, no watermark, no UI."""

def main():
    out = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 3
    model = sys.argv[3] if len(sys.argv) > 3 else 'gemini-3-pro-image'
    ref = os.path.join(os.path.dirname(__file__), '..', 'public', 'bd', 'portada.jpg')
    img = base64.b64encode(open(ref, 'rb').read()).decode()
    body = {
        'contents': [{'parts': [{'inline_data': {'mime_type': 'image/jpeg', 'data': img}}, {'text': PROMPT}]}],
        'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': {'aspectRatio': '16:9', 'imageSize': '2K'}},
    }
    os.makedirs(out, exist_ok=True)
    for k in range(1, n + 1):
        req = urllib.request.Request(
            f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
            data=json.dumps(body).encode(),
            headers={'Content-Type': 'application/json', 'x-goog-api-key': os.environ['GEMINI_API_KEY']})
        res = json.load(urllib.request.urlopen(req, timeout=300))
        parts = res['candidates'][0]['content']['parts']
        data = next(p['inlineData']['data'] for p in parts if 'inlineData' in p)
        path = os.path.join(out, f'portada-pc-{k}.png')
        open(path, 'wb').write(base64.b64decode(data)); print(path)

if __name__ == '__main__':
    main()
