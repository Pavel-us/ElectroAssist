#!/usr/bin/env python3
"""Сборка A4-шаблонов протоколов, манифеста и клиентского JS-бандла.

    python3 data/protocol-templates/build_templates.py

Исходные DOCX лежат в data/protocol-templates/source/. Скрипт:
- переводит страницы на A4 (альбом для широких таблиц);
- добавляет {{logo}}, подписи всех подписантов, {{stamp_image}} и футер;
- создаёт универсальные техотчёт и служебную записку;
- пишет manifest.json, src/protocol-templates-index.js и
  src/protocol-templates-data.js (base64 DOCX для офлайн-загрузки).
"""
from __future__ import annotations
import base64, copy, json, pathlib, re, sys
from collections import OrderedDict
import docx
from docx.shared import Mm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.enum.section import WD_ORIENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = pathlib.Path(__file__).resolve().parents[2]
HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / 'source'
OUT = HERE
SRC_FILES = OrderedDict([
    ('elektromekhanika', ('ElectroAssist_Protokol_Elektromekhanika.docx', 'Протокол технического осмотра, контрольных измерений и проверки оборудования')),
    ('izolyatsiya', ('ElectroAssist_Protokol_Izolyatsiya.docx', 'Протокол измерения сопротивления изоляции')),
    ('kalibrovka_kipia', ('ElectroAssist_Protokol_Kalibrovka_KIPiA.docx', 'Протокол калибровки и проверки каналов КИПиА')),
    ('molniezashchita', ('ElectroAssist_Protokol_Molniezashchita.docx', 'Протокол проверки молниезащиты и заземления')),
    ('petlya_faza_nul', ('ElectroAssist_Protokol_Petlya_Faza_Nul.docx', 'Протокол проверки петли «фаза-ноль»')),
    ('progruzka_avtomatov', ('ElectroAssist_Protokol_Progruzka_Avtomatov.docx', 'Протокол проверки расцепителей автоматических выключателей')),
    ('silovoy_transformator', ('ElectroAssist_Protokol_Silovoy_Transformator.docx', 'Протокол испытаний силового трансформатора')),
    ('uzo_avdt', ('ElectroAssist_Protokol_UZO_AVDT.docx', 'Протокол проверки УЗО / АВДТ')),
    ('vizualny_osmotr', ('ElectroAssist_Protokol_Vizualny_Osmotr.docx', 'Протокол визуального осмотра')),
    ('zazemlenie_metallsvyaz', ('ElectroAssist_Protokol_Zazemlenie_Metallsvyaz.docx', 'Протокол измерения заземления и металлосвязи')),
    ('universalny_protokol', ('ElectroAssist_Universalny_Shablon_Protokola.docx', 'Универсальный протокол')),
])
OUT_FILES = {k: 'ElectroAssist_' + k + '.docx' for k in SRC_FILES}
OUT_FILES.update({
    'universalny_tehotchet': 'ElectroAssist_Universalny_Tekhnicheskiy_Otchet.docx',
    'universalnaya_zapiska': 'ElectroAssist_Universalnaya_Sluzhebnaya_Zapiska.docx',
    'temperaturnye_ispytaniya': 'ElectroAssist_temperaturnye_ispytaniya.docx',
})

