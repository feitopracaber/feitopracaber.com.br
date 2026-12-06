import math
import os
import urllib.request
import cairosvg

try:
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    from fontTools.pens.svgPathPen import SVGPathPen

    HAS_FONTTOOLS = True
except ImportError:
    HAS_FONTTOOLS = False


OUTPUT_DIR = "saida_logo"
FONTS_DIR = "fonts_cache"

# Ajuste fino do tamanho do bico extrusor (1.25 = ampliado; aumente para 1.35 se quiser ainda maior)
NOZZLE_SCALE = 1.25

NAVY = "#112B4A"
NAVY_SOFT = "#1E3C5E"
LAYER_STROKE = "#7DB3D6"

OPTICAL_KERN = {
    ("F", "E"): -0.025,
    ("T", "O"): -0.030,
    ("P", "R"): -0.010,
    ("R", "A"): -0.025,
    ("C", "A"): -0.015,
    ("A", "B"): -0.010,
    ("A", "Ç"): -0.020,
    ("Ã", "O"): -0.020,
    ("3", "D"): -0.010,
}


def iso(u, v, z, cx=960.0, cy=462.0):
    """Projeta coordenadas isometricas (u: baixo-direita, v: baixo-esquerda, z: cima)."""
    cos30 = 0.8660254037844386
    sin30 = 0.5
    sx = cx + (u - v) * cos30
    sy = cy + (u + v) * sin30 - z
    return sx, sy


def pts_str(points):
    return " ".join(f"{x:.2f},{y:.2f}" for x, y in points)


def arc_pts(cu, cv, r, deg_start, deg_end, steps=10):
    pts = []
    for i in range(steps + 1):
        ang = math.radians(deg_start + (deg_end - deg_start) * i / steps)
        pts.append((cu + r * math.cos(ang), cv + r * math.sin(ang)))
    return pts


def rounded_rect_uv(u0, v0, u1, v1, r, steps=8):
    """Retorna contorno (u, v) de um retangulo com cantos arredondados."""
    r = min(r, (u1 - u0) * 0.45, (v1 - v0) * 0.45)
    pts = []
    pts.extend(arc_pts(u0 + r, v0 + r, r, 180, 270, steps))
    pts.extend(arc_pts(u1 - r, v0 + r, r, 270, 360, steps))
    pts.extend(arc_pts(u1 - r, v1 - r, r, 0, 90, steps))
    pts.extend(arc_pts(u0 + r, v1 - r, r, 90, 180, steps))
    return pts


def ensure_font_file():
    """Baixa a fonte Nunito (variavel) do repositorio oficial do Google Fonts."""
    os.makedirs(FONTS_DIR, exist_ok=True)
    candidates = [
        (
            "Nunito_wght.ttf",
            "https://raw.githubusercontent.com/google/fonts/main/ofl/nunito/Nunito%5Bwght%5D.ttf",
        ),
        (
            "Poppins-SemiBold.ttf",
            "https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-SemiBold.ttf",
        ),
    ]
    for filename, url in candidates:
        path = os.path.join(FONTS_DIR, filename)
        if os.path.exists(path) and os.path.getsize(path) > 10000:
            return path
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = resp.read()
            if len(data) > 10000:
                with open(path, "wb") as f:
                    f.write(data)
                return path
        except Exception:
            continue
    return None


