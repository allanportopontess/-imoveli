# -*- coding: utf-8 -*-
"""Editor automático de vídeo vertical (9:16) do Arquiteto Anfitrião.
Uso: python3 editor.py entrada.mp4 --modo organico|anuncio --saida saida.mp4
Etapas: normaliza -> corta pausas (jump cut com punch-in) -> transcreve ->
legenda animada -> cenas do flat com zoom -> ícones e textos -> efeitos sonoros -> render."""
import argparse, json, os, re, subprocess, sys, tempfile, asyncio, math
from pathlib import Path

HERE = Path(__file__).resolve().parent
W, H, FPS = 1080, 1920, 30
ROSA, ROXO, ROSA_SOFT = "#E8486A", "#1A0A2E", "#D4B8C8"
FOTOS = Path("/home/user/-imoveli/anuncios/fotos")
IMG = Path("/tmp/claude-0/-home-user--imoveli/7e5a51a9-7e79-5121-8c61-f28ba1055ef5/images")
ASSETS = {
    "depois_quarto": FOTOS / "depois-quarto-916.webp",
    "depois_sala": FOTOS / "depois-sala-916.webp",
    "antes": FOTOS / "antes-divisoria-916.webp",
    "obra": IMG / "15.jpg",
    "guia": IMG / "2.webp",
}

def run(cmd, **kw):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.stderr.write(r.stderr[-1500:]); raise SystemExit("ffmpeg falhou")
    return r

def duration(p):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p]).stdout)

# 1 ---------------------------------------------------------------- normalizar
def normalizar(src, out):
    run(["ffmpeg", "-y", "-i", src,
         "-vf", f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},setsar=1",
         "-af", "highpass=f=80,afftdn=nf=-25,loudnorm=I=-16:TP=-1.5:LRA=11",
         "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", "-pix_fmt", "yuv420p",
         "-c:a", "aac", "-b:a", "192k", "-ar", "48000", out])

# 2 -------------------------------------------------------------- cortar pausas
def segmentos_fala(p, total, db=-35, minpausa=0.45, pad=0.10):
    r = subprocess.run(["ffmpeg", "-i", p, "-af", f"silencedetect=n={db}dB:d={minpausa}", "-f", "null", "-"],
                       capture_output=True, text=True)
    ini = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r.stderr)]
    fim = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r.stderr)]
    segs, cur = [], 0.0
    for i, s in enumerate(ini):
        if s - cur > 0.25: segs.append((max(0, cur - pad), min(total, s + pad)))
        cur = fim[i] if i < len(fim) else total
    if total - cur > 0.25: segs.append((max(0, cur - pad), total))
    return segs or [(0, total)]

def cortar(src, segs, out):
    f, cat = [], []
    for i, (a, b) in enumerate(segs):
        z = 1.0 if i % 2 == 0 else 1.13
        v = f"[0:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS"
        if z != 1.0:
            v += f",scale={int(W*z)}:{int(H*z)},crop={W}:{H}:(iw-{W})/2:(ih-{H})*0.25"
        f.append(v + f",setsar=1[v{i}]")
        f.append(f"[0:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st={max(0,b-a-0.03):.3f}:d=0.03[a{i}]")
        cat.append(f"[v{i}][a{i}]")
    f.append("".join(cat) + f"concat=n={len(segs)}:v=1:a=1[v][a]")
    run(["ffmpeg", "-y", "-i", src, "-filter_complex", ";".join(f), "-map", "[v]", "-map", "[a]",
         "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", out])

# 3 ----------------------------------------------------------------- transcrever
def transcrever(p, roteiro=None):
    from faster_whisper import WhisperModel
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True).stdout
    audio = np.frombuffer(raw, dtype=np.float32)
    m = WhisperModel(os.environ.get("WHISPER_MODEL", "small"), device="cpu", compute_type="int8")
    segs, info = m.transcribe(audio, language="pt", word_timestamps=True, vad_filter=True,
                              initial_prompt=(roteiro or "Arquiteto, flat, Airbnb, Booking, nota 9,3, guia de 29 páginas, 37 reais, link na bio."))
    words = []
    for s in segs:
        for w in s.words:
            t = w.word.strip()
            if t: words.append({"w": t, "start": round(w.start, 2), "end": round(w.end, 2)})
    return limpar_palavras(words)