PROFILE_FIELDS = OrderedDict([
    ('lab_name', 'Наименование организации / лаборатории'),
    ('contractor_name', 'Подрядчик'),
    ('default_customer_name', 'Заказчик по умолчанию'),
    ('default_customer_inn', 'ИНН заказчика по умолчанию'),
    ('company_name', 'Организация (для техосмотра)'),
    ('department_name', 'Подразделение / служба'),
    ('workshop_or_section', 'Участок / цех'),
    ('lab_address', 'Адрес организации'),
    ('lab_contacts', 'Телефон / e-mail'),
    ('lab_certificate', 'Свидетельство о регистрации ЭТЛ'),
    ('lab_cert_date', 'Дата выдачи свидетельства'),
    ('lab_cert_valid_until', 'Свидетельство действительно до'),
    ('city', 'Город'),
    ('chief_position', 'Должность утверждающего'),
    ('chief_engineer_name', 'ФИО утверждающего / главного инженера'),
    ('engineer_position', 'Должность исполнителя'),
    ('engineer_name', 'ФИО исполнителя'),
    ('assistant_name', 'ФИО помощника / второго исполнителя'),
    ('supervisor_position', 'Должность руководителя / мастера'),
    ('supervisor_name', 'ФИО руководителя / мастера'),
    ('approver_position', 'Должность согласующего'),
    ('approver_name', 'ФИО согласующего'),
    ('addressee_position', 'Должность адресата (служебная записка)'),
    ('addressee_organization', 'Организация адресата (служебная записка)'),
    ('addressee_name', 'ФИО адресата (служебная записка)'),
    ('memo_from_position', 'Должность отправителя в шапке записки (родительный падеж)'),
    ('memo_from_name', 'ФИО отправителя в шапке записки (родительный падеж)'),
])
SYSTEM_FIELDS = {
    'calc_summary_block': 'Блок «Расчётные данные (справочно)»',
    'normative_basis_block': 'Блок «Нормативная основа»',
    'calc_images_block': 'Блок «Графики и схемы расчётов»',
    'memo_header_block': 'Служебный блок шапки служебной записки',
    'engineer_signature_set': 'Служебный признак наличия подписи исполнителя',
}
SIGNATURE_FIELDS = {
    'engineer_signature': 'Подпись исполнителя',
    'assistant_signature': 'Подпись помощника / второго исполнителя',
    'chief_signature': 'Подпись утверждающего / главного инженера',
    'supervisor_signature': 'Подпись руководителя / мастера',
    'stamp_image': 'Печать организации',
    'logo': 'Логотип организации',
}
RECORD_FIELDS = OrderedDict([
    ('protocol_number', 'Номер протокола'),
    ('report_number', 'Номер отчёта'),
    ('document_number', 'Номер документа'),
    ('report_year', 'Год отчёта'),
    ('measurement_date', 'Дата проведения работ'),
    ('report_date', 'Дата документа'),
    ('document_date', 'Дата документа'),
    ('shift_or_time', 'Смена / время'),
    ('test_type', 'Вид испытаний / работ'),
    ('normative_profile', 'Нормативный профиль'),
    ('normative_basis', 'Нормативная основа'),
    ('customer_name', 'Заказчик'),
    ('customer_inn', 'ИНН заказчика'),
    ('object_name', 'Наименование объекта'),
    ('object_address', 'Адрес / место объекта'),
    ('equipment_name', 'Наименование оборудования'),
    ('equipment_id', 'ID оборудования'),
    ('inventory_number', 'Инвентарный номер'),
    ('maintenance_type', 'Вид работ / основание'),
    ('ambient_temp', 'Температура воздуха, °C'),
    ('humidity', 'Влажность, %'),
    ('pressure', 'Атмосферное давление, кПа'),
    ('load_mode', 'Режим нагрузки'),
    ('instrument_name', 'Наименование прибора'),
    ('instrument_serial', 'Заводской / инвентарный номер прибора'),
    ('instrument_range', 'Диапазон измерений'),
    ('instrument_accuracy', 'Класс точности / погрешность'),
    ('calibration_due_date', 'Дата следующей поверки / калибровки'),
    ('test_voltage_v', 'Испытательное напряжение, В'),
    ('conclusion_text', 'Заключение'),
    ('overall_status', 'Итоговый статус'),
    ('notes', 'Примечания / дефекты'),
    ('defects_and_actions', 'Выявленные замечания и действия'),
    ('recommendations', 'Рекомендации'),
    ('attachments_list', 'Приложения'),
    ('basis_text', 'Основание'),
    ('subject', 'Тема'),
    ('method_text', 'Методика расчёта'),
    ('result_summary', 'Краткие результаты расчёта'),
    ('memo_body', 'Текст служебной записки'),
    ('memo_results', 'Краткие результаты расчёта (служебная записка)'),
    ('memo_normative', 'Нормативная основа (кратко, необязательно)'),
    ('calculator_or_method_name', 'Методика / инструмент расчёта'),
    ('protocol_custom_title', 'Название протокола'),
    ('app_version', 'Версия приложения'),
    ('record_id', 'ID записи журнала'),
    ('faq_placeholder', 'Служебное поле'),
])
RECORD_FIELDS.update({
    'winding_average_temp_c': 'Средняя температура обмотки, °C',
    'winding_summary': 'Сводка по фазам обмотки',
    'cooling_model': 'Модель охлаждения',
    'cooling_r2': 'R² охлаждения',
    'cooling_quality': 'Качество охлаждения',
    'cooling_shutdown_temp_c': 'Температура обмотки при отключении, °C',
    'tcr_result': 'Результат TCR (ppm/°C; α; Rref)',
    'tcr_r2': 'R² регрессии TCR',
    'tcr_uncertainty': 'Неопределённость TCR',
    'tcr_reference_temp_c': 'Опорная температура TCR, °C',
    'correction_point': 'Точка измерения для коррекции',
    'correction_material': 'Материал / марка при коррекции',
    'correction_tcr': 'TCR / α при коррекции',
    'correction_source': 'Источник TCR при коррекции',
    'correction_status': 'Статус значения TCR',
    'correction_result': 'Результат коррекции сопротивления',
    'correction_uncertainty': 'Неопределённость коррекции',
})
MANUAL_LABELS = {
    'row_num': '№ п/п', 'row_status': 'Вывод / статус строки', 'measured_value': 'Фактическое значение',
    'normative_limit': 'Норма / допустимое значение', 'unit': 'Ед. изм.', 'parameter_name': 'Контролируемый параметр',
    'point_or_tag': 'Точка измерения / тег', 'deviation_or_error': 'Отклонение / погрешность',
    'unit_or_circuit': 'Проверяемый узел / цепь', 'circuit_name': 'Наименование линии / участка',
    'cable_spec': 'Марка кабеля / сечение', 'nominal_v': 'Рабочее напряжение, В',
    'r_l1_n': 'L1-N, МОм', 'r_l2_n': 'L2-N, МОм', 'r_l3_n': 'L3-N, МОм',
    'r_l1_pe': 'L1-PE, МОм', 'r_l2_pe': 'L2-PE, МОм', 'r_l3_pe': 'L3-PE, МОм', 'r_n_pe': 'N-PE, МОм',
    'min_allowed_mohm': 'Норма R_из, МОм', 'point_pct': 'Точка, %', 'ref_pv_value': 'Эталонное значение',
    'expected_signal': 'Расчётный выходной сигнал', 'measured_up': 'Измерено (прямой ход)',
    'measured_down': 'Измерено (обратный ход)', 'abs_error': 'Абс. погрешность', 'fiducial_error_pct': 'Привед. погрешность, %',
    'hysteresis_pct': 'Вариация, %', 'tag_name': 'Позиция (TAG)', 'sensor_model': 'Тип / модель датчика',
    'sensor_serial': 'Заводской номер датчика', 'pv_range_unit': 'Диапазон измерений', 'output_signal_type': 'Выходной сигнал / НСХ',
    'max_permissible_error': 'Предел доп. погрешности', 'breaker_model_in': 'Аппарат защиты (тип, Iн)',
    'trip_curve_ia': 'Характеристика / I_эмр', 'phase_voltage_v': 'U_ф, В', 'z_loop_ohm': 'Z петли, Ом',
    'ik1_short_circuit_a': 'I_кз, А', 'trip_ratio': 'Кратность I_кз / I_н', 'trip_time_s': 'Время отключения, с',
    'lps_element_name': 'Элемент молниезащиты', 'conductor_material_mm2': 'Материал и сечение',
    'joint_condition': 'Состояние соединений', 'r_joint_ohm': 'R_перех, Ом',
    'r_ground_corrected_ohm': 'R_ЗУ привед., Ом', 'r_ground_max_ohm': 'Норма R_ЗУ, Ом',
    'grounding_point': 'Место измерения / назначение ЗУ', 'electrode_distance_m': 'Схема / расстояние',
    'r_measured_ohm': 'R_изм, Ом', 'r_corrected_ohm': 'R_привед., Ом', 'r_max_allowed_ohm': 'Норма R_доп, Ом',
    'bond_num': '№ п/п', 'bonded_element': 'Заземляемый элемент', 'pe_cross_section': 'Сечение PE, мм²',
    'r_continuity_ohm': 'R_перех, Ом', 'r_bond_max_ohm': 'Норма R_доп, Ом', 'bond_status': 'Вывод',
    'breaker_type_in_curve': 'Тип АВ, Iн, кривая', 'tested_pole': 'Проверяемый полюс',
    'test_current_a': 'Ток испытания, А', 'current_ratio': 'Кратность Iисп/Iн',
    'measured_trip_s': 'Время сраб. изм., с', 'allowed_trip_s': 'Допуст. время, с',
    'rcd_type_in': 'Тип УЗО / АВДТ', 'idn_nominal_ma': 'Ном. дифф. ток IΔn, мА',
    'i_no_trip_ma': 'Ток несраб., мА', 'i_trip_measured_ma': 'Ток сраб. IΔ, мА',
    'trip_time_ms': 'Время откл., мс', 'max_trip_time_ms': 'Норма t_откл, мс',
    'transformer_type': 'Тип трансформатора', 'transformer_serial_year': 'Заводской № / год',
    'rated_power_kva': 'Мощность Sном, кВА', 'hv_lv_voltage_kv': 'Напряжение ВН/НН, кВ',
    'vector_group': 'Схема и группа соединения', 'oil_winding_temp_c': 'Температура масла/обмоток, °C',
    'ins_num': '№ измерения', 'ins_scheme': 'Схема измерения', 'r15_mohm': 'R15, МОм',
    'r60_mohm': 'R60, МОм', 'k_abs': 'K_абс', 'ins_norm': 'Норма R60 / K_абс', 'ins_status': 'Вывод',
    'tap_pos': 'Ступень ПБВ', 'winding_side': 'Обмотка', 'r_ab_ohm': 'R_AB, Ом',
    'r_bc_ohm': 'R_BC, Ом', 'r_ca_ohm': 'R_CA, Ом', 'r_unbalance_pct': 'Разброс ΔR, %',
    'turn_ratio_dev': 'K_тр и отклонение', 'dc_status': 'Вывод',
    'check_item_description': 'Проверяемый элемент и требование', 'normative_ref': 'Нормативный документ',
    'inspection_result': 'Результат проверки', 'lps_level': 'Категория / уровень молниезащиты',
    'soil_condition': 'Состояние грунта', 'season_factor': 'Коэффициент сезонности',
    'work_num': '№ п/п', 'unit_name': 'Узел / агрегат', 'work_description': 'Выполненные работы',
    'measured_result': 'Результат / замер', 'work_status': 'Статус', 'mat_num': '№ п/п',
    'material_name': 'Материал, ЗИП', 'mat_unit': 'Ед. изм.', 'mat_qty': 'Кол-во', 'mat_note': 'Примечание',
    'result_param': 'Параметр', 'result_value': 'Значение', 'result_unit': 'Ед. изм.', 'result_note': 'Примечание',
}
MANUAL_LABELS.update({
    'phase_code': 'Фаза', 'phase_material': 'Материал обмотки',
    'r_cold_ohm': 'R холодной, Ом', 't_cold_c': 'T холодной, °C',
    'material_k_c': 'K, °C', 'r_hot_ohm': 'R горячей, Ом', 't_hot_c': 'T горячей, °C',
    'temp_uncertainty_c': 'Неопределённость T, °C', 'phase_measured_at': 'Время измерения',
    'phase_note': 'Примечание / статус фазы',
    'cooling_phase': 'Фаза', 'cooling_time_s': 'Время, с',
    'cooling_temperature_c': 'Температура, °C', 'cooling_resistance_ohm': 'Сопротивление, Ом',
    'cooling_note': 'Примечание',
    'tcr_point_no': '№ точки', 'tcr_temperature_c': 'Температура, °C',
    'tcr_resistance_ohm': 'Сопротивление, Ом', 'tcr_excluded': 'Исключена / статус',
    'tcr_comment': 'Примечание',
    'temp_point_no': '№ точки', 'temp_point_category': 'Категория', 'temp_point_name': 'Название',
    'temp_point_temperature_c': 'Температура, °C', 'temp_point_location': 'Место измерения',
    'temp_point_method': 'Метод измерения', 'temp_point_measured_at': 'Дата и время',
    'temp_point_instrument': 'Прибор', 'temp_point_uncertainty_c': 'u(T), °C',
    'temp_point_comment': 'Комментарий', 'temp_point_selected': 'Для коррекции',
})
LABELS = dict(PROFILE_FIELDS)
LABELS.update(SYSTEM_FIELDS)
LABELS.update(RECORD_FIELDS)
LABELS.update(SIGNATURE_FIELDS)
LABELS.update(MANUAL_LABELS)
# additional field labels for new universal docs
LABELS.update({
    'document_number': 'Номер документа', 'report_date': 'Дата документа', 'object_name': 'Наименование объекта',
    'basis_text': 'Основание', 'method_text': 'Методика / расчёт', 'result_summary': 'Краткие результаты расчёта',
    'normative_basis': 'Нормативная основа', 'attachments_list': 'Приложения', 'subject': 'Тема',
})

