#!/usr/bin/env python3
"""Enrichment v3: наполнение пробелов каталога (источники + расчёт/правила).

    python3 enrich_v3.py <cable_db.json> [--dry-run]

Что делает:
  1. Добавляет источники (с URL и датой обращения) и стандарты из отраслевого
     перечня заказчика (otraslevye_normy_kabeli_IEC_ISO.xlsx).
  2. Заполняет поля изделий, найденные в интернете/стандартах. Каждое такое
     значение получает запись провенанса с basis="source" и ссылкой на источник.
  3. Заполняет то, что не нашлось, но выводится нормативным правилом или
     расчётом: basis="rule" (правило по маркировке/семейству) или
     basis="computed" (формула). Такие записи ссылаются на src_calc_model —
     псевдо-источник «расчётная модель», чтобы в UI и отчётах было видно:
     значение НЕ из паспорта.
  4. Ничего не удаляет и не перезаписывает уже заполненные поля: только null.
     Повторный запуск идемпотентен.

Результат: изменённый cable_db.json + enrichment_log (в самом db и отдельно).
"""
import argparse
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
CHECKED_AT = "2026-12-15"

# --------------------------------------------------------------------------
# Источники
# --------------------------------------------------------------------------

NEW_SOURCES = [
    {
        "source_id": "src_calc_model",
        "source_class": "reference",
        "source_kind": "reference",
        "title": "Расчётная модель каталога (формулы и нормативные правила, не источник данных)",
        "publisher": None,
        "document_number": None,
        "edition": None,
        "year": 2026,
        "url": None,
        "accessed_at": CHECKED_AT,
        "status": "used",
        "notes": "Псевдо-источник для записей провенанса с basis=computed/rule: значение получено расчётом по формуле или правилом по маркировке, а не взято из паспорта или стандарта.",
    },
    {
        "source_id": "src_industry_norms_list",
        "source_class": "reference",
        "source_kind": "reference",
        "title": "Отраслевые нормативы на кабельную продукцию (РФ/ЕАЭС + аналоги IEC/ISO) — перечень заказчика",
        "publisher": None,
        "document_number": None,
        "edition": None,
        "year": 2026,
        "url": None,
        "accessed_at": CHECKED_AT,
        "status": "used",
        "notes": "Файл otraslevye_normy_kabeli_IEC_ISO.xlsx, листы «Отраслевые (ГОСТ_СП)» и «Международные (IEC_ISO)». Используется как указатель отраслевых стандартов и аналогов IEC/ISO.",
    },
    {
        "source_id": "src_pskovgeokabel_kg1k",
        "source_class": "manufacturer",
        "source_kind": "manufacturer_catalog",
        "title": "Псковгеокабель — кабели грузонесущие геофизические бронированные (КГ1К, КГП): таблицы параметров",
        "publisher": "ООО «Псковгеокабель»",
        "document_number": None,
        "edition": None,
        "year": None,
        "url": "https://pskovgeokabel.ru/en/products/1_120/",
        "accessed_at": CHECKED_AT,
        "status": "used",
        "notes": "Таблица 1 (механические свойства, диаметры, масса) и Таблица 2 (электрические параметры). Материал изоляции на странице не указан.",
    },
    {
        "source_id": "src_energokab_ppgng_hf",
        "source_class": "manufacturer",
        "source_kind": "manufacturer_catalog",
        "title": "Энергокабель — ППГнг(А)-HF, ППГЭнг(А)-HF, ПБПнг(А)-HF, ПвПГнг(А)-HF (ТУ 16.К71-304-2001)",
        "publisher": "АО «Энергокабель»",
        "document_number": "ТУ 16.К71-304-2001",
        "edition": None,
        "year": None,
        "url": "https://www.energokab.ru/en/katalog/power-cables-of-nominal-voltage-up-to-3kv/ng-hf/marki-ppgnga-hf-ppgenga-hf-pbpnga-hf-pvpgnga-hf-po-tu-16k71-304-2001",
        "accessed_at": CHECKED_AT,
        "status": "used",
        "notes": "Конструкция: медные жилы 1 или 2 класса по ГОСТ 22483, изоляция и оболочка из безгалогенной полимерной композиции; температура эксплуатации −50…+50 °C, монтаж не ниже −15 °C.",
    },
    {
        "source_id": "src_feichun_kge",
        "source_class": "industry",
        "source_kind": "industry_catalog",
        "title": "FeiChun Cables — обзор шахтных гибких кабелей КГЭ/КГЭС (ТУ 16.К73.046-96, ГОСТ 31945-2012)",
        "publisher": "FeiChun Cables",
        "document_number": "ТУ 16.К73.046-96",
        "edition": None,
        "year": None,
        "url": "https://feichuncables.com/blog?p=21637",
        "accessed_at": CHECKED_AT,
        "status": "used",
        "notes": "Вторичный источник (обзор производителя). Используется только для конструкции и температур; перед нормативным применением сверить с ГОСТ 31945-2012.",
    },
    {
        "source_id": "src_gost_31944_2012",
        "source_class": "normative",
        "source_kind": "standard",
        "title": "ГОСТ 31944-2012. Кабели грузонесущие геофизические бронированные. Общие технические условия",
        "publisher": None,
        "document_number": "ГОСТ 31944-2012",
        "edition": None,
        "year": 2012,
        "url": "https://ndls.org.cn/standard/detail/26c035a39f042fc9112ceee76aa84835",
        "accessed_at": CHECKED_AT,
        "status": "used",
        "notes": "Область действия: грузонесущие геофизические бронированные кабели для спуска/подъёма приборов в скважинах.",
    },
]