def text_to_svg_paths(
    text,
    x_anchor,
    y_baseline,
    font_size,
    weight=700,
    letter_spacing=0.0,
    fill=NAVY,
    align="center",
    font_path=None,
):
    """Converte texto em paths vetoriais puros usando fontTools."""
    if not HAS_FONTTOOLS or not font_path or not os.path.exists(font_path):
        anchor = {"center": "middle", "left": "start", "right": "end"}.get(align, "middle")
        return (
            f'<text x="{x_anchor:.2f}" y="{y_baseline:.2f}" text-anchor="{anchor}" '
            f'font-family="Nunito, Quicksand, Poppins, DejaVu Sans, sans-serif" '
            f'font-weight="{weight}" font-size="{font_size}" '
            f'letter-spacing="{letter_spacing}" fill="{fill}">'
            f'{text.replace("&", "&amp;")}</text>'
        )

    tt = TTFont(font_path)
    if "fvar" in tt:
        tt = instantiateVariableFont(tt, {"wght": weight})

    upm = tt["head"].unitsPerEm
    scale = font_size / float(upm)
    cmap = tt.getBestCmap()
    hmtx = tt["hmtx"]
    glyph_set = tt.getGlyphSet()

    glyph_items = []
    cursor_x = 0.0
    prev_ch = None

    for ch in text:
        if prev_ch is not None:
            kern_em = OPTICAL_KERN.get((prev_ch, ch), 0.0)
            cursor_x += kern_em * font_size

        gname = cmap.get(ord(ch))
        if gname is None:
            gname = ".notdef"
        adv, _ = hmtx[gname]

        pen = SVGPathPen(glyph_set)
        glyph_set[gname].draw(pen)
        d = pen.getCommands()
        glyph_items.append((d, cursor_x))

        cursor_x += adv * scale + letter_spacing
        prev_ch = ch

    total_w = max(0.0, cursor_x - letter_spacing)
    if align == "center":
        start_x = x_anchor - total_w / 2.0
    elif align == "right":
        start_x = x_anchor - total_w
    else:
        start_x = x_anchor

    paths = []
    for d, gx in glyph_items:
        if d:
            tx = start_x + gx
            paths.append(
                f'<path d="{d}" transform="translate({tx:.2f},{y_baseline:.2f}) '
                f'scale({scale:.6f},{-scale:.6f})" fill="{fill}"/>'
            )

    return "\n    ".join(paths)


def build_defs():
    return """
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#F5FAFD"/>
      <stop offset="100%" stop-color="#EDF4F9"/>
    </linearGradient>

    <linearGradient id="boxFrontLeftGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E7F4FC"/>
      <stop offset="55%" stop-color="#C3E1F4"/>
      <stop offset="100%" stop-color="#9AC8E6"/>
    </linearGradient>

    <linearGradient id="boxFrontRightGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#E1F1FB"/>
      <stop offset="100%" stop-color="#8FC1E2"/>
    </linearGradient>

    <linearGradient id="innerWallLeft" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#60A3D3"/>
      <stop offset="100%" stop-color="#D4ECFA"/>
    </linearGradient>

    <linearGradient id="innerWallRight" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#488BC0"/>
      <stop offset="100%" stop-color="#B0D6EE"/>
    </linearGradient>

    <linearGradient id="stepTopGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#CBE5F6"/>
    </linearGradient>

    <linearGradient id="stepFrontGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F6FBFE"/>
      <stop offset="55%" stop-color="#D4EBFA"/>
      <stop offset="100%" stop-color="#9FCBE8"/>
    </linearGradient>

    <linearGradient id="nozzleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#96C6E6"/>
      <stop offset="100%" stop-color="#5698CB"/>
    </linearGradient>

    <linearGradient id="nozzleTipGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E3F2FC"/>
      <stop offset="100%" stop-color="#8EC0E3"/>
    </linearGradient>
    """


def build_nozzle_group(cx=960.0, top_apex_y=296.0, scale=NOZZLE_SCALE):
    """Desenha o bico extrusor 3D ampliado com ponta conica de maior destaque."""
    tip_bottom_local = 70.0
    gap_to_frame = 20.0
    ny = top_apex_y - (tip_bottom_local * scale + gap_to_frame)
    return f"""
  <g id="bico-extrusor" transform="translate({cx:.2f}, {ny:.2f}) scale({scale:.3f})">
    <!-- Filamento entrando no topo -->
    <path d="M 2 -94 C 44 -76, -20 -48, 0 -24"
          fill="none" stroke="#5A9DCB" stroke-width="5.2" stroke-linecap="round"/>

    <!-- Hastes laterais do carro de impressao -->
    <line x1="-54" y1="-2" x2="-26" y2="-2" stroke="{NAVY}" stroke-width="4.0" stroke-linecap="round"/>
    <line x1="26" y1="-2" x2="54" y2="-2" stroke="{NAVY}" stroke-width="4.0" stroke-linecap="round"/>

    <!-- Bloco principal do extrusor -->
    <rect x="-26" y="-24" width="26" height="42" rx="2.5" fill="#FFFFFF" stroke="{NAVY}" stroke-width="3.8"/>
    <rect x="0" y="-24" width="26" height="42" rx="2.5" fill="url(#nozzleGrad)" stroke="{NAVY}" stroke-width="3.8"/>

    <!-- Porca sextavada / colar do bico -->
    <rect x="-22" y="18" width="44" height="13" rx="2.5" fill="#D7ECFA" stroke="{NAVY}" stroke-width="3.6"/>
    <line x1="0" y1="18" x2="0" y2="31" stroke="{NAVY}" stroke-width="2.6"/>

    <!-- Ponta conica de impressao ampliada em dois tons -->
    <polygon points="-19,31 19,31 5,70 -5,70" fill="url(#nozzleTipGrad)"/>
    <polygon points="0,31 19,31 5,70 0,70" fill="#6BAAD6"/>
    <polygon points="-19,31 19,31 5,70 -5,70" fill="none" stroke="{NAVY}" stroke-width="3.6" stroke-linejoin="round"/>
    <line x1="-12" y1="51" x2="12" y2="51" stroke="{NAVY}" stroke-width="2.6" stroke-linecap="round"/>
  </g>
    """