def label_for(name):
    if name in LABELS: return LABELS[name]
    return name.replace('_', ' ').strip().capitalize()

def set_a4(doc, landscape):
    for sec in doc.sections:
        sec.orientation = WD_ORIENT.LANDSCAPE if landscape else WD_ORIENT.PORTRAIT
        if landscape:
            sec.page_width, sec.page_height = Mm(297), Mm(210)
            sec.left_margin = sec.right_margin = Mm(15)
            sec.top_margin = sec.bottom_margin = Mm(15)
        else:
            sec.page_width, sec.page_height = Mm(210), Mm(297)
            sec.left_margin = Mm(20); sec.right_margin = Mm(15)
            sec.top_margin = sec.bottom_margin = Mm(15)
        sec.header_distance = Mm(8); sec.footer_distance = Mm(8)

def insert_paragraph_before(cell_or_doc, first_p, text):
    p = cell_or_doc.add_paragraph(text)
    first_p._p.addprevious(p._p)
    return p

def add_page_field(par, instr=' PAGE '):
    run = par.add_run()
    fld = OxmlElement('w:fldChar'); fld.set(qn('w:fldCharType'), 'begin')
    field_instr = OxmlElement('w:instrText'); field_instr.set(qn('xml:space'), 'preserve'); field_instr.text = instr
    sep = OxmlElement('w:fldChar'); sep.set(qn('w:fldCharType'), 'separate')
    txt = OxmlElement('w:t'); txt.text = '1'
    end = OxmlElement('w:fldChar'); end.set(qn('w:fldCharType'), 'end')
    run._r.append(fld); run._r.append(field_instr); run._r.append(sep); run._r.append(txt); run._r.append(end)