# --------------------------------------------------------------------------
# Стандарты (из отраслевого перечня заказчика)
# --------------------------------------------------------------------------

NEW_STANDARDS = [
    ("ГОСТ 7866.1-76", "ГОСТ", "Кабели судовые с резиновой изоляцией в резиновой или свинцовой оболочке", "Судовые кабели: конструкция, токовые нагрузки, масло- и вибростойкость, справочная масса", "src_industry_norms_list"),
    ("ГОСТ 7866.2-76", "ГОСТ", "Кабели судовые с резиновой изоляцией в оболочке из ПВХ или полиуретана", "Судовые кабели марок КНРк, КНРЭк и др.: электрические характеристики, требования к оболочке", "src_gost_7866_2_76"),
    ("ГОСТ Р 58342-2019", "ГОСТ", "Кабели судовые и для морских сооружений. Общие технические условия", "Современные безгалогенные и огнестойкие судовые кабели: пожарная безопасность, токовые нагрузки, стойкость к морской воде", "src_industry_norms_list"),
    ("ГОСТ 31944-2012", "ГОСТ", "Кабели грузонесущие геофизические бронированные. Общие технические условия", "Параметры, характеристики и испытания грузонесущих геофизических кабелей", "src_gost_31944_2012"),
    ("ГОСТ 31945-2012", "ГОСТ", "Кабели гибкие и шнуры для подземных и открытых горных работ", "Шахтные гибкие кабели КГЭШ, КГВЭШ, КОГЭШ и др. до 10 кВ: конструкция жил 5 класса, экраны, масса", "src_industry_norms_list"),
    ("ГОСТ Р 58718-2019", "ГОСТ", "Горное дело. Кабели гибкие шахтные. Методы проверки опережающего отключения", "Проверка срабатывания защит при раздавливании шахтного кабеля", "src_industry_norms_list"),
    ("ГОСТ 24334-2020", "ГОСТ", "Кабели силовые для нестационарной прокладки", "Экскаваторные и карьерные кабели КГ, КПГ, КОГ: длительные токи, гибкость, масса", "src_industry_norms_list"),
    ("ГОСТ Р 52266-2020", "ГОСТ", "Кабели оптические. Общие технические условия", "Классификация, растягивающие и раздавливающие нагрузки, климатическое исполнение оптических кабелей", "src_industry_norms_list"),
    ("ГОСТ Р 54417-2011", "ГОСТ", "Компоненты волоконно-оптических систем передачи. Термины и определения", "Терминология оптических параметров и конструкций", "src_industry_norms_list"),
    ("ГОСТ Р МЭК 60793-2-50", "ГОСТ", "Волокна оптические. Часть 2-50. Технические требования к одномодовым волокнам", "Затухание, хроматическая дисперсия, диаметр модового поля (B1.1, B1.3)", "src_industry_norms_list"),
    ("ГОСТ Р 51311-99", "ГОСТ", "Кабели телефонные с полиэтиленовой изоляцией в пластмассовой оболочке", "Сопротивление жил, рабочая ёмкость, переходное затухание, масса", "src_industry_norms_list"),
    ("ГОСТ Р 54429-2011", "ГОСТ", "Кабели связи симметричные для цифровых систем передачи", "Витая пара категорий 5e/6/6A/7: волновое сопротивление, затухание, NEXT/FEXT", "src_industry_norms_list"),
    ("ГОСТ Р 58416-2019", "ГОСТ", "Кабели для промышленных интерфейсов (RS-485, Profibus, CAN и др.). Общие технические условия", "Волновое сопротивление 120/150 Ом, экранирование, стойкость к помехам", "src_industry_norms_list"),
    ("ГОСТ 31565-2012", "ГОСТ", "Кабельные изделия. Требования пожарной безопасности", "Показатели пожарной опасности (нг, LS, HF, FRLS, LTx) и выбор исполнения по типу объекта", "src_industry_norms_list"),
    ("ГОСТ Р 53316-2021", "ГОСТ", "Кабельные линии. Сохранение работоспособности в условиях пожара. Метод испытания", "Время работоспособности линии в огне (E15–E90) в сборе с крепежом и лотками", "src_industry_norms_list"),
    ("ТУ 16.К71-304-2001", "ТУ", "Кабели силовые с изоляцией из безгалогенной полимерной композиции ППГнг(А)-HF и др.", "Конструкция, пожарная опасность П1б.8.1.2.1, температура эксплуатации −50…+50 °C", "src_energokab_ppgng_hf"),
    ("IEC 60092-352", "IEC", "Electrical installations in ships — Choice and installation of cables", "Выбор сечений, поправочные коэффициенты при групповой прокладке, потери напряжения на судне", "src_industry_norms_list"),
    ("IEC 60949", "IEC", "Calculation of thermally permissible short-circuit currents", "Адиабатический и неадиабатический расчёт нагрева жил и экранов при КЗ", "src_industry_norms_list"),
    ("IEC 60793 series", "IEC", "Optical fibres", "Оптические потери, дисперсия, геометрия волокна", "src_industry_norms_list"),
    ("ISO/IEC 11801 series", "ISO/IEC", "Information technology — Generic cabling for customer premises", "Категории трактов (Cat 5e…8, OM1–OM5, OS1–OS2), затухание и длина линий", "src_industry_norms_list"),
    ("IEC 60079-14", "IEC", "Explosive atmospheres — Electrical installations design, selection and erection", "Требования к кабелям и кабельным вводам во взрывоопасных зонах", "src_industry_norms_list"),
    ("IEC 62930", "IEC", "Electric cables for photovoltaic systems (1,5 kV DC)", "Стойкость к УФ, озону, температурам −40…+120 °C, токовые нагрузки на постоянном токе", "src_industry_norms_list"),
    ("ISO 2155", "ISO", "Aircraft — Conductors for general purpose aircraft electrical cables", "Минимальная масса, термостойкость, нераспространение горения бортовых проводов", "src_industry_norms_list"),
    ("IEC 62888", "IEC", "Railway applications — Rolling stock power and control cables", "Низкая токсичность дыма, масло- и вибростойкость, токовые нагрузки для подвижного состава", "src_industry_norms_list"),
]