def build_frame_and_ruler_group(cx=960.0, cy=462.0):
    """Desenha o nicho isometrico externo e as reguas tecnicas nas bordas."""
    Uf, Vf, Hf = 248.0, 248.0, 166.0

    top_apex = iso(0, 0, Hf, cx, cy)
    top_left = iso(0, Vf, Hf, cx, cy)
    top_right = iso(Uf, 0, Hf, cx, cy)

    bot_back = iso(0, 0, 0, cx, cy)
    bot_left = iso(0, Vf, 0, cx, cy)
    bot_right = iso(Uf, 0, 0, cx, cy)

    ext = 26.0
    l_ext_start = iso(-ext, Vf, 0, cx, cy)
    l_ext_end = iso(Uf + ext, Vf, 0, cx, cy)
    r_ext_start = iso(Uf, Vf + ext, 0, cx, cy)
    r_ext_end = iso(Uf, -ext, 0, cx, cy)
    v_left_top_ext = iso(0, Vf + 22, Hf, cx, cy)
    v_left_bot_ext = iso(0, Vf + 22, 0, cx, cy)

    ticks = []

    n_z = 24
    for i in range(n_z + 1):
        z = (Hf * i) / n_z
        tick_len = 22.0 if i % 5 == 0 else (15.0 if i % 5 == 2 else 10.0)
        p1 = iso(0, Vf + 22, z, cx, cy)
        p2 = iso(-tick_len, Vf + 22, z, cx, cy)
        sw = 2.2 if i % 5 == 0 else 1.5
        ticks.append(
            f'<line x1="{p1[0]:.2f}" y1="{p1[1]:.2f}" x2="{p2[0]:.2f}" y2="{p2[1]:.2f}" '
            f'stroke="{NAVY_SOFT}" stroke-width="{sw}" stroke-linecap="round"/>'
        )

    n_u = 28
    for i in range(n_u + 1):
        u = (Uf * i) / n_u
        tick_len = 24.0 if i % 5 == 0 else (16.0 if i % 5 == 2 else 11.0)
        p1 = iso(u, Vf, 0, cx, cy)
        p2 = iso(u, Vf + tick_len, 0, cx, cy)
        sw = 2.2 if i % 5 == 0 else 1.5
        ticks.append(
            f'<line x1="{p1[0]:.2f}" y1="{p1[1]:.2f}" x2="{p2[0]:.2f}" y2="{p2[1]:.2f}" '
            f'stroke="{NAVY_SOFT}" stroke-width="{sw}" stroke-linecap="round"/>'
        )

    n_v = 28
    for i in range(n_v + 1):
        v = (Vf * i) / n_v
        tick_len = 24.0 if i % 5 == 0 else (16.0 if i % 5 == 2 else 11.0)
        p1 = iso(Uf, v, 0, cx, cy)
        p2 = iso(Uf + tick_len, v, 0, cx, cy)
        sw = 2.2 if i % 5 == 0 else 1.5
        ticks.append(
            f'<line x1="{p1[0]:.2f}" y1="{p1[1]:.2f}" x2="{p2[0]:.2f}" y2="{p2[1]:.2f}" '
            f'stroke="{NAVY_SOFT}" stroke-width="{sw}" stroke-linecap="round"/>'
        )

    back_frame = f"""
  <g id="moldura-e-regua-tras">
    <polygon points="{pts_str([top_apex, top_left, bot_left, bot_back])}" fill="#F8FCFF" stroke="none"/>
    <polygon points="{pts_str([top_apex, top_right, bot_right, bot_back])}" fill="#F1F8FD" stroke="none"/>
    <line x1="{top_apex[0]:.2f}" y1="{top_apex[1]:.2f}" x2="{bot_back[0]:.2f}" y2="{bot_back[1]:.2f}"
          stroke="{NAVY}" stroke-width="2.6"/>
    <polyline points="{pts_str([bot_left, top_left, top_apex, top_right, bot_right])}"
              fill="none" stroke="{NAVY}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"/>
  </g>
    """

    front_ruler = f"""
  <g id="regua-frente">
    <line x1="{v_left_top_ext[0]:.2f}" y1="{v_left_top_ext[1]:.2f}"
          x2="{v_left_bot_ext[0]:.2f}" y2="{v_left_bot_ext[1]:.2f}"
          stroke="{NAVY_SOFT}" stroke-width="2.0" stroke-linecap="round"/>
    <line x1="{l_ext_start[0]:.2f}" y1="{l_ext_start[1]:.2f}"
          x2="{l_ext_end[0]:.2f}" y2="{l_ext_end[1]:.2f}"
          stroke="{NAVY}" stroke-width="2.8" stroke-linecap="round"/>
    <line x1="{r_ext_start[0]:.2f}" y1="{r_ext_start[1]:.2f}"
          x2="{r_ext_end[0]:.2f}" y2="{r_ext_end[1]:.2f}"
          stroke="{NAVY}" stroke-width="2.8" stroke-linecap="round"/>
    {''.join(ticks)}
  </g>
    """
    return back_frame, front_ruler, top_apex[1]