def add_footer(doc, token='protocol_number', prefix='Протокол № '):
    for sec in doc.sections:
        f = sec.footer
        p = f.paragraphs[0] if f.paragraphs else f.add_paragraph()
        p.text = ''
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(prefix + '{{' + token + '}}')
        r.font.size = Pt(8); r.font.name = 'Times New Roman'
        r2 = p.add_run('        Страница ')
        r2.font.size = Pt(8); r2.font.name = 'Times New Roman'
        add_page_field(p)
        for rr in p.runs:
            rr.font.size = Pt(8)
            rr.font.name = 'Times New Roman'

def add_logo(doc):
    if not doc.paragraphs:
        doc.add_paragraph('{{logo}}')
        return
    first = doc.paragraphs[0]
    p = insert_paragraph_before(doc, first, '{{logo}}')
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_after = Pt(2)

def add_contractor_and_calc_blocks(doc):
    # строка «Подрядчик» после первого абзаца с lab_name
    target = None
    for p in doc.paragraphs:
        if '{{lab_name}}' in p.text:
            target = p; break
    if target is None and doc.paragraphs:
        target = doc.paragraphs[0]
    if target is not None:
        np = doc.add_paragraph('Подрядчик: {{contractor_name}}')
        np.runs[0].font.size = Pt(9)
        np.runs[0].font.name = 'Times New Roman'
        target._p.addnext(np._p)
    # справочные блоки расчёта и нормативной основы перед заключением
    concl = None
    for p in doc.paragraphs:
        if '{{conclusion_text}}' in p.text:
            concl = p; break
    if concl is not None:
        p1 = doc.add_paragraph('{{normative_basis_block}}')
        p2 = doc.add_paragraph('{{calc_summary_block}}')
        p3 = doc.add_paragraph('{{calc_images_block}}')
        for pp in (p1, p2, p3):
            pp.runs[0].font.size = Pt(9)
            pp.runs[0].font.name = 'Times New Roman'
        concl._p.addprevious(p1._p)
        concl._p.addprevious(p2._p)
        concl._p.addprevious(p3._p)

def add_signature_placeholders(doc):
    if not doc.tables: return
    sig = None
    for tb in reversed(doc.tables):
        txt = '\n'.join(c.text for row in tb.rows for c in row.cells)
        if any(x in txt for x in ('engineer_name', 'assistant_name', 'chief_engineer_name', 'supervisor_name')):
            sig = tb; break
    if sig is None: return
    mapping = [
        ('engineer_name', 'engineer_signature'),
        ('assistant_name', 'assistant_signature'),
        ('chief_engineer_name', 'chief_signature'),
        ('supervisor_name', 'supervisor_signature'),
    ]
    for row in sig.rows:
        for cell in row.cells:
            for name_tok, sig_tok in mapping:
                if '{{' + name_tok + '}}' in cell.text and sig_tok not in cell.text:
                    if cell.paragraphs:
                        p = cell.add_paragraph('{{' + sig_tok + '}}')
                        p._p.getparent().remove(p._p)
                        cell.paragraphs[0]._p.addprevious(p._p)
                        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
                    break
    # stamp in last cell of last row
    try:
        last_cell = sig.rows[-1].cells[-1]
        p = last_cell.add_paragraph('{{stamp_image}}')
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    except Exception:
        pass

def fix_landscape_tables(doc):
    # make wide table widths scale to available page width
    for tb in doc.tables:
        try:
            tb.autofit = True
        except Exception:
            pass

def ensure_placeholders_intact(xml):
    # report any broken/escaped tokens
    broken = re.findall(r'\{\{[^{}]{0,80}$', xml)
    return broken

def extract_placeholders(doc):
    texts = [p.text for p in doc.paragraphs]
    for tb in doc.tables:
        for row in tb.rows:
            for c in row.cells:
                texts.append(c.text)
    for sec in doc.sections:
        for p in sec.footer.paragraphs: texts.append(p.text)
        for p in sec.header.paragraphs: texts.append(p.text)
    return sorted(set(t for t in re.findall(r'\{\{([a-zA-Z0-9_]+)\}\}', '\n'.join(texts)) if t not in ('else', 'if', 'endif')))

REPEAT_TOKENS = ['row_num', 'bond_num', 'ins_num', 'tap_pos', 'point_pct', 'work_num', 'mat_num', 'instrument_name', 'result_param', 'phase_code', 'cooling_phase', 'temp_point_no', 'tcr_point_no']

def detect_tables(doc):
    out = []
    for ti, tb in enumerate(doc.tables):
        rows = tb.rows
        placeholders_by_row = []
        for ri, row in enumerate(rows):
            cells = []
            seen = set()
            for c in row.cells:
                if id(c._tc) in seen: continue
                seen.add(id(c._tc)); cells.append(c.text)
            ordered = []
            for cell_text in cells:
                for tok in re.findall(r'\{\{([a-zA-Z0-9_]+)\}\}', cell_text):
                    if tok not in ordered: ordered.append(tok)
            placeholders_by_row.append(ordered)
        repeat = None
        for ri, toks in enumerate(placeholders_by_row):
            hit = [t for t in toks if t in REPEAT_TOKENS]
            if hit:
                repeat = {'rowIndex': ri, 'tokens': toks, 'token': hit[0]}
                break
        if repeat:
            tok = repeat['token']
            base_key = {'row_num':'results','bond_num':'bonds','instrument_name':'instruments','ins_num':'insulation',
                        'tap_pos':'windings','point_pct':'points','work_num':'works','mat_num':'materials','result_param':'results',
                        'phase_code':'phases','cooling_phase':'cooling','temp_point_no':'temperature_points','tcr_point_no':'tcr_points'}.get(tok, tok)
            key = base_key
            if any(x.get('key') == key for x in out):
                i = 2
                while any(x.get('key') == key + str(i) for x in out): i += 1
                key = key + str(i)
            repeat['deleteAfter'] = True
            out.append({'index': ti, 'key': key, 'rowIndex': repeat['rowIndex'], 'columns': repeat['tokens'], 'token': tok})
    return out