# --------------------------------------------------------------------------
# Факты по изделиям, найденные в источниках
# --------------------------------------------------------------------------

SHIP_KNRK = {
    "conductor_material": "cu",
    "conductor_class": "2",
    "insulation_material": "rubber",
    "sheath_material": "ПВХ пластикат",
    "armor": "none",
    "screen": "none",
    "flame_retardant": True,
}

GEOPHYS = {
    "conductor_material": "cu",
    "conductor_class": "5",
    "armor": "steel_wire",
    "temp_max_c": 90,
    "max_conductor_temp_c": 90,
}

PPG_HF = {
    "conductor_material": "cu",
    "conductor_class": "2",
    "insulation_material": "lshz",
    "sheath_material": "Безгалогенная полимерная композиция",
    "armor": "none",
    "screen": "none",
    "temp_min_c": -50,
    "temp_max_c": 50,
    "max_conductor_temp_c": 70,
    "flame_retardant": True,
    "low_smoke": True,
    "halogen_free": True,
    "fire_resistant": False,
    "low_toxicity": False,
}

SILICONE = {
    "conductor_material": "cu",
    "conductor_class": "5",
    "insulation_material": "silicone",
    "sheath_material": "Без оболочки",
    "armor": "none",
    "screen": "none",
    "halogen_free": True,
    "max_conductor_temp_c": 180,
}