CORRECOES = {"pressificar": "precificar", "presificar": "precificar", "óspede": "hóspede", "ospede": "hóspede",
             "óspedes": "hóspedes", "amfitriando": "Anfitrião", "anfitriando": "Anfitrião", "opressão": "precisar", "óspero": "hóspede", "anfitriano": "Anfitrião", "anfitriões": "Anfitrião", "ospero": "hóspede", "airbnb,": "Airbnb,", "aerbnb": "Airbnb", "bookin": "Booking"}

def limpar_palavras(words):
    out = []
    for w in words:
        t = w["w"]
        if out and re.match(r"^[,.;:!?-]", t):          # pontuação solta volta para a palavra anterior
            out[-1]["w"] += t; out[-1]["end"] = max(out[-1]["end"], w["end"]); continue
        base = re.sub(r"[,.;:!?]+$", "", t); fim = t[len(base):]
        low = base.lower()
        if low == "conchegante" and out and out[-1]["w"].lower() == "a":   # "a conchegante" -> "aconchegante"
            out[-1]["w"] = "aconchegante" + fim; out[-1]["end"] = w["end"]; continue
        if low in CORRECOES: t = CORRECOES[low] + fim
        w = dict(w); w["w"] = t; out.append(w)
    if out and out[0]["w"].strip(",.").lower() == "e" and out[0]["end"] - out[0]["start"] < 0.4:
        out = out[1:]                                  # "E" solto no começo
    # tempos sempre crescentes
    for i in range(1, len(out)):
        if out[i]["start"] < out[i-1]["end"]: out[i-1]["end"] = max(out[i-1]["start"] + 0.05, out[i]["start"])
    return out

def corrigir_frases(words, regras):
    norm = lambda x: re.sub(r"[^\w]", "", x.lower())
    for r in regras:
        de, para = [norm(x) for x in r["de"]], r["para"]
        i = 0
        while i + len(de) <= len(words):
            if [norm(w["w"]) for w in words[i:i + len(de)]] == de:
                t0, t1 = words[i]["start"], words[i + len(de) - 1]["end"]
                pesos = [max(len(p), 2) for p in para]; tot = sum(pesos); cur = t0; novos = []
                for p, pw in zip(para, pesos):
                    d = (t1 - t0) * pw / tot; novos.append({"w": p, "start": round(cur, 2), "end": round(cur + d, 2)}); cur += d
                words[i:i + len(de)] = novos; i += len(novos)
            else: i += 1
    return words