def make_universal_report(path):
    doc = docx.Document()
    set_a4(doc, False)
    st = doc.styles['Normal']; st.font.name = 'Times New Roman'; st.font.size = Pt(11)
    add_logo(doc)
    for text, bold, size, align in [
        ('{{lab_name}}', True, 14, WD_ALIGN_PARAGRAPH.CENTER),
        ('Адрес: {{lab_address}} | Телефон: {{lab_contacts}} | Свидетельство ЭТЛ: {{lab_certificate}}', False, 9, WD_ALIGN_PARAGRAPH.CENTER),
        ('ТЕХНИЧЕСКИЙ ОТЧЁТ (ЗАКЛЮЧЕНИЕ) № {{report_number}}', True, 13, WD_ALIGN_PARAGRAPH.CENTER),
        ('по расчёту и проверке технического решения', False, 11, WD_ALIGN_PARAGRAPH.CENTER),
        ('Дата: {{report_date}} | Город: {{city}}', False, 10, WD_ALIGN_PARAGRAPH.CENTER),
    ]:
        p = doc.add_paragraph(); p.alignment = align
        r = p.add_run(text); r.bold = bold; r.font.size = Pt(size); r.font.name = 'Times New Roman'
    doc.add_paragraph('1. Общие сведения')
    t = doc.add_table(rows=0, cols=2); t.style = 'Table Grid'
    meta = [
        ('Подрядчик', '{{contractor_name}}'),
        ('Заказчик', '{{customer_name}} (ИНН: {{customer_inn}})'),
        ('Объект', '{{object_name}}'),
        ('Адрес / место объекта', '{{object_address}}'),
        ('Оборудование / узел', '{{equipment_name}} (Инв. №: {{inventory_number}}, ID: {{equipment_id}})'),
        ('Основание', '{{basis_text}}'),
        ('Вид работ / проверки', '{{test_type}}'),
        ('Нормативный профиль / основание', '{{normative_profile}}; {{normative_basis}}'),
    ]
    for a, b in meta:
        row = t.add_row().cells; row[0].text = a; row[1].text = b
    for heading, tok in [
        ('2. Исходные данные и методика', '{{method_text}}'),
        ('3. Нормативная основа', '{{normative_basis}}'),
        ('4. Результаты расчёта', '{{result_summary}}'),
        ('5. Выводы и рекомендации', '{{conclusion_text}}\n{{recommendations}}\nСтатус: {{overall_status}}'),
        ('6. Примечания', '{{notes}}'),
        ('7. Приложения', '{{attachments_list}}'),
    ]:
        p = doc.add_paragraph(); r = p.add_run(heading); r.bold = True
        doc.add_paragraph(tok)
    p = doc.add_paragraph(); r = p.add_run('Результаты расчёта (таблица)'); r.bold = True
    rt = doc.add_table(rows=2, cols=4); rt.style = 'Table Grid'
    heads = ['Параметр', 'Значение', 'Ед. изм.', 'Примечание']
    for i, h in enumerate(heads): rt.rows[0].cells[i].text = h
    row_tokens = ['result_param', 'result_value', 'result_unit', 'result_note']
    for i, tok in enumerate(row_tokens): rt.rows[1].cells[i].text = '{{' + tok + '}}'
    doc.add_paragraph('{{calc_images_block}}')
    doc.add_paragraph('Подписи:')
    stb = doc.add_table(rows=4, cols=3); stb.style = 'Table Grid'
    sig_rows = [
        ('Исполнитель', '{{engineer_position}}', '{{engineer_signature}} {{engineer_name}}'),
        ('Проверил / утвердил', '{{chief_position}}', '{{chief_signature}} {{chief_engineer_name}}'),
    ]
    ri = 0
    for role, pos, name in sig_rows + [('', '(должность)', '(подпись, Ф.И.О.)')]:
        cells = stb.rows[ri].cells; cells[0].text = role; cells[1].text = '(' + pos + ')' if not pos.startswith('(') else pos; cells[2].text = name; ri += 1
    last = stb.rows[3].cells[2]; last.text = '{{stamp_image}}'; last.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p = doc.add_paragraph('Сформировано в ElectroAssist (v{{app_version}}) | Запись журнала: {{record_id}}')
    p.runs[0].font.size = Pt(8)
    add_footer(doc, 'report_number', 'Отчёт № ')
    doc.save(path)

def _memo_run(p, text, bold=False, size=14):
    r = p.add_run(text)
    r.font.name = 'Times New Roman'
    r.font.size = Pt(size)
    r.bold = bold
    return r


def _memo_tab(p, size=14):
    r = p.add_run('\t')
    r.font.name = 'Times New Roman'
    r.font.size = Pt(size)
    return r