OPTICS = {
    "conductor_material": "none",
    "insulation_material": "none",
    "sheath_material": "Полиэтилен (усиленная оболочка, у)",
}

# product_id -> (fields, [provenance entries])
FACTS = {}

FACTS["prd_knrk_sevkabel"] = (
    dict(SHIP_KNRK),
    [
        {"source_id": "src_gost_7866_2_76", "field_group": "construction", "basis": "source",
         "locator": "ГОСТ 7866.2-76: марка КНРк — медные жилы, резиновая изоляция, оболочка из ПВХ",
         "status": "provisional"},
        {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
         "locator": "класс жилы по ГОСТ 22483-2012: 2 — для стационарных судовых кабелей; для сечений ≤4 мм² допускается класс 3",
         "formula": "family=sp_ship_control → класс 2 (ГОСТ 7866.2-76, ГОСТ 22483-2012)", "status": "provisional"},
        {"source_id": "src_gost_7866_2_76", "field_group": "fire", "basis": "source",
         "locator": "ГОСТ 7866.2-76: судовые кабели не распространяют горение", "status": "provisional"},
    ],
)

FACTS["prd_kge_ge_group"] = (
    {"conductor_material": "cu", "conductor_class": "5", "insulation_material": "rubber",
     "sheath_material": "Резина", "armor": "none", "temp_min_c": -30, "temp_max_c": 50,
     "max_conductor_temp_c": 75},
    [
        {"source_id": "src_feichun_kge", "field_group": "construction", "basis": "source",
         "locator": "Конструкция КГЭ/КГЭС: медные жилы, резиновая изоляция, резиновая оболочка; экран — электропроводящая резина",
         "status": "provisional"},
        {"source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
         "locator": "класс жилы 5 — требование к гибким шахтным кабелям",
         "formula": "family=sp_mining → класс 5 (ГОСТ 31945-2012, ГОСТ 22483-2012)", "status": "provisional"},
        {"source_id": "src_feichun_kge", "field_group": "ratings", "basis": "source",
         "locator": "Температура эксплуатации −30…+50 °C, длительно допустимая температура жилы 75 °C",
         "status": "provisional"},
        {"source_id": "src_industry_norms_list", "field_group": "standards", "basis": "source",
         "locator": "Лист «Отраслевые (ГОСТ_СП)», направление 2 «Шахтные и горнорудные кабели»: ГОСТ 31945-2012",
         "status": "provisional"},
    ],
)

for _pid in ("prd_kg1k_0_35_50_150_skt_g", "prd_kg1k_0_5_55_150_skt_g", "prd_kg1k_1_0_55_150_skt_g",
             "prd_kg1k_1_5_55_150_skt_g", "prd_kg1k_2_0_70_150_skt_g", "prd_kgp_1_150_skt_g",
             "prd_kgp_1_190_skt_g"):
    FACTS[_pid] = (
        dict(GEOPHYS),
        [
            {"source_id": "src_pskovgeokabel_kg1k", "field_group": "construction", "basis": "source",
             "locator": "Таблица 1: грузонесущий элемент — две навивки стальной брони; токопроводящая жила — медная; таблица 2: сопротивление жилы",
             "status": "provisional"},
            {"source_id": "src_pskovgeokabel_kg1k", "field_group": "ratings", "basis": "source",
             "locator": "Таблица 1, столбец «Max. operating temperature»: 90 °C",
             "status": "provisional"},
            {"source_id": "src_calc_model", "field_group": "classification", "basis": "computed",
             "locator": "класс жилы определён сопоставлением R_max из источника с таблицей IEC 60228",
             "formula": "КГ1К 1×1,5: R_max(источник)=13,2 Ом/км; IEC 60228 класс 5 для 1,5 мм² = 13,3 Ом/км → класс 5",
             "status": "provisional"},
            {"source_id": "src_gost_31944_2012", "field_group": "standards", "basis": "source",
             "locator": "ГОСТ 31944-2012 — грузонесущие геофизические бронированные кабели",
             "status": "provisional"},
        ],
    )