def build_box_group(cx=960.0, cy=462.0):
    """Desenha a caixa 3D arredondada, divisorias internas, camadas e modulo lateral."""
    u0, u1 = 18.0, 212.0
    v0, v1 = 18.0, 234.0
    H = 142.0
    r_out = 16.0
    wall = 11.0
    div_t = 9.0

    nu1 = u0 + 54.0
    nu2 = u0 + 106.0
    n_depth = 24.0
    n_slope = 8.0

    left_arc = arc_pts(u0 + r_out, v1 - r_out, r_out, 135, 90, 8)
    front_arc_l = arc_pts(u1 - r_out, v1 - r_out, r_out, 90, 45, 8)
    front_arc_r = arc_pts(u1 - r_out, v1 - r_out, r_out, 45, 0, 8)
    right_arc = arc_pts(u1 - r_out, v0 + r_out, r_out, 360, 315, 8)

    fl_top_pts = (
        [iso(u, v, H, cx, cy) for u, v in left_arc]
        + [
            iso(nu1, v1, H, cx, cy),
            iso(nu1 + n_slope, v1, H - n_depth, cx, cy),
            iso(nu2 - n_slope, v1, H - n_depth, cx, cy),
            iso(nu2, v1, H, cx, cy),
        ]
        + [iso(u, v, H, cx, cy) for u, v in front_arc_l]
    )
    fl_bot_pts = [iso(u, v, 0, cx, cy) for u, v in reversed(left_arc + front_arc_l)]
    fl_poly = fl_top_pts + fl_bot_pts

    fr_top_pts = [iso(u, v, H, cx, cy) for u, v in (front_arc_r + right_arc)]
    fr_bot_pts = [iso(u, v, 0, cx, cy) for u, v in reversed(front_arc_r + right_arc)]
    fr_poly = fr_top_pts + fr_bot_pts

    fl_layer_lines = []
    fr_layer_lines = []
    for z in range(6, int(H), 6):
        pts_l = [iso(u, v, z, cx, cy) for u, v in (left_arc + front_arc_l)]
        fl_layer_lines.append(
            f'<polyline points="{pts_str(pts_l)}" fill="none" stroke="{LAYER_STROKE}" '
            f'stroke-width="1.8" stroke-opacity="0.8"/>'
        )
        pts_r = [iso(u, v, z, cx, cy) for u, v in (front_arc_r + right_arc)]
        fr_layer_lines.append(
            f'<polyline points="{pts_str(pts_r)}" fill="none" stroke="{LAYER_STROKE}" '
            f'stroke-width="1.6" stroke-opacity="0.7"/>'
        )

    top_outer = [iso(u, v, H, cx, cy) for u, v in rounded_rect_uv(u0, v0, u1, v1, r_out, 8)]

    iu0, iu1 = u0 + wall, u1 - wall
    iv0, iv1 = v0 + wall, v1 - wall
    v_mid = iv0 + (iv1 - iv0) * 0.49
    u_mid = (iu0 + iu1) * 0.50

    compartments = [
        ("comp_top", iu0, iv0, u_mid - div_t / 2.0, v_mid - div_t / 2.0),
        ("comp_right", u_mid + div_t / 2.0, iv0, iu1, v_mid - div_t / 2.0),
        ("comp_front", iu0, v_mid + div_t / 2.0, iu1, iv1),
    ]

    comp_clips = []
    comp_drawings = []
    cavity_depth = 96.0

    for cid, cu0, cv0, cu1, cv1 in compartments:
        rim = [iso(u, v, H, cx, cy) for u, v in rounded_rect_uv(cu0, cv0, cu1, cv1, 5.0, 5)]
        comp_clips.append(
            f'<clipPath id="{cid}_clip"><polygon points="{pts_str(rim)}"/></clipPath>'
        )

        floor_pts = [
            iso(cu0, cv0, H - cavity_depth, cx, cy),
            iso(cu1, cv0, H - cavity_depth, cx, cy),
            iso(cu1, cv1, H - cavity_depth, cx, cy),
            iso(cu0, cv1, H - cavity_depth, cx, cy),
        ]
        w_left = [
            iso(cu0, cv0, H, cx, cy),
            iso(cu0, cv1, H, cx, cy),
            iso(cu0, cv1, H - cavity_depth, cx, cy),
            iso(cu0, cv0, H - cavity_depth, cx, cy),
        ]
        w_right = [
            iso(cu0, cv0, H, cx, cy),
            iso(cu1, cv0, H, cx, cy),
            iso(cu1, cv0, H - cavity_depth, cx, cy),
            iso(cu0, cv0, H - cavity_depth, cx, cy),
        ]
        corner_top = iso(cu0, cv0, H, cx, cy)
        corner_bot = iso(cu0, cv0, H - cavity_depth, cx, cy)

        comp_drawings.append(f"""
    <g clip-path="url(#{cid}_clip)">
      <polygon points="{pts_str(floor_pts)}" fill="#EDF7FD"/>
      <polygon points="{pts_str(w_left)}" fill="url(#innerWallLeft)"/>
      <polygon points="{pts_str(w_right)}" fill="url(#innerWallRight)"/>
      <line x1="{corner_top[0]:.2f}" y1="{corner_top[1]:.2f}"
            x2="{corner_bot[0]:.2f}" y2="{corner_bot[1]:.2f}"
            stroke="{NAVY}" stroke-width="2.0" stroke-opacity="0.65"/>
    </g>
    <polygon points="{pts_str(rim)}" fill="none" stroke="{NAVY}" stroke-width="3.2" stroke-linejoin="round"/>
        """)

    notch_inner_floor = [
        iso(nu1 + n_slope, v1, H - n_depth, cx, cy),
        iso(nu2 - n_slope, v1, H - n_depth, cx, cy),
        iso(nu2 - n_slope, iv1, H - n_depth, cx, cy),
        iso(nu1 + n_slope, iv1, H - n_depth, cx, cy),
    ]
    notch_inner_side = [
        iso(nu1, v1, H, cx, cy),
        iso(nu1 + n_slope, v1, H - n_depth, cx, cy),
        iso(nu1 + n_slope, iv1, H - n_depth, cx, cy),
        iso(nu1, iv1, H, cx, cy),
    ]
    notch_top_gap = [
        iso(nu1, v1 + 2, H, cx, cy),
        iso(nu2, v1 + 2, H, cx, cy),
        iso(nu2, iv1 - 1, H, cx, cy),
        iso(nu1, iv1 - 1, H, cx, cy),
    ]

    su0, su1 = u1 - 2.0, u1 + 32.0
    sv0, sv1 = v0 + 6.0, v1 - 14.0
    Hs = 64.0

    step_top = [
        iso(su0, sv0, Hs, cx, cy),
        iso(su1, sv0, Hs, cx, cy),
        iso(su1, sv1, Hs, cx, cy),
        iso(su0, sv1, Hs, cx, cy),
    ]
    step_right = [
        iso(su1, sv0, Hs, cx, cy),
        iso(su1, sv1, Hs, cx, cy),
        iso(su1, sv1, 0, cx, cy),
        iso(su1, sv0, 0, cx, cy),
    ]
    step_front_cap = [
        iso(su0, sv1, Hs, cx, cy),
        iso(su1, sv1, Hs, cx, cy),
        iso(su1, sv1, 0, cx, cy),
        iso(su0, sv1, 0, cx, cy),
    ]

    front_seam_top = iso(u1 - r_out + r_out * 0.7071, v1 - r_out + r_out * 0.7071, H, cx, cy)
    front_seam_bot = iso(u1 - r_out + r_out * 0.7071, v1 - r_out + r_out * 0.7071, 0, cx, cy)

    extra_defs = f"""
    <clipPath id="flClip"><polygon points="{pts_str(fl_poly)}"/></clipPath>
    <clipPath id="frClip"><polygon points="{pts_str(fr_poly)}"/></clipPath>
    {''.join(comp_clips)}
    """

    box_svg = f"""
  <g id="caixa-organizadora-3d">
    <polygon points="{pts_str(top_outer)}" fill="#F7FBFE" stroke="{NAVY}" stroke-width="3.8" stroke-linejoin="round"/>
    {''.join(comp_drawings)}

    <polygon points="{pts_str(notch_top_gap)}" fill="#EDF7FD"/>
    <polygon points="{pts_str(notch_inner_floor)}" fill="#E7F4FC" stroke="{NAVY}" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="{pts_str(notch_inner_side)}" fill="#8ABFE2" stroke="{NAVY}" stroke-width="2.6" stroke-linejoin="round"/>

    <polygon points="{pts_str(fr_poly)}" fill="url(#boxFrontRightGrad)"/>
    <g clip-path="url(#frClip)">
      {''.join(fr_layer_lines)}
    </g>
    <polygon points="{pts_str(fr_poly)}" fill="none" stroke="{NAVY}" stroke-width="3.8" stroke-linejoin="round"/>

    <polygon points="{pts_str(fl_poly)}" fill="url(#boxFrontLeftGrad)"/>
    <g clip-path="url(#flClip)">
      {''.join(fl_layer_lines)}
    </g>
    <polygon points="{pts_str(fl_poly)}" fill="none" stroke="{NAVY}" stroke-width="3.8" stroke-linejoin="round"/>

    <line x1="{front_seam_top[0]:.2f}" y1="{front_seam_top[1]:.2f}"
          x2="{front_seam_bot[0]:.2f}" y2="{front_seam_bot[1]:.2f}"
          stroke="{NAVY}" stroke-width="2.4" stroke-opacity="0.35"/>

    <polygon points="{pts_str(step_top)}" fill="url(#stepTopGrad)" stroke="{NAVY}" stroke-width="3.5" stroke-linejoin="round"/>
    <polygon points="{pts_str(step_right)}" fill="url(#stepFrontGrad)" stroke="{NAVY}" stroke-width="3.5" stroke-linejoin="round"/>
    <polygon points="{pts_str(step_front_cap)}" fill="#7DB5DA" stroke="{NAVY}" stroke-width="3.5" stroke-linejoin="round"/>
  </g>
    """
    return extra_defs, box_svg