def make_universal_memo(path):
    doc = docx.Document()
    set_a4(doc, False)
    sec = doc.sections[0]
    sec.left_margin = Mm(20)
    sec.right_margin = Mm(10)
    sec.top_margin = Mm(20)
    sec.bottom_margin = Mm(20)
    sec.header_distance = Mm(10)
    sec.footer_distance = Mm(10)
    st = doc.styles['Normal']
    st.font.name = 'Times New Roman'
    st.font.size = Pt(14)
    st.paragraph_format.line_spacing = 1.15
    st.paragraph_format.space_after = Pt(0)

    # Шапка без таблицы: логотип сверху слева, ниже — служебный блок шапки (формируется движком).
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(2)
    _memo_run(p, '{{logo}}', False, 14)
    doc.add_paragraph('{{memo_header_block}}')

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(30)
    _memo_run(p, 'СЛУЖЕБНАЯ ЗАПИСКА', True, 14)
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    _memo_run(p, '{{#if document_date}}{{document_date}}{{else}}«___» ______________ 20__ г.{{/if}} {{#if document_number}}№ {{document_number}}{{else}}№ __________{{/if}}', False, 14)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.keep_with_next = True
    _memo_run(p, '{{#if subject}}{{subject}}{{/if}}', True, 14)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.first_line_indent = Mm(12.5)
    p.paragraph_format.space_before = Pt(12)
    _memo_run(p, '{{#if memo_body}}{{memo_body}}{{/if}}', False, 14)
    p = doc.add_paragraph()
    p.paragraph_format.first_line_indent = Mm(12.5)
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.keep_with_next = True
    _memo_run(p, '{{#if memo_results}}Результаты расчёта и выводы:{{/if}}', True, 14)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.first_line_indent = Mm(12.5)
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_before = Pt(4)
    _memo_run(p, '{{#if memo_results}}{{memo_results}}{{/if}}', False, 14)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.first_line_indent = Mm(12.5)
    p.paragraph_format.space_before = Pt(6)
    _memo_run(p, '{{#if conclusion_text}}{{conclusion_text}}{{/if}}', False, 14)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.first_line_indent = Mm(12.5)
    p.paragraph_format.space_before = Pt(6)
    _memo_run(p, '{{#if memo_normative}}Нормативная основа: {{memo_normative}}{{/if}}', False, 14)
    p = doc.add_paragraph()
    p.paragraph_format.first_line_indent = Mm(12.5)
    p.paragraph_format.space_before = Pt(6)
    _memo_run(p, '{{#if attachments_list}}Приложение: {{attachments_list}}{{/if}}', False, 14)
    doc.add_paragraph('{{calc_images_block}}')

    # Подпись без таблицы: абзацы с табуляторами — должность, линия/подпись, ФИО (дата только в шапке).
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(12)
    spacer.paragraph_format.space_after = Pt(0)
    spacer.paragraph_format.line_spacing = Pt(12)
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    for pos, align in [(Mm(81), WD_TAB_ALIGNMENT.CENTER), (Mm(180), WD_TAB_ALIGNMENT.RIGHT)]:
        p.paragraph_format.tab_stops.add_tab_stop(pos, align)
    # Якорь подписи находится в той же строке, чтобы изображение было привязано к полю «подпись».
    _memo_run(p, '{{engineer_signature}}', False, 14)
    _memo_run(p, '{{#if engineer_position}}{{engineer_position}}{{else}}_____________{{/if}}', False, 14)
    _memo_tab(p)
    _memo_run(p, '_____________', False, 14)
    _memo_tab(p)
    _memo_run(p, '{{#if engineer_name}}{{engineer_name}}{{else}}_____________{{/if}}', False, 14)

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    for pos, align in [(Mm(16), WD_TAB_ALIGNMENT.CENTER), (Mm(81), WD_TAB_ALIGNMENT.CENTER), (Mm(164), WD_TAB_ALIGNMENT.CENTER)]:
        p.paragraph_format.tab_stops.add_tab_stop(pos, align)
    for hint in ('\t{{#if engineer_position}}{{else}}(должность){{/if}}', '\t{{#if engineer_signature_set}}{{else}}(подпись){{/if}}', '\t{{#if engineer_name}}{{else}}(Ф.И.О){{/if}}'):
        _memo_run(p, hint, False, 8)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    _memo_run(p, '{{stamp_image}}', False, 14)
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(16)
    _memo_run(p, '{{#if record_id}}Сформировано в ElectroAssist (v{{app_version}}) | Запись журнала: {{record_id}}{{/if}}', False, 8)

    # Нижний колонтитул: номер записки (если заполнен) и нумерация страниц.
    footer = sec.footer
    fp = footer.paragraphs[0] if footer.paragraphs else footer.add_paragraph()
    fp.text = ''
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = fp.add_run('{{#if document_number}}Служебная записка № {{document_number}}        {{/if}}')
    r.font.name = 'Times New Roman'; r.font.size = Pt(8)
    r = fp.add_run('Страница '); r.font.name = 'Times New Roman'; r.font.size = Pt(8)
    add_page_field(fp, ' PAGE ')
    r = fp.add_run(' из '); r.font.name = 'Times New Roman'; r.font.size = Pt(8)
    add_page_field(fp, ' NUMPAGES ')
    for rr in fp.runs:
        rr.font.name = 'Times New Roman'; rr.font.size = Pt(8)
    doc.save(path)