FACTS["prd_ppgng_a_hf_elkab"] = (
    dict(PPG_HF),
    [
        {"source_id": "src_energokab_ppgng_hf", "field_group": "construction", "basis": "source",
         "locator": "ТУ 16.К71-304-2001: жилы медные класса 1 или 2 по ГОСТ 22483; изоляция и оболочка — безгалогенная полимерная композиция",
         "status": "provisional"},
        {"source_id": "src_energokab_ppgng_hf", "field_group": "ratings", "basis": "source",
         "locator": "Температура эксплуатации −50…+50 °C, прокладка без предварительного подогрева не ниже −15 °C",
         "status": "provisional"},
        {"source_id": "src_energokab_ppgng_hf", "field_group": "fire", "basis": "source",
         "locator": "Класс пожарной опасности по ГОСТ 31565-2012 П1б.8.1.2.1 (нг(А)-HF)",
         "status": "provisional"},
        {"source_id": "src_calc_model", "field_group": "ratings", "basis": "rule",
         "locator": "длительно допустимая температура жилы принята 70 °C (как для ПВХ-композиции); уточнить по ТУ",
         "formula": "insulation=lshz → conductor_max_c=70 (model_params.temperature_limits.lshz)", "status": "provisional"},
    ],
)

for _pid in ("prd_olflex_heat_180_sihf_lapp",
             "prd_silikonovyy_kabel_so_steklovolokonnoy_opletkoy_tebaoflex"):
    FACTS[_pid] = (
        dict(SILICONE),
        [
            {"source_id": "src_calc_model", "field_group": "construction", "basis": "rule",
             "locator": "маркировка SiHF / описание «силиконовый кабель»: медные гибкие жилы, силиконовая изоляция, без наружной оболочки",
             "formula": "SiHF → conductor=cu, class=5, insulation=silicone, sheath=none", "status": "provisional"},
        ],
    )

for _pid in ("prd_kanalizatsionnyy_opticheskiy_kabel_okabel", "prd_okl_na",
             "prd_podvesnoy_kabel_vosmerka_okabel", "prd_samonesushchiy_opticheskiy_kabel_okabel"):
    FACTS[_pid] = (
        dict(OPTICS),
        [
            {"source_id": "src_calc_model", "field_group": "construction", "basis": "rule",
             "locator": "оптический кабель: токопроводящих жил и изоляции нет, наружная оболочка — полиэтилен (наружная прокладка)",
             "formula": "category=optical → conductor=none, insulation=none, sheath=pe", "status": "provisional"},
            {"source_id": "src_industry_norms_list", "field_group": "standards", "basis": "source",
             "locator": "Лист «Отраслевые (ГОСТ_СП)», направление 3 «ВОЛС»: ГОСТ Р 52266-2020, IEC 60794",
             "status": "provisional"},
        ],
    )

# стандарты для отдельных изделий (дополняют уже указанный standard)
EXTRA_STANDARDS = {
    "prd_knrk_sevkabel": ["ГОСТ 7866.2-76", "IEC 60092-353:2024"],
    "prd_kge_ge_group": ["ГОСТ 31945-2012"],
    "prd_ppgng_a_hf_elkab": ["ГОСТ 31565-2012", "ТУ 16.К71-304-2001"],
    "prd_vvg_png_a_ls_vekz": ["ГОСТ 31996-2012"],
    "prd_vvg_png_a_ls_prysmian": ["ГОСТ 31996-2012"],
    "prd_pvbvng_na": ["ГОСТ 31996-2012"],
    "prd_kanalizatsionnyy_opticheskiy_kabel_okabel": ["ГОСТ Р 52266-2020", "IEC 60794-1-1:2023"],
    "prd_okl_na": ["ГОСТ Р 52266-2020", "IEC 60794-1-1:2023"],
    "prd_podvesnoy_kabel_vosmerka_okabel": ["ГОСТ Р 52266-2020", "IEC 60794-1-1:2023"],
    "prd_samonesushchiy_opticheskiy_kabel_okabel": ["ГОСТ Р 52266-2020", "IEC 60794-1-1:2023"],
}
for _pid in ("prd_kg1k_0_35_50_150_skt_g", "prd_kg1k_0_5_55_150_skt_g", "prd_kg1k_1_0_55_150_skt_g",
             "prd_kg1k_1_5_55_150_skt_g", "prd_kg1k_2_0_70_150_skt_g", "prd_kgp_1_150_skt_g",
             "prd_kgp_1_190_skt_g"):
    EXTRA_STANDARDS[_pid] = ["ГОСТ 31944-2012"]

