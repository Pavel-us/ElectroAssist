#!/usr/bin/env python3
"""Сборка структурированной базы ПУЭ из HTML-глав en-res.ru.

    python3 data/pue/import_pue.py <source_dir> <out_dir>

<source_dir> содержит сохранённые HTML-страницы глав (pue-glava-*.html,
pue-prilozhenie-*.html) и PDF для сверки. Скрипт извлекает:
- главы 1.1…7.10 и приложения, пункты, заголовки, таблицы с rowspan/colspan;
- картинки/формулы переносит в src/pue-assets/ (без внешних URL в клиенте);
- привязки к расчётам из старого pue-reference.js передаются через links.json.

Результат: data/pue/pue_db.json (нормализованный исходник).
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import re
import shutil
import sys
import subprocess
import urllib.request
from collections import OrderedDict

from bs4 import BeautifulSoup, NavigableString, Tag

ROOT = pathlib.Path(__file__).resolve().parents[2]
DEFAULT_SOURCE = pathlib.Path('/dev/shm/user-temp/opencode/pue_source')
OLD_LINKS = pathlib.Path('/tmp/old_pue_links.json')

SECTION_TITLES = {
    '1': 'Общие правила',
    '2': 'Канализация электроэнергии',
    '3': 'Защита и автоматика',
    '4': 'Распределительные устройства и подстанции',
    '5': 'Электросиловые установки',
    '6': 'Электрическое освещение',
    '7': 'Электрооборудование специальных установок',
}
EDITION_6 = {'1.3', '1.4', '1.5', '1.6', '2.1', '2.2', '2.3', '3.1', '3.2', '3.3', '3.4', '4.3', '4.4', '5.1', '5.2', '5.3', '5.4', '5.5', '5.6', '7.3', '7.4', '7.7'}
EDITION_7 = {'1.1', '1.2', '1.7', '1.8', '1.9', '2.4', '2.5', '4.1', '4.2', '6.1', '6.2', '6.3', '6.4', '6.5', '6.6', '7.1', '7.2', '7.5', '7.6', '7.10'}

# Связи «глава -> расчёты» для новых глав (для старых глав берутся старые привязки).
CHAPTER_TOOLS = {
    '1.1': ['quick', 'power', 'cable_sizing_full'],
    '1.2': ['power', 'quick', 'comp', 'cable_sizing_full'],
    '1.3': ['cable_sizing_full', 'cable_ampacity_correct', 'cablebywire', 'cablebybreaker', 'quick', 'cable_protect', 'cablethermal', 'bare_wire_ampacity_pue', 'vl_min_section_pue', 'vl_corona_diameter_pue'],
    '1.4': ['short', 'cablesc', 'cablethermal', 'mccb_calibration_csa_5_16', 'selectivity_check'],
    '1.5': ['meter', 'energy'],
    '1.6': ['rtd', 'tc', 'ntc', 'kty84', 'insul', 'loop'],
    '1.7': ['earth', 'earth_electrode_min_pue', 'loop', 'loop2', 'uzosel', 'uzotest', 'rcd_type_select', 'protect', 'cable_protect', 'fire_zone_ip_pue'],
    '1.8': ['insul', 'insnorm'],
    '1.9': ['insul', 'insnorm'],
    '2.1': ['cable_sizing_full', 'conduitfill', 'cable_gland_select', 'cable_protect'],
    '2.2': ['busbar', 'busbarcalc', 'busbar_package_box_pue'],
    '2.3': ['cable_sizing_full', 'cablethermal', 'cablesc', 'cablebybreaker', 'cable_ampacity_correct'],
    '2.4': ['vl_min_section_pue', 'vl_corona_diameter_pue', 'vl_earthing_limit_pue', 'cablebywire', 'quick'],
    '2.5': ['vl_min_section_pue', 'vl_corona_diameter_pue', 'vl_earthing_limit_pue', 'cablebywire'],
    '3.1': ['motor_mpcb_select', 'motor_fuse_select', 'mcb', 'selectivity_check', 'cable_protect', 'loop'],
    '3.2': ['selectivity_check', 'short'],
    '3.3': ['selectivity_check'],
    '3.4': ['instrument_cable_check', 'loop_voltage_budget', 'rs485_modbus_timing'],
    '4.1': ['mcb', 'selectivity_check'],
    '4.2': ['short', 'selectivity_check'],
    '4.3': ['vfd', 'vfd_filter_select', 'vfdreactor'],
    '4.4': ['battery_runtime', 'asu_dc_ups_select'],
    '5.1': ['motor', 'motor_select'],
    '5.2': ['motor', 'power'],
    '5.3': ['motor', 'motor_select', 'motor_starter_select', 'thermal_relay_select', 'motor_mpcb_select', 'motor_fuse_select', 'motor_coordination_check'],
    '5.4': ['motor', 'motor_starter_select'],
    '5.5': ['motor', 'motor_starter_select'],
    '5.6': ['comp', 'capacitor_kvar'],
    '6.1': ['emergency_lighting'],
    '6.2': ['emergency_lighting', 'power'],
    '6.3': ['emergency_lighting', 'power'],
    '6.4': ['power'],
    '6.5': ['power'],
    '6.6': ['power'],
    '7.1': ['cable_sizing_full', 'rcd_type_select', 'mcb', 'loop', 'uzosel', 'earth'],
    '7.2': ['cable_sizing_full', 'selectivity_check'],
    '7.3': ['fire_zone_ip_pue', 'cable_gland_select', 'ip_ex_reference'],
    '7.4': ['fire_zone_ip_pue', 'cable_sizing_full', 'cable_gland_select'],
    '7.5': ['power', 'heater'],
    '7.6': ['vfd', 'power'],
    '7.7': ['cable_sizing_full', 'power'],
    '7.10': ['power', 'battery_runtime'],
}

APPENDIX_ORDER = [
    ('app-2.3-2.5', 'Приложение к главам 2.3, 2.4, 2.5. Требования к информационным знакам и их установке', 'pue-prilozhenie-k-glavam-2-3-2-4-2-5.html.html'),
    ('app-7.3-1', 'Приложение 1 (справочное) к гл. 7.3. Категории и группы взрывоопасных смесей по ПИВРЭ и ПИВЭ', 'pue-prilozhenie-1-k-gl-7-3.html.html'),
    ('app-7.3-2', 'Приложение 2 (справочное) к гл. 7.3. Маркировка взрывозащищенного электрооборудования по ПИВРЭ', 'pue-prilozhenie-2-k-gl-7-3.html.html'),
    ('app-7.3-3', 'Приложение 3 (справочное) к гл. 7.3. Маркировка взрывозащищенного электрооборудования по ПИВЭ', 'pue-prilozhenie-3-k-gl-7-3.html.html'),
]

ASSETS = {}


def clean_text(node):
    txt = node.get_text(' ', strip=True) if hasattr(node, 'get_text') else str(node)
    txt = re.sub(r'\s+', ' ', txt).strip()
    return txt


def ensure_asset(url, assets_dir):
    if url in ASSETS:
        return ASSETS[url]
    ext = pathlib.Path(url.split('?')[0]).suffix.lower() or '.png'
    if ext not in ('.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'):
        ext = '.png'
    key = hashlib.sha1(url.encode('utf-8')).hexdigest()[:12]
    name = key + ext
    target = assets_dir / name
    if not target.exists():
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = resp.read()
            target.write_bytes(data)
        except Exception as exc:  # noqa: BLE001
            ASSETS[url] = None
            return None
    ASSETS[url] = 'pue-assets/' + name
    return ASSETS[url]


def clean_element(node, assets_dir):
    """Возвращает безопасный HTML-фрагмент: только текст, базовые теги и локальные картинки."""
    if isinstance(node, NavigableString):
        return str(node)
    if not isinstance(node, Tag):
        return ''
    name = node.name.lower()
    if name in ('script', 'style', 'noscript', 'iframe', 'form'):
        return ''
    if name == 'br':
        return '<br>'
    if name == 'img':
        src = node.get('data-lazy-src') or node.get('data-src') or node.get('src') or ''
        if not src.startswith('http'):
            nested = node.find('img')
            if nested:
                src = nested.get('data-lazy-src') or nested.get('data-src') or nested.get('src') or ''
        if src.startswith('http'):
            local = ensure_asset(src, assets_dir)
            if local:
                alt = node.get('alt') or ''
                return f'<img class="pue-img" src="{local}" alt="{re.sub(chr(34), "", alt)[:120]}" loading="lazy">'
        return '<span class="pue-img-missing">[рисунок]</span>'
    if name == 'table':
        return clean_table_html(node, assets_dir)
    if name in ('strong', 'b'):
        return '<strong>' + ''.join(clean_element(c, assets_dir) for c in node.children) + '</strong>'
    if name in ('em', 'i'):
        return '<em>' + ''.join(clean_element(c, assets_dir) for c in node.children) + '</em>'
    if name in ('sup', 'sub', 'u'):
        return f'<{name}>' + ''.join(clean_element(c, assets_dir) for c in node.children) + f'</{name}>'
    if name in ('ol', 'ul'):
        items = []
        for li in node.find_all('li', recursive=False):
            items.append('<li>' + ''.join(clean_element(c, assets_dir) for c in li.children).strip() + '</li>')
        return f'<{name}>' + ''.join(items) + f'</{name}>'
    if name == 'li':
        return ''.join(clean_element(c, assets_dir) for c in node.children)
    if name in ('p', 'div', 'span', 'a', 'small', 'big', 'font', 'center'):
        return ''.join(clean_element(c, assets_dir) for c in node.children)
    return ''.join(clean_element(c, assets_dir) for c in node.children)


def clean_table_html(table, assets_dir):
    out = ['<table class="pue-table">']
    caption = table.find('caption')
    for part in ('thead', 'tbody', 'tfoot'):
        sec = table.find(part)
        if sec:
            out.append(f'<{part}>' + clean_rows(sec, assets_dir) + f'</{part}>')
    if len(out) == 1:
        out.append('<tbody>' + clean_rows(table, assets_dir) + '</tbody>')
    out.append('</table>')
    return ''.join(out)


def clean_rows(section, assets_dir):
    out = []
    for tr in section.find_all('tr', recursive=False):
        cells = []
        for cell in tr.find_all(['td', 'th'], recursive=False):
            tag = cell.name.lower()
            attrs = []
            for a in ('rowspan', 'colspan'):
                val = cell.get(a)
                if val and str(val).isdigit() and int(val) > 1:
                    attrs.append(f' {a}="{int(val)}"')
            html = ''.join(clean_element(c, assets_dir) for c in cell.children).strip()
            cells.append(f'<{tag}{"".join(attrs)}>{html}</{tag}>')
        if cells:
            out.append('<tr>' + ''.join(cells) + '</tr>')
    return ''.join(out)


def table_rows_text(table):
    rows = []
    for tr in table.find_all('tr'):
        cells = [clean_text(c) for c in tr.find_all(['td', 'th'], recursive=False)]
        if cells:
            rows.append(' | '.join(cells))
    return rows


def extract_blocks(html_file, assets_dir, old_links):
    soup = BeautifulSoup(html_file.read_text(encoding='utf-8'), 'html.parser')
    content = soup.find(id='content')
    if not content:
        content = soup.select_one('.blog-lg-area-left .inner') or soup.select_one('.blog-lg-area-left') or soup.select_one('.entry-content')
    if not content:
        raise RuntimeError('no content container in %s' % html_file)
    blocks = []
    paragraphs = []
    tables = []
    state = {'current': None, 'pending_caption': None}
    chapter_id = None
    m = re.search(r'pue-glava-(\d+)-(\d+)', html_file.name)
    if m:
        chapter_id = f'{m.group(1)}.{m.group(2)}'
    title = clean_text(soup.find('title')) if soup.find('title') else ''
    title = re.sub(r'^ПУЭ:\s*', '', title).strip()
    title = re.sub(r'^Глава\s+[\d.]+\s*\.?\s*', '', title).strip()
    for bad in content.select('.col-md-12, .row, .wpcf7, .sharedaddy, .jp-relatedposts, .yarpp-related, .page-builder, .container'):
        bad.decompose()

    def add_table(tbl_tag, pending_caption):
        tbl_html = clean_table_html(tbl_tag, assets_dir)
        cap = pending_caption or ''
        tbl_id = None
        if cap:
            mm = re.search(r'Таблица\s+([ПA-ZА-Яа-я]?\d+(?:\.\d+)+|\d+)(?:\.|\s|$)', cap, re.I)
            if mm:
                tbl_id = mm.group(1).rstrip('.')
        if not tbl_id:
            tbl_id = f'{chapter_id or "app"}-t{len(tables) + 1}'
        old = old_links.get('tables', {}).get(tbl_id, {})
        tbl = {'type': 'table', 'id': tbl_id, 'caption': cap or (old.get('cap') or ''), 'html': tbl_html,
               'rows': table_rows_text(tbl_tag), 'text': clean_text(tbl_tag),
               'tools': list(old.get('tools') or []), 'impl': old.get('impl')}
        blocks.append(tbl)
        tables.append(tbl)
        state['pending_caption'] = None
        state['current'] = None

    def walk(node):
        for child in list(node.children):
            if isinstance(child, NavigableString):
                continue
            if not isinstance(child, Tag):
                continue
            name = child.name.lower()
            cls = ' '.join(child.get('class') or [])
            if name in ('script', 'style', 'noscript', 'iframe', 'form') or 'wpcf7' in cls or 'sharedaddy' in cls:
                continue
            if name in ('h1', 'h2', 'h3', 'h4', 'h5'):
                txt = clean_text(child)
                if not txt:
                    continue
                if chapter_id and re.match(r'^ПУЭ:\s*Глава', txt):
                    continue
                if chapter_id and re.match(r'^Глава\s+' + re.escape(chapter_id) + r'\b', txt):
                    continue
                if re.match(r'^Таблица\s+', txt, re.I):
                    state['pending_caption'] = txt
                    state['current'] = None
                    continue
                blocks.append({'type': 'heading', 'level': int(name[1]), 'text': txt})
                state['current'] = None
            elif name == 'p':
                txt = clean_text(child)
                if not txt:
                    html = clean_element(child, assets_dir).strip()
                    if html:
                        blocks.append({'type': 'html', 'html': html, 'text': '[рисунок]'})
                    continue
                if re.match(r'^Таблица\s+', txt, re.I) and len(txt) > 20 and not txt.endswith('.'):
                    state['pending_caption'] = txt
                    state['current'] = None
                    continue
                strong = child.find('strong')
                if strong and clean_text(strong) == txt and len(txt) < 120:
                    blocks.append({'type': 'heading', 'level': 3, 'text': txt})
                    state['current'] = None
                    continue
                num_match = re.match(r'^(\d+\.\d+\.\d+)\.?\s*', txt)
                html = clean_element(child, assets_dir).strip()
                if num_match:
                    n = num_match.group(1)
                    tools = list(old_links.get('paragraphs', {}).get(n, []))
                    p = {'type': 'paragraph', 'n': n, 'html': html, 'text': txt, 'tools': tools,
                         'k': 'n' if (not chapter_id or n.startswith(chapter_id + '.')) else ''}
                    blocks.append(p)
                    paragraphs.append(p)
                    state['current'] = p
                else:
                    if state['current'] is not None:
                        state['current']['html'] += '<br><br>' + html
                        state['current']['text'] += ' ' + txt
                    else:
                        blocks.append({'type': 'paragraph', 'n': None, 'html': html, 'text': txt, 'tools': [], 'k': ''})
            elif name == 'table':
                add_table(child, state['pending_caption'])
            elif name in ('div', 'section', 'article'):
                if child.find('table') and 'overflower' in cls:
                    add_table(child.find('table'), state['pending_caption'])
                    continue
                # wrapper with block-level children -> recurse
                if child.find(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'table', 'ol', 'ul', 'div', 'section']):
                    walk(child)
                    continue
                html = clean_element(child, assets_dir).strip()
                txt = clean_text(child)
                if html and txt:
                    if state['current'] is not None and len(html) < 20000:
                        state['current']['html'] += '<br><br>' + html
                        state['current']['text'] += ' ' + txt
                    else:
                        blocks.append({'type': 'note', 'html': html, 'text': txt})
            elif name in ('ol', 'ul'):
                html = clean_element(child, assets_dir).strip()
                txt = clean_text(child)
                if html:
                    if state['current'] is not None:
                        state['current']['html'] += html
                        state['current']['text'] += ' ' + txt
                    else:
                        blocks.append({'type': 'list', 'html': html, 'text': txt})
            elif name == 'img':
                html = clean_element(child, assets_dir)
                if state['current'] is not None:
                    state['current']['html'] += html
                else:
                    blocks.append({'type': 'html', 'html': html, 'text': '[рисунок]'})

    walk(content)
    return blocks, paragraphs, tables, title

def extract_pdf_paragraphs(pdf_path, chapter_id, next_chapter_id):
    """Извлекает абзацы главы из PDF (текстовый слой, без -layout) для добора пропусков HTML."""
    if not pdf_path.exists():
        return []
    try:
        out = subprocess.check_output(['pdftotext', str(pdf_path), '-'], stderr=subprocess.DEVNULL)
    except Exception:
        return []
    text = out.decode('utf-8', 'replace')
    lines = text.splitlines()
    start_re = re.compile(r'^\s*' + re.escape(chapter_id) + r'\.1\.\s')
    start = None
    for i, line in enumerate(lines):
        if start_re.match(line) and not re.search(r'\.\s*\.\s*\.', line):
            start = i; break
    if start is None:
        return []
    end = len(lines)
    if next_chapter_id:
        end_re = re.compile(r'^\s*' + re.escape(next_chapter_id) + r'\.1\.\s')
        for i in range(start + 1, len(lines)):
            if end_re.match(lines[i]) and not re.search(r'\.\s*\.\s*\.', lines[i]):
                end = i; break
    num_re = re.compile(r'^\s*(' + re.escape(chapter_id) + r'\.(\d+))\.\s*(.*)$')
    paragraphs = []
    cur = None
    for raw in lines[start:end]:
        line = raw.strip()
        if not line:
            continue
        if re.match(r'^\d{1,3}$', line) or line == 'ПУЭ':
            continue
        m = num_re.match(raw)
        if m:
            if cur: paragraphs.append(cur)
            cur = {'n': m.group(1), 'text': (m.group(3) or '').strip()}
        elif cur is not None:
            cur['text'] += (' ' if not cur['text'].endswith('-') else '') + line
    if cur: paragraphs.append(cur)
    cleaned = []
    for p in paragraphs:
        t = re.sub(r'\s+', ' ', p['text']).strip()
        t = re.sub(r'(\w)- (\w)', r'\1\2', t)
        if len(t) >= 5:
            cleaned.append({'n': p['n'], 'text': t})
    return cleaned

def chapter_next_id(cid, all_ids):
    if cid not in all_ids:
        return None
    i = all_ids.index(cid)
    return all_ids[i + 1] if i + 1 < len(all_ids) else None


def norm_cmp(t):
    return re.sub(r'[^a-zа-я0-9]+', '', t.lower().replace('ё', 'е'))


def main():
    source = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SOURCE
    out_dir = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'data/pue'
    src_dir = ROOT / 'src'
    assets_dir = src_dir / 'pue-assets'
    assets_dir.mkdir(parents=True, exist_ok=True)
    old_links = json.loads(OLD_LINKS.read_text(encoding='utf-8')) if OLD_LINKS.exists() else {'paragraphs': {}, 'tables': {}}

    chapters = []
    # chapter pages sorted by numeric chapter id
    files = list(source.glob('pue-glava-*.html'))
    def chap_key(path):
        m = re.search(r'pue-glava-(\d+)-(\d+)', path.name)
        return (int(m.group(1)), int(m.group(2))) if m else (99, 0)
    sorted_files = sorted(files, key=chap_key)
    all_ids = []
    for path in sorted_files:
        m = re.search(r'pue-glava-(\d+)-(\d+)', path.name)
        all_ids.append(f'{m.group(1)}.{m.group(2)}')
    pdf_path = source / 'pue.pdf'
    for path in sorted_files:
        m = re.search(r'pue-glava-(\d+)-(\d+)', path.name)
        cid = f'{m.group(1)}.{m.group(2)}'
        blocks, paragraphs, tables, title = extract_blocks(path, assets_dir, old_links)
        default_tools = CHAPTER_TOOLS.get(cid, [])
        # PDF fallback: pull numbered paragraphs missing in HTML; replace chapter if HTML empty.
        pdf_paras = extract_pdf_paragraphs(pdf_path, cid, chapter_next_id(cid, all_ids))
        if pdf_paras:
            html_by_n = {p['n']: p for p in paragraphs if p.get('n')}
            missing = [pp for pp in pdf_paras if pp['n'] not in html_by_n]
            if len(paragraphs) < max(3, len(pdf_paras) * 0.25):
                # HTML has almost no real paragraphs (e.g. broken page 5.3): use PDF text blocks
                new_blocks = []
                for pp in pdf_paras:
                    html = pp['text'].replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
                    p = {'type': 'paragraph', 'n': pp['n'], 'html': html, 'text': pp['text'], 'tools': list(old_links.get('paragraphs', {}).get(pp['n'], [])), 'k': 'n'}
                    new_blocks.append(p)
                    paragraphs.append(p)
                blocks = new_blocks + [b for b in blocks if b['type'] in ('table', 'heading')]
            elif missing and len(missing) > 10 and len(blocks) > 100:
                # HTML содержит большой объём неразмеченных блоков (например, гл. 1.8):
                # не дублируем текст из PDF, оставляем HTML-структуру с таблицами.
                missing = []
            elif missing:
                # Try to attach numbers to unnumbered HTML paragraphs by text match first
                for pp in missing[:]:
                    key = norm_cmp(pp['text'])[:70]
                    if not key:
                        continue
                    matched = False
                    for b in blocks:
                        if b.get('type') == 'paragraph' and not b.get('n') and key and key[:45] in norm_cmp(b.get('text', '')):
                            b['n'] = pp['n']; b['k'] = 'n'
                            b['tools'] = list(old_links.get('paragraphs', {}).get(pp['n'], default_tools))
                            paragraphs.append(b); missing.remove(pp); matched = True; break
                    if matched:
                        continue
                # Insert remaining missing paragraphs in numeric order
                for pp in missing:
                    html = pp['text'].replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
                    p = {'type': 'paragraph', 'n': pp['n'], 'html': html, 'text': pp['text'], 'tools': list(old_links.get('paragraphs', {}).get(pp['n'], [])), 'k': 'n'}
                    # find next numbered paragraph with larger numeric suffix and insert before its block
                    suffix = int(pp['n'].split('.')[-1])
                    pos = len(blocks)
                    for bi, b in enumerate(blocks):
                        if b.get('type') == 'paragraph' and b.get('n') and b['n'].startswith(cid + '.'):
                            try:
                                if int(b['n'].split('.')[-1]) > suffix:
                                    pos = bi; break
                            except ValueError:
                                pass
                    blocks.insert(pos, p)
                    paragraphs.append(p)
        # ensure tool links: paragraphs use verified old links; tables get chapter defaults
        for p in paragraphs:
            if not p.get('tools'):
                p['tools'] = list(old_links.get('paragraphs', {}).get(p.get('n'), []))
        for t in tables:
            if not t.get('tools'):
                t['tools'] = list(default_tools)
        chapters.append({
            'id': cid,
            'title': title or cid,
            'section': cid.split('.')[0],
            'sectionTitle': SECTION_TITLES.get(cid.split('.')[0], ''),
            'edition': '7' if cid in EDITION_7 else ('6' if cid in EDITION_6 else ''),
            'type': 'chapter',
            'blocks': blocks,
            'chapterTools': list(default_tools),
            'sourceFile': path.name.replace('.html.html', '.html'),
        })
        print('parsed', cid, 'blocks', len(blocks), 'paras', len(paragraphs), 'tables', len(tables), 'pdf', len(pdf_paras))

    for aid, atitle, fname in APPENDIX_ORDER:
        path = source / fname
        if not path.exists():
            continue
        blocks, paragraphs, tables, _ = extract_blocks(path, assets_dir, {'paragraphs': {}, 'tables': {}})
        # Strip redundant title heading "ПУЭ: Приложение..." from content
        blocks = [b for b in blocks if not (b.get('type') == 'heading' and re.match(r'^ПУЭ:\s*Приложение', b.get('text', '')))]
        chapters.append({
            'id': aid, 'title': atitle, 'section': 'app', 'sectionTitle': 'Приложения',
            'edition': '', 'type': 'appendix', 'blocks': blocks,
            'sourceFile': fname.replace('.html.html', '.html'),
        })
        print('parsed', aid, 'blocks', len(blocks), 'paras', len(paragraphs), 'tables', len(tables))

    # Compact storage: flat lists are derived by emitter; here only chapters + stats.
    all_paragraphs = [b for ch in chapters for b in ch['blocks'] if b['type'] == 'paragraph']
    all_tables = [b for ch in chapters for b in ch['blocks'] if b['type'] == 'table']
    for ch in chapters:
        for b in ch['blocks']:
            b['chapter'] = ch['id']

    db = {
        'schemaVersion': 2,
        'meta': {
            'title': 'Правила устройства электроустановок (ПУЭ). Действующие главы 6-го и 7-го изданий',
            'sourceName': 'en-res.ru — ПУЭ, актуальная версия (сводная публикация)',
            'sourceUrl': 'https://en-res.ru/stati/puje-aktualnost.html',
            'pdfUrl': 'https://en-res.ru/wp-content/uploads/2026/01/pue.pdf',
            'edition': '6-е и 7-е издание, действующие главы; состояние на 01.01.2026',
            'statusNote': 'ПУЭ не зарегистрированы Минюстом и применяются в добровольном порядке в части, не противоречащей законодательству; проверяйте актуальность и смежные ГОСТ/СП.',
            'convertedAt': '2026-12-18',
        },
        'chapters': chapters,
        'stats': {
            'chapters': len([c for c in chapters if c['type'] == 'chapter']),
            'appendices': len([c for c in chapters if c['type'] == 'appendix']),
            'paragraphs': len(all_paragraphs),
            'tables': len(all_tables),
            'images': len([v for v in ASSETS.values() if v]),
        },
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / 'pue_db.json').write_text(json.dumps(db, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('written', out_dir / 'pue_db.json', 'size MB', round((out_dir / 'pue_db.json').stat().st_size / 1024 / 1024, 2))
    print('stats', db['stats'], 'assets', len(ASSETS))


if __name__ == '__main__':
    main()
