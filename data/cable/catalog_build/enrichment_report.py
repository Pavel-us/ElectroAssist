#!/usr/bin/env python3
"""Отчёт о наполнении каталога: что найдено в источниках, что посчитано.

    python3 enrichment_report.py <catalog_dir> <out.md>

Пишет markdown, затем HTML рядом (тот же CSS, что у остальных отчётов).
Все цифры берутся из catalog_v2.json, поэтому отчёт не устаревает при пересборке.
"""
import json
import pathlib
import re
import sys

cat = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "cable_catalog_v2")
out_md = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "catalog_enrichment_report.md")

d = json.loads((cat / "catalog_v2.json").read_text(encoding="utf-8"))
P, V = d["products"], d["variants"]
ver = d["schema_version"]
src = {s["source_id"]: s for s in d["sources"]}
ext = {l["source_id"]: l for l in json.loads((cat / "audit" / "sources_external.json").read_text(encoding="utf-8"))["links"]}
mf = json.loads((cat / "manifest.json").read_text(encoding="utf-8"))["counts"]

low = sum(1 for v in V if (v.get("electrical") or {}).get("model", {}).get("confidence") == "low")
assumed = sum(1 for v in V if (v.get("electrical") or {}).get("model", {}).get("assumptions"))
na = [v for v in V if v["attrs"].get("electrical_status") == "not_applicable"]
od_est = [v for v in V if v["attrs"].get("od_basis") == "computed"]
bend = sum(1 for v in V if v.get("bend_radius"))
cls = sum(1 for p in P if p["construction"]["conductor_class"])
flame = sum(1 for p in P if p["fire"]["flame_retardant"] is not None)
no_std = [p for p in P if not p["standard_refs"]]
no_mfr = [p for p in P if not p["manufacturer_id"]]
no_const = [p for p in P if not p["construction"]["conductor_material"] or not p["construction"]["insulation"]]
no_section = [v for v in V if not v.get("cross_section_mm2") and v.get("attrs", {}).get("electrical_reason") == "no_section"]
no_class = [p for p in P if not p["construction"]["conductor_class"]]

by_basis = {"source": 0, "rule": 0, "computed": 0}
for rec in P + V:
    for ref in rec.get("provenance", []):
        by_basis[ref.get("basis") or "source"] += 1

# что найдено в источниках: изделия с записями basis=source из источников наполнения
new_src_ids = {"src_pskovgeokabel_kg1k", "src_energokab_ppgng_hf", "src_feichun_kge",
               "src_gost_7866_2_76", "src_gost_31944_2012", "src_industry_norms_list",
               "src_geo_spec_v2"}
found_rows = []
for p in P:
    hits = [r for r in p["provenance"] if r["source_id"] in new_src_ids and r.get("basis") == "source"]
    if not hits:
        continue
    fields = sorted({f for r in hits for f in r["fields"]})
    # группируем по источнику: показываем все источники, которыми подтверждено изделие
    seen_src = []
    for r in hits:
        if r["source_id"] not in seen_src:
            seen_src.append(r["source_id"])
    titles = []
    urls = []
    for sid in seen_src:
        titles.append(src[sid]["title"].split(" — ")[0])
        u = (ext.get(sid) or {}).get("url")
        if u:
            urls.append(u)
    found_rows.append("| %s | %s | %s | %s |" % (
        p["marking"], ", ".join(fields), "; ".join(titles), " ".join(urls) if urls else "—"))

computed_rows = []
for v in od_est[:3]:
    computed_rows.append("| %s | наружный диаметр | %s мм | %s |" % (
        v["variant_id"], v["dimensions"]["od_mm"], v["attrs"]["od_formula"]))
for v in V:
    for ref in v["provenance"]:
        if ref.get("basis") == "computed":
            computed_rows.append("| %s | %s | — | %s |" % (
                v["variant_id"], ", ".join(ref["fields"]), ref.get("formula", "")))
for p in P:
    for ref in p["provenance"]:
        if ref.get("basis") == "computed":
            computed_rows.append("| %s | %s | — | %s |" % (
                p["marking"], ", ".join(ref["fields"]), ref.get("formula", "")))

lines = []
A = lines.append
A("# Каталог кабелей — наполнение %s" % ver)
A("")
A("Сборка %s. Правило простое: **нашлось в источнике — внесено со ссылкой;"
  " не нашлось — посчитано и помечено как расчёт**. В данных это видно по полю `provenance[].basis`." % ver)
A("")
A("| `basis` | Что значит | Чем подтверждено |")
A("| --- | --- | --- |")
A("| `source` | значение взято из источника | `source_id` + `locator` + URL в `audit/sources_external.json` |")
A("| `rule` | нормативное правило по маркировке/семейству | `formula` + `src_calc_model` (не источник) |")
A("| `computed` | расчёт по формуле | `formula` + `src_calc_model` (не источник) |")
A("")
A("Записей провенанса: источник — **%d**, правило — **%d**, расчёт — **%d**." % (
    by_basis["source"], by_basis["rule"], by_basis["computed"]))
A("")
A("## Что изменилось в цифрах")
A("")
A("| Показатель | 2.2.0 | %s |" % ver)
A("| --- | --- | --- |")
A("| Класс жилы заполнен | 0 из 55 | **%d из 55** |" % cls)
A("| Пожарные признаки (flame_retardant) | 15 из 55 | **%d из 55** |" % flame)
A("| Изделий с пустой конструкцией | 27 | **%d** |" % len(no_const))
A("| Электрика: низкая достоверность | 361 | **%d** |" % low)
A("| Электрика: с допущениями | 1185 | **%d** |" % assumed)
A("| Радиус изгиба | 1146 | **%d** |" % bend)
A("| Наружный диаметр оценён по формуле | 0 | **%d** |" % len(od_est))
A("| Стандарты в каталоге | 59 | **%d** |" % len(d["standards"]))
A("| Источники | 74 | **%d** |" % len(d["sources"]))
A("")
A("## Найдено в источниках и внесено")
A("")
A("| Марка | Что заполнено | Источники | URL |")
A("| --- | --- | --- | --- |")
for r in found_rows:
    A(r)