# --------------------------------------------------------------------------
# Правила
# --------------------------------------------------------------------------

RULE_FAMILIES = {
    "pwr_lv_pvc", "pwr_lv_xlpe", "pwr_lv_fire", "pwr_lv_frnc", "pwr_building_wire",
    "pwr_aerial_sip", "pwr_mv_pilc", "ctl_general", "sp_appliance", "sp_thermostable",
}
CLASS_BY_FAMILY = {"sp_appliance": "5", "sp_thermostable": "5"}
DEFAULT_CLASS = "2"

FIRE_FAMILIES = RULE_FAMILIES  # для них отсутствие индекса «нг» в маркировке = не распространяет горение


def slug_std(doc):
    s = doc.lower()
    s = s.replace("гост", "gost").replace("ту ", "tu_").replace(" ", "_")
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    return "std_" + s


def parse_marking(marking):
    m = (marking or "").upper()
    return {
        "flame_retardant": "НГ" in m,
        "low_smoke": ("LS" in m) or ("НГ" in m and "HF" in m),
        "halogen_free": "HF" in m,
        "fire_resistant": "FR" in m,
        "low_toxicity": "LTX" in m,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("db", nargs="?", default=str(HERE.parent / "db" / "cable_db.json"))
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    db_path = pathlib.Path(args.db)
    db = json.loads(db_path.read_text(encoding="utf-8"))
    catalog = json.loads((HERE.parent / "cable_catalog_v2" / "catalog_v2.json").read_text(encoding="utf-8"))
    family_of = {p["product_id"]: p["family_id"] for p in catalog["products"]}

    log = []
    existing_log = list(db.get("enrichment_log") or [])
    added_sources = 0
    added_standards = 0
    added_prov = 0
    filled_fields = 0

    # --- источники ---
    have_src = {s["source_id"] for s in db["sources"]}
    for s in NEW_SOURCES:
        if s["source_id"] not in have_src:
            db["sources"].append(dict(s))
            have_src.add(s["source_id"])
            added_sources += 1
    # перевести используемые источники в used
    used_ids = {r["source_id"] for r in db["provenance"]}
    for s in db["sources"]:
        if s["source_id"] in used_ids and s.get("status") == "unused":
            s["status"] = "used"

    # --- стандарты ---
    have_docs = {s["document"]: s["standard_id"] for s in db["standards_catalog"]}
    for doc, system, title, scope, src in NEW_STANDARDS:
        if doc in have_docs:
            continue
        sid = slug_std(doc)
        while sid in have_docs.values():
            sid += "_ref"
        db["standards_catalog"].append(
            {
                "standard_id": sid,
                "document": doc,
                "system": system,
                "title": title,
                "scope_summary": scope,
                "source_id": src,
                "verification_status": "listed_in_industry_reference",
                "data_use": "scope_and_reference_only",
                "notes": "Внесён из отраслевого перечня заказчика (otraslevye_normy_kabeli_IEC_ISO.xlsx). Перед нормативным применением проверить действующую редакцию.",
            }
        )
        have_docs[doc] = sid
        added_standards += 1

    # --- провенанс: хелпер ---
    prov = db["provenance"]
    max_id = max(int(r["provenance_id"].split("_")[1]) for r in prov)
    seen_keys = {(r["entity_type"], r["entity_id"], r["field_group"], r["source_id"], r.get("locator")) for r in prov}

    def add_prov(entity_type, entity_id, entry):
        nonlocal max_id, added_prov
        key = (entity_type, entity_id, entry["field_group"], entry["source_id"], entry.get("locator"))
        if key in seen_keys:
            return False
        max_id += 1
        rec = {
            "provenance_id": "prv_%06d" % max_id,
            "entity_type": entity_type,
            "entity_id": entity_id,
            "field_group": entry["field_group"],
            "source_id": entry["source_id"],
            "locator": entry.get("locator"),
            "status": entry.get("status", "provisional"),
            "checked_date": CHECKED_AT,
            "notes": None,
            "basis": entry.get("basis", "source"),
        }
        if entry.get("formula"):
            rec["formula"] = entry["formula"]
        prov.append(rec)
        seen_keys.add(key)
        added_prov += 1
        return True

    # --- факты по изделиям ---
    prod_by_id = {p["product_id"]: p for p in db["products"]}
    for pid, (fields, entries) in FACTS.items():
        p = prod_by_id.get(pid)
        if p is None:
            print("WARN: нет изделия", pid, file=sys.stderr)
            continue
        basis = entries[0].get("basis", "source") if entries else "source"
        for k, v in fields.items():
            if p.get(k) is None:
                p[k] = v
                filled_fields += 1
                log.append({"entity": "product", "id": pid, "field": k, "value": v, "basis": basis})
        for e in entries:
            add_prov("product", pid, e)

    # --- правило: класс жилы ---
    for p in db["products"]:
        if p["product_id"] not in family_of:
            continue
        fam = family_of[p["product_id"]]
        if fam not in RULE_FAMILIES:
            continue
        if p.get("conductor_class") is None:
            cls = CLASS_BY_FAMILY.get(fam, DEFAULT_CLASS)
            p["conductor_class"] = cls
            filled_fields += 1
            log.append({"entity": "product", "id": p["product_id"], "field": "conductor_class", "value": cls, "basis": "rule"})
            add_prov("product", p["product_id"], {
                "source_id": "src_calc_model", "field_group": "classification", "basis": "rule",
                "locator": "класс жилы по маркировке/семейству",
                "formula": "family=%s → класс %s (ГОСТ 22483-2012)" % (fam, cls),
            })

    # --- правило: пожарные признаки по маркировке ---
    for p in db["products"]:
        if p["product_id"] not in family_of:
            continue
        fam = family_of[p["product_id"]]
        if fam not in FIRE_FAMILIES:
            continue
        flags = parse_marking(p["marking"])
        changed = False
        for k, v in flags.items():
            if p.get(k) is None:
                p[k] = v
                changed = True
                filled_fields += 1
                log.append({"entity": "product", "id": p["product_id"], "field": k, "value": v, "basis": "rule"})
        if changed:
            add_prov("product", p["product_id"], {
                "source_id": "src_calc_model", "field_group": "fire", "basis": "rule",
                "locator": "пожарные признаки по маркировке (ГОСТ 31565-2012)",
                "formula": "нг→flame_retardant; LS/HF→low_smoke; HF→halogen_free; FR→fire_resistant; LTx→low_toxicity",
            })

    # --- дополнительные стандарты ---
    for pid, docs in EXTRA_STANDARDS.items():
        p = prod_by_id.get(pid)
        if p is None:
            continue
        cur = [p.get("standard")] if p.get("standard") else []
        cur += list(p.get("standards") or [])
        added = False
        for doc in docs:
            if doc not in cur:
                cur.append(doc)
                added = True
                filled_fields += 1
                log.append({"entity": "product", "id": pid, "field": "standard_refs+", "value": doc, "basis": "source"})
        if added:
            p["standard"] = cur[0] if cur else p.get("standard")
            p["standards"] = cur[1:]
            add_prov("product", pid, {
                "source_id": "src_industry_norms_list", "field_group": "standards", "basis": "source",
                "locator": "Лист «Отраслевые (ГОСТ_СП)» / «Международные (IEC_ISO)»: отраслевой стандарт для данной марки",
            })

    # --- служебное ---
    # Журнал дополняется, а не перезаписывается: иначе повторный прогон теряет
    # записи остальных слоёв (в поставке было 621 → 168). Дубликаты не добавляем.
    if log:
        known = {json.dumps(e, sort_keys=True, ensure_ascii=False) for e in existing_log}
        db["enrichment_log"] = existing_log + [
            e for e in log if json.dumps(e, sort_keys=True, ensure_ascii=False) not in known
        ]
    db["updated_at"] = CHECKED_AT
    used_ids = {r["source_id"] for r in db["provenance"]}
    for s in db["sources"]:
        if s["source_id"] in used_ids and s.get("status") == "unused":
            s["status"] = "used"

    print("sources +%d, standards +%d, provenance +%d, fields +%d, log %d" % (
        added_sources, added_standards, added_prov, filled_fields, len(log)))

    if not args.dry_run:
        db_path.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
