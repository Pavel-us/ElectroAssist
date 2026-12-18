#!/usr/bin/env python3
"""Эмиссия клиентских модулей ПУЭ из data/pue/pue_db.json.

    python3 data/pue/emit_pue.py [data/pue/pue_db.json] [src_dir]

Пишет:
- src/pue-index.js          — метаданные, оглавление, привязки к расчётам;
- src/pue-data-1..7.js, src/pue-data-app.js — ленивые тексты разделов;
- src/pue-search-index.js   — поисковый индекс (сниппеты + словарь токенов);
- src/pue-reference.js      — компактная совместимая заглушка старого API.
"""
from __future__ import annotations

import json
import pathlib
import re
import subprocess
import sys
from collections import OrderedDict

ROOT = pathlib.Path(__file__).resolve().parents[2]


def norm_words(text):
    text = str(text or '').lower().replace('ё', 'е')
    return [w for w in re.findall(r'[a-zа-я0-9]+', text) if len(w) >= 2]


def compact_block(b):
    if b['type'] == 'heading':
        return OrderedDict([('type', 'h'), ('level', b.get('level', 2)), ('text', b.get('text', ''))])
    if b['type'] == 'paragraph':
        out = OrderedDict([('type', 'p'), ('html', b.get('html', '')), ('tools', b.get('tools') or []), ('k', b.get('k', ''))])
        if b.get('n'):
            out['n'] = b['n']
            out['id'] = b['n']
        else:
            out['id'] = b.get('_anchor')
        return out
    if b['type'] == 'table':
        return OrderedDict([('type', 't'), ('id', b.get('id')), ('caption', b.get('caption', '')), ('html', b.get('html', '')), ('tools', b.get('tools') or []), ('impl', b.get('impl'))])
    if b['type'] == 'list':
        return OrderedDict([('type', 'ul'), ('html', b.get('html', ''))])
    if b['type'] == 'note':
        return OrderedDict([('type', 'note'), ('html', b.get('html', ''))])
    return OrderedDict([('type', 'html'), ('html', b.get('html', ''))])