def make_temperature_protocol(path):
    doc = docx.Document()
    set_a4(doc, True)
    st = doc.styles['Normal']; st.font.name = 'Times New Roman'; st.font.size = Pt(10)
    add_logo(doc)
    for text, bold, size, align in [
        ('{{lab_name}}', True, 14, WD_ALIGN_PARAGRAPH.CENTER),
        ('Адрес: {{lab_address}} | Телефон: {{lab_contacts}} | Свидетельство ЭТЛ: {{lab_certificate}}', False, 9, WD_ALIGN_PARAGRAPH.CENTER),
        ('ПРОТОКОЛ № {{protocol_number}}', True, 13, WD_ALIGN_PARAGRAPH.CENTER),
        ('температурных испытаний обмоток и определения TCR', True, 11, WD_ALIGN_PARAGRAPH.CENTER),
        ('Дата: {{measurement_date}}', False, 10, WD_ALIGN_PARAGRAPH.CENTER),
    ]:
        p = doc.add_paragraph(); p.alignment = align
        r = p.add_run(text); r.bold = bold; r.font.size = Pt(size); r.font.name = 'Times New Roman'

    def heading(text):
        p = doc.add_paragraph(); r = p.add_run(text); r.bold = True; r.font.size = Pt(11); r.font.name = 'Times New Roman'

    def kv_table(rows):
        t = doc.add_table(rows=0, cols=2); t.style = 'Table Grid'
        for a, b in rows:
            cells = t.add_row().cells; cells[0].text = a; cells[1].text = b
            for cell in cells:
                for par in cell.paragraphs:
                    for run in par.runs:
                        run.font.size = Pt(9.5); run.font.name = 'Times New Roman'
        return t

    def grid_table(headers, tokens):
        t = doc.add_table(rows=2, cols=len(headers)); t.style = 'Table Grid'
        for i, h in enumerate(headers):
            t.rows[0].cells[i].text = h
            t.rows[1].cells[i].text = '{{' + tokens[i] + '}}'
        for row in t.rows:
            for cell in row.cells:
                for par in cell.paragraphs:
                    for run in par.runs:
                        run.font.size = Pt(8.5); run.font.name = 'Times New Roman'
        return t

    heading('1. Общие сведения')
    kv_table([
        ('Подрядчик', '{{contractor_name}}'),
        ('Заказчик', '{{customer_name}} (ИНН: {{customer_inn}})'),
        ('Объект', '{{object_name}}'),
        ('Адрес / место объекта', '{{object_address}}'),
        ('Оборудование / узел', '{{equipment_name}} (Инв. №: {{inventory_number}}, ID: {{equipment_id}})'),
        ('Вид испытаний / работ', '{{test_type}}'),
        ('Методика', '{{method_text}}'),
        ('Нормативный профиль / основание', '{{normative_profile}}; {{normative_basis}}'),
        ('Условия окружающей среды', 'Температура: {{ambient_temp}} °C; влажность: {{humidity}} %; давление: {{pressure}} кПа'),
    ])

    heading('2. Средства измерений')
    grid_table(['Дата следующей поверки', 'Класс точности / погрешность', 'Прибор', 'Диапазон', 'Заводской / инв. номер'],
               ['calibration_due_date', 'instrument_accuracy', 'instrument_name', 'instrument_range', 'instrument_serial'])

    heading('3. Измерение сопротивления и температуры обмоток')
    doc.add_paragraph('Метод сопротивления: T₂ = (R₂/R₁)·(K + T₁) − K. Проверьте источник K и условия измерения.')
    grid_table(['Фаза', 'Материал', 'R холодной, Ом', 'T холодной, °C', 'K, °C', 'R горячей, Ом', 'T горячей, °C', 'Неопределённость T, °C', 'Время измерения', 'Примечание'],
               ['phase_code', 'phase_material', 'r_cold_ohm', 't_cold_c', 'material_k_c', 'r_hot_ohm', 't_hot_c', 'temp_uncertainty_c', 'phase_measured_at', 'phase_note'])
    doc.add_paragraph('Средняя температура обмотки, °C: {{winding_average_temp_c}}')
    doc.add_paragraph('Сводка по фазам: {{winding_summary}}')

    heading('4. Охлаждение после отключения')
    grid_table(['Фаза', 'Время, с', 'Температура, °C', 'Сопротивление, Ом', 'Примечание'],
               ['cooling_phase', 'cooling_time_s', 'cooling_temperature_c', 'cooling_resistance_ohm', 'cooling_note'])
    doc.add_paragraph('Модель: {{cooling_model}}; R²: {{cooling_r2}}; качество: {{cooling_quality}}; температура при отключении: {{cooling_shutdown_temp_c}} °C')

    heading('5. Температурные точки объекта')
    grid_table(['№', 'Категория', 'Название', 'Температура, °C', 'Место измерения', 'Метод', 'Дата и время', 'Прибор', 'u(T), °C', 'Комментарий', 'Для коррекции'],
               ['temp_point_no', 'temp_point_category', 'temp_point_name', 'temp_point_temperature_c', 'temp_point_location', 'temp_point_method', 'temp_point_measured_at', 'temp_point_instrument', 'temp_point_uncertainty_c', 'temp_point_comment', 'temp_point_selected'])

    heading('6. Экспериментальное определение TCR')
    grid_table(['№ точки', 'Температура, °C', 'Сопротивление, Ом', 'Исключена / статус', 'Примечание'],
               ['tcr_point_no', 'tcr_temperature_c', 'tcr_resistance_ohm', 'tcr_excluded', 'tcr_comment'])
    doc.add_paragraph('Результат TCR: {{tcr_result}}; R²: {{tcr_r2}}; неопределённость: {{tcr_uncertainty}}; Tref: {{tcr_reference_temp_c}} °C')

    heading('7. Температурная коррекция сопротивления')
    kv_table([
        ('Точка измерения', '{{correction_point}}'),
        ('Материал / марка', '{{correction_material}}'),
        ('TCR / α', '{{correction_tcr}}'),
        ('Источник TCR', '{{correction_source}}'),
        ('Статус значения TCR', '{{correction_status}}'),
        ('Результат коррекции', '{{correction_result}}'),
        ('Неопределённость', '{{correction_uncertainty}}'),
    ])

    heading('8. Заключение')
    doc.add_paragraph('{{normative_basis_block}}')
    doc.add_paragraph('{{calc_summary_block}}')
    doc.add_paragraph('Заключение: {{conclusion_text}}')
    doc.add_paragraph('Итоговый статус: {{overall_status}}')

    heading('9. Примечания и приложения')
    doc.add_paragraph('Примечания: {{notes}}')
    doc.add_paragraph('Приложения: {{attachments_list}}')
    doc.add_paragraph('{{calc_images_block}}')

    heading('Подписи')
    stb = doc.add_table(rows=0, cols=3); stb.style = 'Table Grid'
    sig_rows = [
        ('Исполнитель', '{{engineer_position}}', '{{engineer_name}}', '{{engineer_signature}}'),
        ('Помощник / второй исполнитель', '', '{{assistant_name}}', '{{assistant_signature}}'),
        ('Проверил / утвердил', '{{chief_position}}', '{{chief_engineer_name}}', '{{chief_signature}}'),
        ('Руководитель / мастер', '{{supervisor_position}}', '{{supervisor_name}}', '{{supervisor_signature}}'),
        ('Печать организации', '', '', '{{stamp_image}}'),
    ]
    for a, b, name_tok, sig_tok in sig_rows:
        cells = stb.add_row().cells; cells[0].text = a; cells[1].text = b; cells[2].text = name_tok
        if sig_tok:
            sig_par = cells[2].add_paragraph(sig_tok)
        for cell in cells:
            for par in cell.paragraphs:
                for run in par.runs:
                    run.font.size = Pt(9); run.font.name = 'Times New Roman'
    p = doc.add_paragraph('Сформировано в ElectroAssist (v{{app_version}}) | Запись: {{record_id}}')
    p.runs[0].font.size = Pt(8); p.runs[0].font.name = 'Times New Roman'
    add_footer(doc, 'protocol_number', 'Протокол № ')
    doc.save(path)

def process_source(src_path, dst_path):
    doc = docx.Document(src_path)
    # detect orientation by max table cols before changes
    max_cols = max((len(tb.columns) for tb in doc.tables), default=0)
    landscape = max_cols >= 8
    set_a4(doc, landscape)
    add_logo(doc)
    add_contractor_and_calc_blocks(doc)
    add_signature_placeholders(doc)
    add_footer(doc)
    fix_landscape_tables(doc)
    doc.save(dst_path)
    return landscape