def wrap_svg(viewbox, width, height, defs_body, content_body):
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="{viewbox}" width="{width}" height="{height}">
  <defs>
    {defs_body}
  </defs>
  {content_body}
</svg>
"""


def save_asset(name, svg_code, png_w, png_h):
    svg_path = os.path.join(OUTPUT_DIR, f"{name}.svg")
    png_path = os.path.join(OUTPUT_DIR, f"{name}.png")
    with open(svg_path, "w", encoding="utf-8") as f:
        f.write(svg_code)
    cairosvg.svg2png(
        bytestring=svg_code.encode("utf-8"),
        write_to=png_path,
        output_width=png_w,
        output_height=png_h,
    )
    print(f"Gerado: {svg_path} e {png_path} ({png_w}x{png_h})")


def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    font_path = ensure_font_file()
    if font_path and HAS_FONTTOOLS:
        print(f"Fonte vetorial ativa: {font_path}")
    else:
        print("Aviso: fontTools indisponivel ou sem internet; usando tag <text> padrao.")

    cx, cy = 960.0, 462.0
    base_defs = build_defs()
    frame_back, ruler_front, top_apex_y = build_frame_and_ruler_group(cx, cy)
    box_defs, box_svg = build_box_group(cx, cy)
    nozzle_svg = build_nozzle_group(cx, top_apex_y, scale=NOZZLE_SCALE)

    all_defs = base_defs + box_defs

    title_svg = f"""
  <g id="titulo-principal">
    {text_to_svg_paths("FEITO PRA CABER", 960.0, 870.0, 96.0, weight=700, letter_spacing=3.5, fill=NAVY, align="center", font_path=font_path)}
  </g>
    """

    subtitle_svg = f"""
  <g id="subtitulo">
    {text_to_svg_paths("IMPRESSÃO 3D & ORGANIZAÇÃO", 960.0, 940.0, 40.0, weight=500, letter_spacing=4.2, fill=NAVY, align="center", font_path=font_path)}
  </g>
    """

    full_icon_content = frame_back + box_svg + ruler_front + nozzle_svg

    # 1. Logo completa 4K (com fundo clean)
    svg_full_bg = wrap_svg(
        "0 0 1920 1080",
        1920,
        1080,
        all_defs,
        f'<rect width="1920" height="1080" fill="url(#bgGrad)"/>{full_icon_content}{title_svg}{subtitle_svg}',
    )
    save_asset("01_logo_completa_4k_fundo", svg_full_bg, 3840, 2160)

    # 2. Logo completa 4K (fundo transparente)
    svg_full_transp = wrap_svg(
        "0 0 1920 1080",
        1920,
        1080,
        all_defs,
        f"{full_icon_content}{title_svg}{subtitle_svg}",
    )
    save_asset("02_logo_completa_4k_transparente", svg_full_transp, 3840, 2160)

    # 3. Apenas icone completo superior (quadrado para perfil de redes sociais e favicon)
    svg_icon_full = wrap_svg(
        "585 30 750 750",
        1024,
        1024,
        all_defs,
        full_icon_content,
    )
    save_asset("03_icone_completo_transparente", svg_icon_full, 2048, 2048)

    # 4. Icone minimalista (apenas caixa 3D + bico, sem regua e moldura)
    svg_icon_min = wrap_svg(
        "610 30 700 700",
        1024,
        1024,
        all_defs,
        box_svg + nozzle_svg,
    )
    save_asset("04_icone_caixa_minimalista", svg_icon_min, 2048, 2048)

    # 5. Apenas bico extrusor (enquadramento ajustado para a escala 1.25)
    svg_nozzle_only = wrap_svg(
        "825 40 270 270",
        512,
        512,
        all_defs,
        nozzle_svg,
    )
    save_asset("05_bico_extrusor", svg_nozzle_only, 1024, 1024)

    # 6. Apenas titulo principal (ideal para cabecalho / navbar do site)
    svg_title_only = wrap_svg(
        "410 770 1100 130",
        1100,
        130,
        all_defs,
        title_svg,
    )
    save_asset("06_titulo_principal", svg_title_only, 3300, 390)

    # 7. Titulo + subtitulo (ideal para assinaturas, rodapes e embalagens)
    svg_title_sub = wrap_svg(
        "410 770 1100 210",
        1100,
        210,
        all_defs,
        title_svg + subtitle_svg,
    )
    save_asset("07_titulo_e_subtitulo", svg_title_sub, 3300, 630)

    # 8. Versao horizontal (icone a esquerda + texto a direita)
    horiz_title = text_to_svg_paths(
        "FEITO PRA CABER", 435.0, 210.0, 88.0, weight=700, letter_spacing=3.0, fill=NAVY, align="left", font_path=font_path
    )
    horiz_sub = text_to_svg_paths(
        "IMPRESSÃO 3D & ORGANIZAÇÃO", 439.0, 274.0, 36.0, weight=500, letter_spacing=3.8, fill=NAVY, align="left", font_path=font_path
    )
    horiz_content = f"""
  <g transform="translate(-294, -7) scale(0.52)">
    {full_icon_content}
  </g>
  <g id="texto-horizontal">
    {horiz_title}
    {horiz_sub}
  </g>
    """
    svg_horiz = wrap_svg("0 0 1560 400", 1560, 400, all_defs, horiz_content)
    save_asset("08_logo_horizontal", svg_horiz, 3120, 800)


if __name__ == "__main__":
    main()