def main():
    db_path = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'data/pue/pue_db.json'
    src_dir = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'src'
    db = json.loads(db_path.read_text(encoding='utf-8'))
    try:
        valid_tools = set(json.loads(subprocess.check_output(
            ['node', '-e', "console.log(JSON.stringify(require('./src/core2.js').T.map(t=>t.id)))"],
            cwd=str(ROOT), text=True)))
    except Exception:
        valid_tools = None

    def clean_tools(tools):
        out = []
        for tid in tools or []:
            if tid and (valid_tools is None or tid in valid_tools) and tid not in out:
                out.append(tid)
        return out

    chapters_meta = []
    sections = OrderedDict()
    links = OrderedDict()
    chapter_links = OrderedDict()
    search_entries = []
    token_lists = {}

    for ch in db['chapters']:
        cid = ch['id']
        sec = str(ch.get('section', 'app'))
        section_key = sec if sec in ('1', '2', '3', '4', '5', '6', '7') else 'app'
        blocks_out = []
        pcount = 0
        tcount = 0
        for bi, b in enumerate(ch['blocks']):
            if b['type'] == 'paragraph':
                b = dict(b)
                if not b.get('id'):
                    b['_anchor'] = b.get('n') or f'{cid}-p{bi}'
                    if b.get('n'):
                        b['id'] = b['n']
                else:
                    b['_anchor'] = b['id']
                pcount += 1
            elif b['type'] == 'table':
                tcount += 1
            cb = compact_block(b)
            if cb.get('type') in ('p', 't'):
                cb['tools'] = clean_tools(cb.get('tools'))
            blocks_out.append(cb)

            # Search index entries
            if b['type'] == 'paragraph':
                anchor = b.get('id') or b.get('n') or b.get('_anchor') or f'{cid}-p{bi}'
                text = b.get('text') or re.sub(r'<[^>]+>', ' ', b.get('html', ''))
                text = re.sub(r'\s+', ' ', text).strip()
                snippet = text[:260]
                tools = clean_tools(b.get('tools'))
                e = OrderedDict([('k', 'p'), ('c', cid), ('id', str(anchor)), ('n', b.get('n')), ('t', snippet), ('tools', tools)])
                idx = len(search_entries)
                search_entries.append(e)
                seen = set()
                for w in norm_words(text):
                    if w in seen:
                        continue
                    seen.add(w)
                    token_lists.setdefault(w, []).append(idx)
                if b.get('n'):
                    for tid in tools:
                        links.setdefault(tid, []).append(['p', cid, b['n'], 'п. ' + b['n']])
            elif b['type'] == 'table':
                tid = b.get('id') or f'{cid}-t{bi}'
                cap = b.get('caption') or f'Таблица {tid}'
                text = cap + ' ' + (b.get('text') or '')
                snippet = re.sub(r'\s+', ' ', text).strip()[:260]
                tools = clean_tools(b.get('tools'))
                impl = b.get('impl') if b.get('impl') in (valid_tools or [b.get('impl')]) else None
                e = OrderedDict([('k', 't'), ('c', cid), ('id', str(tid)), ('n', None), ('t', snippet), ('tools', tools)])
                if impl:
                    e['impl'] = impl
                idx = len(search_entries)
                search_entries.append(e)
                seen = set()
                for w in norm_words(text):
                    if w in seen:
                        continue
                    seen.add(w)
                    token_lists.setdefault(w, []).append(idx)
                for tid_tool in tools:
                    links.setdefault(tid_tool, []).append(['t', cid, tid, cap[:150]] + ([impl] if impl else []))
        for tid in clean_tools(ch.get('chapterTools')):
            chapter_links.setdefault(tid, []).append(OrderedDict([('c', cid), ('title', ch.get('title') or cid), ('paragraphs', pcount), ('tables', tcount)]))
        chapters_meta.append(OrderedDict([
            ('id', cid), ('title', ch.get('title') or cid), ('section', section_key),
            ('sectionTitle', ch.get('sectionTitle') or ''), ('edition', ch.get('edition') or ''),
            ('type', ch.get('type') or 'chapter'), ('paragraphs', pcount), ('tables', tcount),
        ]))
        sections.setdefault(section_key, []).append(OrderedDict([('id', cid), ('title', ch.get('title') or cid), ('blocks', blocks_out)]))

    # Deduplicate/sort tool links
    links_out = OrderedDict()
    for tool, items in sorted(links.items()):
        seen = set(); uniq = []
        for it in items:
            key = (it[0], it[1], it[2])
            if key in seen:
                continue
            seen.add(key); uniq.append(it)
        links_out[tool] = uniq

    meta = dict(db['meta'])
    meta.pop('sourceUrl', None); meta.pop('pdfUrl', None)
    index_payload = OrderedDict([
        ('schemaVersion', db.get('schemaVersion') or 2),
        ('meta', meta),
        ('stats', db.get('stats') or {}),
        ('chapters', chapters_meta),
        ('links', links_out),
        ('chapterLinks', chapter_links),
    ])
    (src_dir / 'pue-index.js').write_text(
        "/* Оглавление и привязки ПУЭ. Сгенерировано data/pue/emit_pue.py. */\n"
        "(function(root){ root.EAPueIndex = " + json.dumps(index_payload, ensure_ascii=False, separators=(',', ':')) + "; })(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));\n",
        encoding='utf-8')

    # Data modules per section
    for sec, chs in sections.items():
        payload = json.dumps(chs, ensure_ascii=False, separators=(',', ':'))
        text = ("/* Текст ПУЭ: раздел %s. Сгенерировано data/pue/emit_pue.py; загружается лениво. */\n"
                "(function(root){ root.EAPueData = root.EAPueData || {}; root.EAPueData[%s] = %s; })(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));\n"
                % (sec, json.dumps(sec), payload))
        (src_dir / f'pue-data-{sec}.js').write_text(text, encoding='utf-8')
        print('written', f'src/pue-data-{sec}.js', round(len(text.encode('utf-8')) / 1024, 1), 'KB', 'chapters', len(chs))

    # Search index: entries + token -> entry indices
    search_payload = OrderedDict([
        ('schemaVersion', 1),
        ('entries', search_entries),
        ('tokens', token_lists),
    ])
    stext = ("/* Поисковый индекс ПУЭ. Сгенерировано data/pue/emit_pue.py; загружается лениво. */\n"
             "(function(root){ root.EAPueSearchIndex = " + json.dumps(search_payload, ensure_ascii=False, separators=(',', ':')) + "; })(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));\n")
    (src_dir / 'pue-search-index.js').write_text(stext, encoding='utf-8')
    print('written src/pue-search-index.js', round(len(stext.encode('utf-8')) / 1024, 1), 'KB', 'entries', len(search_entries), 'tokens', len(token_lists))

    # Compatibility stub for old tests / requires
    stub = ("/* Совместимость: полный текст ПУЭ перенесён в pue-index.js и pue-data-*.js. */\n"
            "(function(root){ root.EAPueReference = root.EAPueReference || {\n"
            "  chapters: " + json.dumps([{'id': c['id'], 'title': c['title']} for c in chapters_meta if c['type'] == 'chapter'], ensure_ascii=False) + ",\n"
            "  paragraphs: [], tables: [],\n"
            "  note: 'Полный текст ПУЭ: EAPueIndex + EAPueData (ленивые разделы) + EAPueReader.'\n"
            "}; })(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));\n")
    (src_dir / 'pue-reference.js').write_text(stub, encoding='utf-8')


if __name__ == '__main__':
    main()
