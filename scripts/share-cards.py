#!/usr/bin/env python3
"""share-cards.py - a preview card and a share page for every market.

Links to a market are useless if they unfurl into a generic site card, so this
writes two things into web/public:

  share/<id>.png        a 1200x630 card with the question and the live odds
  m/<id>/index.html     a tiny page whose Open Graph tags point at that card
                        and which forwards a human to the app itself

Run it before a deploy:  python3 scripts/share-cards.py
It reads the board over RPC, so it needs the same access as the bot.
"""
import os
import sys
import textwrap

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_bot as bot

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(REPO, "web", "public")
SITE = "https://daarrkkyy1261-svg.github.io/tankard"

BG = (23, 16, 8)
INK = (240, 228, 205)
MUTE = (168, 152, 128)
GOLD = (246, 177, 64)
BLUE = (127, 176, 224)
EDGE = (60, 46, 30)

SERIF = "/usr/share/fonts/truetype/crosextra/Caladea-Bold.ttf"
SANS = "/usr/share/fonts/truetype/crosextra/Carlito-Regular.ttf"
SANS_BOLD = "/usr/share/fonts/truetype/crosextra/Carlito-Bold.ttf"


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def wrap(draw, text, fnt, width):
    words, lines, line = text.split(), [], ""
    for w in words:
        trial = (line + " " + w).strip()
        if draw.textlength(trial, font=fnt) <= width:
            line = trial
        else:
            if line:
                lines.append(line)
            line = w
    if line:
        lines.append(line)
    return lines


def card(m):
    img = Image.new("RGB", (1200, 630), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 1199, 629], outline=EDGE, width=2)

    # wordmark
    d.text((64, 52), "TANKARD", font=font(SERIF, 34), fill=GOLD)
    d.text((64 + 190, 62), "prediction markets settled in public", font=font(SANS, 20), fill=MUTE)
    d.text((64, 108), "LIVE ON GNO.LAND ONYX-1", font=font(SANS_BOLD, 17), fill=GOLD)

    # question
    qf = font(SERIF, 46)
    lines = wrap(d, m["question"], qf, 1070)
    y = 168
    for line in lines[:4]:
        d.text((64, y), line, font=qf, fill=INK)
        y += 58

    # odds
    y = max(y + 34, 400)
    total = sum(o["pool"] for o in m["outcomes"]) or 1
    x = 64
    bar_w = 1070
    for i, o in enumerate(m["outcomes"]):
        pct = o["probBps"] / 100.0
        w = int(bar_w * pct / 100)
        color = GOLD if i == 0 else BLUE
        d.rectangle([x, y, x + max(w, 4), y + 16], fill=color)
        d.text((x, y - 34), "%s  %.0f%%" % (o["name"].upper(), pct), font=font(SANS_BOLD, 24), fill=color)
        x += w
    d.rectangle([64, y, 64 + bar_w, y + 16], outline=EDGE, width=1)

    # footer
    d.text((64, 500), "%.3f GNOT in the pot" % (m["totalPool"] / 1e6), font=font(SANS_BOLD, 24), fill=INK)
    d.text((64, 540), "anyone can open a market, propose the result with a bond, and dispute it in the tavern court",
           font=font(SANS, 20), fill=MUTE)
    d.text((64, 578), SITE, font=font(SANS, 18), fill=MUTE)
    return img


def page(m):
    yes = m["outcomes"][0]
    title = m["question"]
    desc = "%s at %.0f%% on Tankard. %.3f GNOT in the pot, settled in public on Gno.land." % (
        yes["name"], yes["probBps"] / 100.0, m["totalPool"] / 1e6)
    return """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>%s | Tankard</title>
<meta name="description" content="%s" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="Tankard" />
<meta property="og:title" content="%s" />
<meta property="og:description" content="%s" />
<meta property="og:image" content="%s/share/%d.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:url" content="%s/m/%d/" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="%s" />
<meta name="twitter:description" content="%s" />
<meta name="twitter:image" content="%s/share/%d.png" />
<meta http-equiv="refresh" content="0; url=%s/#/market/%d" />
<link rel="canonical" href="%s/#/market/%d" />
</head>
<body style="background:#171008;color:#f0e4cd;font-family:system-ui,sans-serif;padding:40px">
<p>Opening <a style="color:#f6b140" href="%s/#/market/%d">%s</a> in Tankard...</p>
</body>
</html>
""" % (title, desc, title, desc, SITE, m["id"], SITE, m["id"],
       title, desc, SITE, m["id"], SITE, m["id"], SITE, m["id"], SITE, m["id"], title)


def main():
    os.makedirs(os.path.join(PUBLIC, "share"), exist_ok=True)
    board = bot.board()
    made = 0
    for m in board["markets"]:
        full = bot.market(m["id"])
        card(full).save(os.path.join(PUBLIC, "share", "%d.png" % m["id"]), optimize=True)
        d = os.path.join(PUBLIC, "m", str(m["id"]))
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "index.html"), "w") as f:
            f.write(page(m))
        made += 1
    print("wrote %d cards and share pages for %d markets" % (made, board["count"]))


if __name__ == "__main__":
    main()