# 4 --------------------------------------------------------------------- legenda
def ass_time(t):
    h, m, s = int(t // 3600), int(t % 3600 // 60), t % 60
    return f"{h}:{m:02d}:{s:05.2f}"

def gerar_ass(words, out, corte=None):
    def limpa(x): return re.sub(r"[,.;:!]+$", "", x)
    grupos, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        fim = re.search(r"[.?!]$", w["w"]) or len(cur) >= 3 or sum(len(x["w"]) for x in cur) > 16 \
              or (i + 1 < len(words) and words[i + 1]["start"] - w["end"] > 0.45)
        if fim: grupos.append(cur); cur = []
    if cur: grupos.append(cur)
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Default,Inter,84,&H00FFFFFF,&H00FFFFFF,&H00220A1A,&H80000000,-1,0,0,0,100,100,0,0,1,8,3,2,60,60,520,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
"""
    ev = []
    brutos = []
    for g in grupos:
        for i, w in enumerate(g):
            a = w["start"]; b = g[i + 1]["start"] if i + 1 < len(g) else w["end"] + 0.12
            brutos.append((a, b, g, i))
    for k, (a, b, g, i) in enumerate(brutos):
        if k + 1 < len(brutos): b = min(b, brutos[k + 1][0])
        if corte is not None:
            if a >= corte: continue
            b = min(b, corte)
        if True:
            txt = " ".join((f"{{\\c&H006A48E8&}}{limpa(x['w'])}{{\\c&HFFFFFF&}}" if j == i else limpa(x["w"])) for j, x in enumerate(g))
            if i == 0: txt = "{\\fscx88\\fscy88\\t(0,90,\\fscx100\\fscy100)}" + txt
            ev.append(f"Dialogue: 0,{ass_time(a)},{ass_time(max(b, a + 0.05))},Default,,0,0,0,,{txt}")
    Path(out).write_text(head + "\n".join(ev) + "\n", encoding="utf-8")

# 5 ------------------------------------------------------- plano de cenas e textos
ICON = {
 "check": '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
 "book": '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/></svg>',
 "tag": '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13 13 20a2 2 0 0 1-3 0l-7-7V4h9l8 8a2 2 0 0 1 0 1z"/><circle cx="7.5" cy="7.5" r="1.2" fill="#fff"/></svg>',
 "star": '<svg viewBox="0 0 24 24" fill="#fff"><path d="m12 2 3 6.5 7 .8-5.2 4.8 1.5 7L12 17.5 5.7 21l1.5-7L2 9.3l7-.8z"/></svg>',
 "key": '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3M14 9l2 2"/></svg>',
 "link": '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
}
def card(icon, t1, t2=""):
    return (f'<div class="card"><div class="ic">{ICON[icon]}</div><div><b>{t1}</b>' + (f'<span>{t2}</span>' if t2 else '') + '</div></div>')

REGRAS_EXTERNAS = None

def modelos_externos():
    m = []
    for r in REGRAS_EXTERNAS:
        html = None
        if "card" in r: html = card(*r["card"])
        elif "chips" in r: html = r["chips"]
        elif r["tipo"] in ("pip", "hook", "pergunta"): html = r
        m.append((r["rx"], r["tipo"], html, r.get("dur", 2.2), r.get("asset")))
    return m

def modelos(modo):
    if REGRAS_EXTERNAS is not None: return modelos_externos()
    """(regex, tipo, html, duração, asset_broll)"""
    m = [
     (r"9\s?,\s?3|nove v[ií]rgula (?:tr[eê]s|3)", "nota", None, 2.3, "depois_quarto"),
     (r"\bobra\b", "broll", None, 1.9, "antes"),
     (r"anunciar|an[uú]ncio", "chips", ["Anunciar", "Precificar", "Receber"], 2.4, None),
     (r"29 p[aá]ginas|vinte e nove", "guia", None, 2.4, "guia"),
     (r"sem reforma cara|reforma cara", "cardtag", card("tag", "SEM REFORMA CARA"), 2.0, None),
     (r"airbnb", "chips2", ["Airbnb", "Booking"], 2.0, None),
    ]
    m += [
     (r"luz indireta|ilumina[cç][aã]o quente", "cardluz", card("star", "Luz indireta", "iluminação quente"), 2.6, None),
     (r"len[cç][oó][ií]s|forros", "cardcama", card("check", "Cama alinhada", "como num hotel"), 2.3, None),
     (r"h[oó]spede percebe", "cardaval", card("star", "O hóspede percebe", "e comenta na avaliação"), 2.4, None),
     (r"divis[oó]ria", "carddiv", card("tag", "Divisória metálica", "separa sem fechar"), 2.4, None),
     (r"estofad|cabeceira", "cardest", card("check", "Cabeceira estofada"), 2.0, None),
     (r"self.?check", "cardself", card("key", "Self check-in", "entrada sem precisar estar aqui"), 2.8, None),
    ]
    if modo == "organico":
        m.append((r"37 reais|trinta e sete", "preco", None, 2.6, None))
    return m

def planejar(words, total, modo):
    texto, pos = "", []
    for w in words:
        pos.append(len(texto)); texto += w["w"].lower() + " "
    def idx(c): return max(i for i, p in enumerate(pos) if p <= c)
    ev = []
    for rx, tipo, html, dur, asset in modelos(modo):
        mt = re.search(rx, texto)
        if not mt: continue
        t0 = words[idx(mt.start())]["start"]
        ev.append({"tipo": tipo, "html": html, "start": max(0.3, t0 - 0.15), "dur": dur, "asset": asset})
    ev.sort(key=lambda e: e["start"])
    # nada se sobrepõe: encurta o anterior; cenas inteiras com folga mínima
    ult_broll_fim = -9
    out = []
    for e in ev:
        if out and out[-1]["start"] + out[-1]["dur"] > e["start"] - 0.1:
            out[-1]["dur"] = max(1.0, e["start"] - 0.1 - out[-1]["start"])
        if e["asset"]:
            if e["start"] < ult_broll_fim + 0.6: e["asset"] = None
            else: ult_broll_fim = e["start"] + e["dur"]
        e["fim"] = min(e["start"] + e["dur"], total - 2.45)
        if e["fim"] - e["start"] > 0.6: out.append(e)
    return out

# 6 ------------------------------------------------------------- imagens (PNG)
CSS = f"""@import url('https://fonts.googleapis.com/css2?family=Anton&family=Plus+Jakarta+Sans:wght@500;700;800&display=swap');
*{{margin:0;padding:0;box-sizing:border-box}}html,body{{width:{W}px;height:{H}px;background:transparent;overflow:hidden;font-family:'Plus Jakarta Sans',sans-serif;color:#fff}}
.wrap{{position:absolute;left:0;right:0;display:flex;justify-content:center}}
.card{{display:flex;gap:26px;align-items:center;background:{ROXO};border:3px solid {ROSA};border-radius:34px;padding:26px 40px;box-shadow:0 18px 50px rgba(0,0,0,.45)}}
.card .ic{{width:92px;height:92px;border-radius:24px;background:{ROSA};display:grid;place-items:center;flex:none}}.card .ic svg{{width:54px;height:54px}}
.card b{{display:block;font-size:50px;font-weight:800;line-height:1.05}}.card span{{display:block;font-size:30px;color:{ROSA_SOFT};font-weight:600;margin-top:6px}}
.chips{{display:flex;gap:18px}}.chip{{background:#fff;color:{ROXO};font-weight:800;font-size:46px;padding:20px 38px;border-radius:60px;box-shadow:0 14px 40px rgba(0,0,0,.4)}}.chip:nth-child(2){{background:{ROSA};color:#fff}}.chip:nth-child(3){{background:{ROXO};color:#fff;border:3px solid {ROSA}}}
.nota{{background:{ROXO};border:3px solid {ROSA};border-radius:40px;padding:22px 48px;display:flex;align-items:center;gap:30px;box-shadow:0 18px 50px rgba(0,0,0,.5)}}
.nota .n{{font-family:'Anton',sans-serif;font-size:190px;line-height:.9;color:{ROSA}}}.nota b{{font-size:46px;font-weight:800;display:block}}.nota span{{font-size:30px;color:{ROSA_SOFT};font-weight:600}}
.preco{{background:{ROSA};border-radius:40px;padding:26px 56px;text-align:center;box-shadow:0 18px 50px rgba(0,0,0,.5)}}.preco .n{{font-family:'Anton',sans-serif;font-size:150px;line-height:1}}.preco span{{font-size:32px;font-weight:700;display:block;margin-top:4px}}
.guia{{background:#fff;border-radius:28px;padding:18px;box-shadow:0 24px 70px rgba(0,0,0,.55);transform:rotate(-3deg)}}.guia img{{width:860px;border-radius:14px;display:block}}
.tag{{position:absolute;left:54px;top:140px}}.pill{{display:inline-block;background:{ROSA};font-weight:800;font-size:26px;letter-spacing:.14em;padding:14px 28px;border-radius:40px}}
.nome{{margin-top:14px;font-size:36px;font-weight:700;text-shadow:0 3px 14px rgba(0,0,0,.7)}}.nome small{{display:block;font-size:26px;color:{ROSA_SOFT};font-weight:500}}
.end{{position:absolute;inset:0;background:linear-gradient(to top,rgba(26,10,46,.96) 0%,rgba(26,10,46,.7) 45%,rgba(26,10,46,0) 75%)}}
.endt{{position:absolute;left:0;right:0;bottom:300px;text-align:center}}.endt .a{{display:inline-grid;place-items:center;width:130px;height:130px;border-radius:50%;background:{ROSA};margin-bottom:26px}}.endt .a svg{{width:74px;height:74px}}
.endt b{{display:block;font-family:'Anton',sans-serif;font-size:118px;font-weight:400;letter-spacing:.01em;line-height:1;text-transform:uppercase}}.endt span{{display:block;font-size:38px;color:{ROSA_SOFT};font-weight:600;margin-top:14px}}
.pipc{{background:#fff;padding:12px;border-radius:26px;box-shadow:0 24px 60px rgba(0,0,0,.55)}}.pipc img{{display:block;width:360px;height:450px;object-fit:cover;border-radius:16px}}
.pipl{{margin:-22px auto 0;position:relative;width:max-content;background:{ROSA};color:#fff;font-weight:800;font-size:28px;padding:10px 22px;border-radius:30px;box-shadow:0 10px 26px rgba(0,0,0,.4)}}
.hook{{font-family:'Anton',sans-serif;font-size:96px;line-height:1.02;text-transform:uppercase;text-align:center;text-shadow:0 6px 30px rgba(0,0,0,.65)}}.hook em{{font-style:normal;color:{ROSA}}}
.perg{{background:{ROXO};border:3px solid {ROSA};border-radius:60px;padding:24px 54px;font-size:64px;font-weight:800;box-shadow:0 18px 50px rgba(0,0,0,.5)}}
.handle{{position:absolute;left:0;right:0;bottom:226px;text-align:center;font-size:34px;font-weight:800;color:{ROSA}}}
"""
def html_overlay(e, modo):
    t = e["tipo"]
    if t == "pip":
        import base64, io
        from PIL import Image
        im = Image.open(e["html"]["img"]).convert("RGB"); im.thumbnail((900, 1100))
        buf = io.BytesIO(); im.save(buf, "JPEG", quality=85)
        src = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
        rot = e["html"].get("rotulo", "")
        if im.width > im.height:
            estilo = ' style="width:560px;height:auto"'; pos = "left:50%;top:880px;transform:translateX(-50%) rotate(-2deg)"
        else:
            estilo = ''; pos = "right:46px;top:300px;transform:rotate(3deg)"
        body = (f'<div style="position:absolute;{pos}"><div class="pipc"><img src="{src}"{estilo}></div>'
                + (f'<div class="pipl">{rot}</div>' if rot else '') + '</div>')
    elif t == "hook": body = f'<div class="wrap" style="top:150px"><div class="hook">{e["html"]["texto"]}</div></div>'
    elif t == "pergunta": body = f'<div class="wrap" style="top:210px"><div class="perg">{e["html"]["texto"]}</div></div>'
    elif t.startswith("card"): body = f'<div class="wrap" style="top:190px">{e["html"]}</div>'
    elif t == "nota": body = f'<div class="wrap" style="top:170px"><div class="nota"><div class="n">9,3</div><div><b>Fantástico</b><span>nota dos hóspedes no Booking</span></div></div></div>'
    elif t in ("chips", "chips2"): body = '<div class="wrap" style="top:200px"><div class="chips">' + "".join(f'<div class="chip">{c}</div>' for c in e["html"]) + '</div></div>'
    elif t == "cardtag": body = f'<div class="wrap" style="top:190px">{e["html"]}</div>'
    elif t == "guia": body = f'<div class="wrap" style="top:150px">{card("book", "Guia de 29 páginas", "do ajuste ao anúncio")}</div>'
    elif t == "preco": body = '<div class="wrap" style="top:170px"><div class="preco"><div class="n">R$ 37</div><span>preço de lançamento · até 07/12</span></div></div>'
    elif t == "broll": body = ""
    else: body = ""
    return f"<style>{CSS}</style>{body}"

def html_nome():
    return f'<style>{CSS}</style><div class="tag"><span class="pill">ARQUITETO ANFITRIÃO</span><div class="nome">Allan Porto<small>Arquiteto · CAU A166156-6</small></div></div>'

def html_fim(modo):
    if modo == "organico": t1, t2 = "Link na bio", "Guia por R$ 37 até 07/12"
    else: t1, t2 = "Saiba mais", "Toque no botão e veja o guia"
    return f'<style>{CSS}</style><div class="end"></div><div class="endt"><div class="a">{ICON["link"]}</div><b>{t1}</b><span>{t2}</span></div><div class="handle">@allanporto_arquitetura</div>'

def renderizar_pngs(itens):
    cfg = [{"html": h, "out": str(o)} for h, o in itens]
    jp = Path(tempfile.mkdtemp()) / "itens.json"; jp.write_text(json.dumps(cfg), encoding="utf-8")
    r = subprocess.run(["node", str(HERE / "render_png.js"), str(jp)], capture_output=True, text=True)
    if r.returncode != 0: sys.stderr.write(r.stderr[-800:]); raise SystemExit("falha ao gerar imagens")

# 7 ------------------------------------------------------------- cenas com zoom
def kenburns(img, dur, out, zoom_in=True):
    n = int(dur * FPS)
    z = "min(1+0.0009*on,1.16)" if zoom_in else "max(1.16-0.0009*on,1.0)"
    run(["ffmpeg", "-y", "-i", img, "-vf",
         f"scale=2400:-2:force_original_aspect_ratio=increase,crop=2400:2400*{H}/{W},"
         f"zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s={W}x{H}:fps={FPS},"
         f"eq=contrast=1.06:saturation=1.08,vignette=PI/6",
         "-t", f"{dur}", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", out])

def guia_bg(dur, out):
    run(["ffmpeg", "-y", "-f", "lavfi", "-i", f"color=c=0x{ROXO[1:]}:s={W}x{H}:r={FPS}:d={dur}", "-c:v", "libx264", "-pix_fmt", "yuv420p", out])

# 8 ----------------------------------------------------------- som (whoosh)
def whoosh(out):
    run(["ffmpeg", "-y", "-f", "lavfi", "-i", "anoisesrc=color=pink:d=0.5:a=0.6",
         "-af", "highpass=f=500,lowpass=f=7000,afade=t=in:d=0.18,afade=t=out:st=0.18:d=0.32,volume=0.9", "-ar", "48000", out])

# principal ---------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("entrada"); ap.add_argument("--modo", default="organico", choices=["organico", "anuncio"])
    ap.add_argument("--saida", default="saida.mp4"); ap.add_argument("--roteiro", default=None); ap.add_argument("--corrige", default=None); ap.add_argument("--regras", default=None); ap.add_argument("--nome-inicio", type=float, default=0.4); ap.add_argument("--manter", action="store_true")
    a = ap.parse_args()
    global REGRAS_EXTERNAS
    if a.regras: REGRAS_EXTERNAS = json.load(open(a.regras, encoding="utf-8"))
    tmp = Path(tempfile.mkdtemp(prefix="edit_"))
    print("1/6 normalizando"); n = tmp / "n.mp4"; normalizar(a.entrada, n)
    print("2/6 cortando pausas"); segs = segmentos_fala(n, duration(n)); c = tmp / "c.mp4"; cortar(n, segs, c)
    total = duration(c); print(f"   {len(segs)} trechos, {duration(n):.1f}s -> {total:.1f}s")
    print("3/6 transcrevendo"); words = transcrever(c, Path(a.roteiro).read_text(encoding="utf-8") if a.roteiro else None)
    (Path(a.saida).with_suffix(".transcricao.txt")).write_text(" ".join(w["w"] for w in words), encoding="utf-8")
    if a.corrige: words = corrigir_frases(words, json.load(open(a.corrige, encoding="utf-8")))
    (Path(a.saida).with_suffix(".transcricao.txt")).write_text(" ".join(w["w"] for w in words), encoding="utf-8")
    json.dump(words, open(tmp / "words.json", "w"), ensure_ascii=False)
    print("   ", " ".join(w["w"] for w in words)[:300])
    print("4/6 planejando cenas")
    plano = planejar(words, total, a.modo)
    for e in plano: print(f"   {e['start']:.1f}-{e['fim']:.1f}s {e['tipo']}")
    ass = tmp / "leg.ass"; gerar_ass(words, ass, corte=total - 2.4)
    itens, pngs = [], {}
    pngs["nome"] = tmp / "nome.png"; itens.append((html_nome(), pngs["nome"]))
    pngs["fim"] = tmp / "fim.png"; itens.append((html_fim(a.modo), pngs["fim"]))
    for i, e in enumerate(plano):
        if e["tipo"] != "broll":
            e["png"] = tmp / f"o{i}.png"; itens.append((html_overlay(e, a.modo), e["png"]))
    renderizar_pngs(itens)
    print("5/6 montando cenas")
    cl = []
    for i, e in enumerate(plano):
        if e["asset"]:
            d = e["fim"] - e["start"]; v = tmp / f"b{i}.mp4"
            if e["asset"] == "guia":
                bg = tmp / f"bg{i}.mp4"; guia_bg(d, bg)
                # cartão do guia: imagem centralizada sobre fundo roxo
                run(["ffmpeg", "-y", "-i", bg, "-i", ASSETS["guia"], "-filter_complex",
                     f"[1:v]scale=900:-2,format=rgba,pad=iw+36:ih+36:18:18:color=white[g];[0:v][g]overlay=(W-w)/2:(H-h)/2-80,"
                     f"vignette=PI/5", "-t", f"{d}", "-c:v", "libx264", "-pix_fmt", "yuv420p", v])
            else: kenburns(ASSETS[e["asset"]], d, v, zoom_in=(i % 2 == 0))
            e["clip"] = v
    wh = tmp / "wh.wav"; whoosh(wh)
    # grafo de filtros
    inputs = ["-i", c, "-loop", "1", "-framerate", str(FPS), "-t", f"{total:.2f}", "-i", pngs["nome"],
              "-loop", "1", "-framerate", str(FPS), "-t", f"{total:.2f}", "-i", pngs["fim"]]
    k = 3; g = []; last = "[0:v]"
    g.append("[0:v]eq=contrast=1.05:saturation=1.08,unsharp=5:5:0.6[base]"); last = "[base]"
    # cenas
    for i, e in enumerate(plano):
        if "clip" in e:
            inputs += ["-i", e["clip"]]; d = e["fim"] - e["start"]
            g.append(f"[{k}:v]format=yuva420p,fade=t=in:st=0:d=0.18:alpha=1,fade=t=out:st={d-0.18:.2f}:d=0.18:alpha=1,setpts=PTS+{e['start']:.2f}/TB[bk{i}]")
            g.append(f"{last}[bk{i}]overlay=eof_action=pass:shortest=0[ob{i}]"); last = f"[ob{i}]"; e["_k"] = k; k += 1
    # nome nos 3 primeiros segundos
    n0 = a.nome_inicio
    g.append(f"[1:v]format=rgba,fade=t=in:st={n0:.2f}:d=0.25:alpha=1,fade=t=out:st={n0+1.6:.2f}:d=0.3:alpha=1[nm]")
    g.append(f"{last}[nm]overlay=x=0:y='if(lt(t,{n0+0.3:.2f}),40*(1-(t-{n0:.2f})/0.3),0)':enable='between(t,{n0:.2f},{n0+1.9:.2f})'[o_nm]"); last = "[o_nm]"
    # callouts
    for i, e in enumerate(plano):
        if "png" in e:
            inputs += ["-loop", "1", "-framerate", str(FPS), "-t", f"{total:.2f}", "-i", e["png"]]
            s, f_ = e["start"], e["fim"]
            g.append(f"[{k}:v]format=rgba,fade=t=in:st={s:.2f}:d=0.2:alpha=1,fade=t=out:st={f_-0.2:.2f}:d=0.2:alpha=1[ci{i}]")
            g.append(f"{last}[ci{i}]overlay=x=0:y='if(lt(t,{s+0.25:.2f}),70*(1-(t-{s:.2f})/0.25),0)':enable='between(t,{s:.2f},{f_:.2f})'[oc{i}]"); last = f"[oc{i}]"; k += 1
    # legenda e cartão final
    g.append(f"{last}subtitles={ass}:fontsdir=/usr/share/fonts/opentype/inter[ol]"); last = "[ol]"
    ini_fim = total - 2.4
    g.append(f"[2:v]format=rgba,fade=t=in:st={ini_fim:.2f}:d=0.35:alpha=1[fm]")
    g.append(f"{last}[fm]overlay=x=0:y=0:enable='gte(t,{ini_fim:.2f})',format=yuv420p[vout]")
    # áudio: fala + whoosh em cada cena/callout
    whs = [e["start"] for e in plano] + [ini_fim]
    ai = []
    for j, t in enumerate(whs):
        inputs += ["-i", wh]; ai.append(f"[{k}:a]adelay={int(max(0,t-0.1)*1000)}|{int(max(0,t-0.1)*1000)},volume=0.35[w{j}]"); k += 1
    g += ai
    g.append("[0:a]" + "".join(f"[w{j}]" for j in range(len(whs))) + f"amix=inputs={len(whs)+1}:normalize=0:duration=first,alimiter=limit=0.95[aout]")
    run(["ffmpeg", "-y"] + inputs + ["-filter_complex", ";".join(g), "-map", "[vout]", "-map", "[aout]",
         "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-r", str(FPS),
         "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-t", f"{total:.2f}", a.saida])
    print(f"6/6 pronto: {a.saida} ({total:.1f}s)")
    if a.manter: print("temporários em", tmp)

if __name__ == "__main__":
    main()