def main():
    templates = []
    processed = {}
    for tid, (fname, title) in SRC_FILES.items():
        src = SRC / fname
        if not src.exists():
            raise SystemExit(f'missing source template {src}')
        dst = OUT / OUT_FILES[tid]
        landscape = process_source(src, dst)
        processed[tid] = dst
        doc = docx.Document(dst)
        toks = extract_placeholders(doc)
        tables = detect_tables(doc)
        templates.append({
            'id': tid, 'title': title, 'kind': 'protocol', 'file': OUT_FILES[tid],
            'orientation': 'landscape' if landscape else 'portrait',
            'format': 'A4', 'standards': ['ГОСТ Р 58973-2020', 'ГОСТ ISO/IEC 17025-2019 (7.8.2–7.8.3)', 'ГОСТ 8.417-2002'],
            'placeholders': toks, 'tables': tables,
        })
        print('processed', tid, 'orientation', 'landscape' if landscape else 'portrait', 'placeholders', len(toks), 'repeat tables', len(tables))
    # new universal documents
    rep = OUT / OUT_FILES['universalny_tehotchet']; make_universal_report(rep); processed['universalny_tehotchet'] = rep
    doc = docx.Document(rep); toks = extract_placeholders(doc); tables = detect_tables(doc)
    templates.append({
        'id': 'universalny_tehotchet', 'title': 'Универсальный технический отчёт (заключение по расчёту)',
        'kind': 'report', 'file': OUT_FILES['universalny_tehotchet'], 'orientation': 'portrait', 'format': 'A4',
        'standards': ['ГОСТ Р 58973-2020', 'ГОСТ 8.417-2002', 'ГОСТ ISO/IEC 17025-2019 (справочно, разделы 7.8.2–7.8.3)'],
        'placeholders': toks, 'tables': tables,
    })
    memo = OUT / OUT_FILES['universalnaya_zapiska']; make_universal_memo(memo); processed['universalnaya_zapiska'] = memo
    doc = docx.Document(memo); toks = extract_placeholders(doc); tables = detect_tables(doc)
    toks = sorted(set(toks) | {'lab_name', 'lab_address', 'lab_contacts', 'addressee_position', 'addressee_organization', 'addressee_name', 'engineer_position', 'engineer_name', 'memo_from_position', 'memo_from_name'})
    templates.append({
        'id': 'universalnaya_zapiska', 'title': 'Универсальная служебная записка',
        'kind': 'memo', 'file': OUT_FILES['universalnaya_zapiska'], 'orientation': 'portrait', 'format': 'A4',
        'standards': ['ГОСТ Р 58973-2020', 'ГОСТ 8.417-2002', 'ГОСТ Р 7.0.97-2016'],
        'placeholders': toks, 'tables': tables,
    })
    temp = OUT / OUT_FILES['temperaturnye_ispytaniya']; make_temperature_protocol(temp); processed['temperaturnye_ispytaniya'] = temp
    doc = docx.Document(temp); toks = extract_placeholders(doc); tables = detect_tables(doc)
    templates.append({
        'id': 'temperaturnye_ispytaniya', 'title': 'Протокол температурных испытаний обмоток и определения TCR',
        'kind': 'protocol', 'file': OUT_FILES['temperaturnye_ispytaniya'], 'orientation': 'landscape', 'format': 'A4',
        'standards': ['ГОСТ Р 58973-2020', 'ГОСТ ISO/IEC 17025-2019 (7.8.2–7.8.3)', 'ГОСТ 8.417-2002', 'ГОСТ 183-74 / IEC 60034-1', 'ГОСТ 6651-2009 / IEC 60751'],
        'placeholders': toks, 'tables': tables,
    })
    print('processed universalny_tehotchet placeholders', len(templates[-3]['placeholders']), 'processed universalnaya_zapiska placeholders', len(templates[-2]['placeholders']), 'processed temperaturnye_ispytaniya placeholders', len(templates[-1]['placeholders']))
    # fields dictionary: all placeholders across templates
    all_names = sorted({n for t in templates for n in t['placeholders']} | set(PROFILE_FIELDS) | set(RECORD_FIELDS) | set(SIGNATURE_FIELDS) | set(MANUAL_LABELS) | set(SYSTEM_FIELDS))
    fields = OrderedDict()
    for name in all_names:
        group = 'manual'
        if name in PROFILE_FIELDS: group = 'profile'
        elif name in RECORD_FIELDS: group = 'record'
        elif name in SIGNATURE_FIELDS: group = 'image'
        elif name in SYSTEM_FIELDS: group = 'system'
        elif name in MANUAL_LABELS: group = 'manual'
        fields[name] = {'label': label_for(name), 'group': group}
    manifest = {
        'schemaVersion': 1,
        'generatedBy': 'data/protocol-templates/build_templates.py',
        'standardsNote': 'Шаблоны обеспечивают состав и оформление; проверки ГОСТ носят рекомендательный характер.',
        'units': ['мм','мм²','м','км','А','кА','мА','В','кВ','Ом','МОм','мс','с','°C','кПа','%','шт.','ppm/°C','1/°C'],
        'fields': fields,
        'templates': templates,
    }
    (OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    # JS index
    js_index = "/* Оглавление шаблонов протоколов. Сгенерировано data/protocol-templates/build_templates.py. */\n"
    js_index += "(function(root){ root.EAProtocolTemplates = " + json.dumps(manifest, ensure_ascii=False, separators=(',', ':')) + "; })(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));\n"
    (ROOT / 'src' / 'protocol-templates-index.js').write_text(js_index, encoding='utf-8')
    # JS bundle with base64 docx
    files = {}
    for tid, path in processed.items():
        files[tid] = base64.b64encode(path.read_bytes()).decode('ascii')
    js_data = "/* DOCX-шаблоны протоколов (base64). Сгенерировано data/protocol-templates/build_templates.py; загружается лениво. */\n"
    js_data += "(function(root){ root.EAProtocolTemplateData = " + json.dumps({'schemaVersion': 1, 'files': files}, ensure_ascii=False, separators=(',', ':')) + "; })(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));\n"
    (ROOT / 'src' / 'protocol-templates-data.js').write_text(js_data, encoding='utf-8')
    print('written manifest', len(templates), 'templates,', len(fields), 'fields; data js', round(len(js_data)/1024, 1), 'KB')

if __name__ == '__main__':
    main()