A("")
A("Основной массив нового — сводная спецификация заказчика `src_geo_spec_v2` (12 записей JSON):"
  " конструкция, R20, напряжения и температуры 12 карточек геофизики, сейсмики и взрывных проводов,"
  " а также уточнение изоляции по температурному классу и экрана серий КГ1К/КГП."
  " Дополнительно из таблицы 2 Псковгеокабеля внесены R_max центральной жилы КГ1К/КГП (7 типоразмеров)."
  " Уточнение 2.5.0: из скрутки 7×0,2 мм выведено номинальное сечение 0,22 мм² КС-2/КС-3 —"
  " причина `no_section` снята, электрика посчитана.")
A("")
A("## Посчитано, потому что в источнике не нашлось")
A("")
A("| Объект | Поле | Значение | Формула / правило |")
A("| --- | --- | --- | --- |")
for r in computed_rows[:18]:
    A(r)
A("")
A("Остальные расчётные значения однотипны:")
A("")
A("| Правило | Объектов | Формула |")
A("| --- | --- | --- |")
A("| Класс жилы по семейству | %d | силовые/контрольные — 2, гибкие — 5 (ГОСТ 22483-2012) |" % sum(
    1 for p in P for ref in p["provenance"] if ref.get("basis") == "rule" and "classification" in ref["fields"]))
A("| Пожарные признаки по маркировке | %d | `нг` → не распространяет горение; `LS`/`HF` → низкое дымообразование; `HF` → без галогенов; `FR` → огнестойкий; `LTx` → низкая токсичность |" % sum(
    1 for p in P for ref in p["provenance"] if ref.get("basis") == "rule" and "fire" in ref["fields"]))
A("| Конструкция оптики | %d | нет жил и изоляции, оболочка ПЭ |" % sum(
    1 for p in P for ref in p["provenance"] if ref.get("basis") == "rule" and "construction" in ref["fields"]))
A("| Оценка наружного диаметра | %d | `D = (d_жилы + 2·t_изол)·k(n) + 2·t_оболочки`; для плоских — `d_экв = 2·√(W·H/π)` |" % len(od_est))
A("| Сечение жилы | %d | `S = π·d²/4` по диаметру проволоки; `S = 7·π·0,2²/4 = 0,2199 ≈ 0,22 мм²` для КС-2/КС-3 (номинальное значение — по ТУ 5.502-029-93) |" % sum(
    1 for v in V if v.get("attrs", {}).get("conductor_diameter_mm") and v["attrs"]["conductor_diameter_mm"] < 1.0))
A("")
A("## Что осталось незаполненным")
A("")
if no_const:
    A("- **Конструкция не заполнена у %d изделий** (%s)." % (len(no_const), ", ".join(p["marking"] for p in no_const)))
else:
    A("- **Пустых конструкций не осталось**: у всех 55 изделий заполнены материал жилы и изоляция.")
A("- **Класс жилы не присваивается у %d изделий**: биметаллические жилы (сталь-медь: ГПСМП, ГПСМПО,"
  " ГСП, КСПВ, КЦПВ-74, КС-2, КС-3) — IEC 60228 нормирует классы только для меди и алюминия,"
  " поэтому R20 берётся из источника; у оптических кабелей жилы нет." % len(no_class))
A("- **Изготовитель** не указан у %d изделий, **стандарт** — у %d (%s), `mpn`/`gtin` — у всех 55,"
  " `euroclass` — у всех 55." % (len(no_mfr), len(no_std), ", ".join(p["marking"] for p in no_std)))
A("- **Температурные пределы оптических кабелей** — в источнике не было.")
A("- **Наружная оболочка КГП** указана как «HDPE / ТПУ» (два варианта) — код оболочки не присвоен,"
  " чтобы не выбирать один материал за источник.")
A("- **Марка КГ1К-90** добавлена заготовкой: конструкция есть, типоразмеров в источнике нет.")
A("- %d вариант помечен `electrical_status: not_applicable`: оптические кабели — электрических"
  " параметров у них нет; без сечения жилы — %d." % (len(na), len(no_section)))
A("")
A("## Как проверить")
A("")
A("```bash")
A("python3 validate_catalog_v2.py cable_catalog_v2   # FAIL 0, проверка B01 — про basis")
A("./run_tests.sh                                    # контрактный тест JS-модулей")
A("```")
A("")
A("Журнал наполнения построчно: `audit/enrichment_log.json` (поле, значение, основание).")
A("")

md = "\n".join(lines) + "\n"
out_md.write_text(md, encoding="utf-8")

# --- HTML ---
try:
    import markdown
    style = ""
    ref_html = pathlib.Path("cable_catalog_v2_report.html")
    if ref_html.exists():
        m = re.search(r"<style>.*?</style>", ref_html.read_text(encoding="utf-8"), re.S)
        if m:
            style = m.group(0)
    body = markdown.markdown(md, extensions=["tables"])
    html = ("<!doctype html>\n<html lang=\"ru\"><head><meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n"
            "<title>Каталог кабелей — наполнение %s</title>\n" % ver + style + "\n</head><body>\n"
            "<div class=\"page\">\n" + body + "\n</div>\n</body></html>\n")
    out_md.with_suffix(".html").write_text(html, encoding="utf-8")
except Exception as exc:  # noqa: BLE001
    print("html skipped:", exc)
print("wrote", out_md)
