/* ElectroAssist — единая страница справочника «Распиновки разъёмов и интерфейсов».
 * Собирает векторные схемы EAPinoutSvg и текстовые разделы (RS-485, UART/I²C/SPI,
 * SWD/JTAG, USB-C/Micro-USB, 3,5 мм) в один справочник с выбором. */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAPinoutHub = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';

  const ENTRY_ID = 'pinout';
  const ENTRY_TITLE = 'Распиновки разъёмов и интерфейсов: RJ45, RJ50/10P10C, USOC, USB, RS-232/485, UART, I²C, SPI, SWD/JTAG, HDMI, 3,5 мм';

  function esc(value){
    return String(value === null || value === undefined ? '' : value)
      .replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
  }
  function fold(value){
    return String(value === null || value === undefined ? '' : value)
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/,/g, '.')
      .replace(/[-_/]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function plain(html){
    return String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function table(headers, rows){
    return '<div class="ref-table-wrap"><table><tr>' + headers.map(h => `<th>${esc(h)}</th>`).join('') + '</tr>' +
      rows.map(row => '<tr>' + row.map(cell => `<td>${esc(cell)}</td>`).join('') + '</tr>').join('') +
      '</table></div>';
  }

  const EXTRA = {
    'rj45-t568b': '<p><b>Применение:</b> Fast Ethernet (100BASE-TX) использует контакты 1–2 и 3–6, Gigabit Ethernet — все четыре пары. Кроссовер: T568A на одном конце, T568B на другом. PoE: режим A — по парам 1–2 и 3–6, режим B — по парам 4–5 и 7–8; только по совместимому оборудованию IEEE 802.3.</p>',
    'rj45-t568a': '<p><b>Применение:</b> Fast Ethernet (100BASE-TX) использует контакты 1–2 и 3–6, Gigabit Ethernet — все четыре пары. Кроссовер: T568A на одном конце, T568B на другом. PoE: режим A — по парам 1–2 и 3–6, режим B — по парам 4–5 и 7–8; только по совместимому оборудованию IEEE 802.3.</p>',
    'db9-rs232-dte': '<p><b>Нуль-модем:</b> TxD ↔ RxD и GND ↔ GND; при аппаратном управлении потоком также RTS ↔ CTS и DTR ↔ DSR. Назначение линий зависит от того, DTE или DCE у устройства, поэтому сверяйте паспорт.</p>'
  };

  const TEXT_VIEWS = {
    'usb-c-micro': {
      title: 'USB-C и Micro-USB — контакты и особенности',
      keywords: 'usb-c usbc type-c micro-usb micro usb 2.0 vbus gnd cc1 cc2 a5 b5 d+ d- otg id 5 в 5.1 ком 5,1 ком питание',
      html: '<p>USB-C и Micro-USB не совместимы с USB-A по разъёму. Ниже — ключевые контакты для проверки цепей и понимания назначения; для пайки используйте схему конкретного устройства.</p>' +
        table(['Разъём', 'Контакты', 'Назначение'], [
          ['Micro-USB', '1 — VBUS; 2 — D−; 3 — D+; 4 — ID; 5 — GND', 'VBUS +5 В; D+/D− — данные USB 2.0; ID — выбор роли OTG; GND — общий.'],
          ['USB-C', 'VBUS: A4, A9, B4, B9; GND: A1, A12, B1, B12; CC1: A5; CC2: B5; D+: A6; D−: A7', 'Питание и данные; CC1/CC2 — определение подключения и согласование питания; контакты обратимы относительно поворота штекера.']
        ]) +
        '<ul><li>Для питания-приёма (sink) каждый контакт CC подтягивается к GND через резистор 5,1 кОм; источник выдаёт 5 В после обнаружения подключения.</li>' +
        '<li>Не замыкайте VBUS на внешний источник 5 В без согласования. USB-C также поддерживает Power Delivery, альтернативные режимы и кабели с e-marker — их возможности зависят от конкретного кабеля и устройства.</li>' +
        '<li>Кабели USB-C бывают USB 2.0-only, с поддержкой USB 3.x, видео или зарядки; не все линии присутствуют в каждом кабеле.</li></ul>'
    },
    'rj50-apps': {
      title: 'RJ50 / 10P10C в Moxa/Korenix, УПС и консольных портах — что проверять',
      keywords: 'rj50 10p10c mod 10 mod10 moxa korenix упс ups ибп консоль console сервисный порт промышленное оборудование rs-232 rs-485 can сухие контакты',
      html: '<p>10P10C (RJ50) встречается в промышленном оборудовании, УПС и сервисных портах, но <b>единой раскладки нет</b>: назначение контактов задаёт конкретная модель устройства. Ниже — что проверить перед подключением; номера контактов берите из руководства устройства, а не из названия разъёма.</p>' +
        table(['Применение', 'Что проверять', 'Важно'], [
          ['Moxa / Korenix', 'Сервисный или полевой порт конкретной модели: направление TX/RX, GND, уровни RS-232/485/логики, наличие питания на контактах, скорость и поток.', 'В других моделях тех же серий могут стоять 8P8C, DB9 или клеммник. Кабель от другой модели не подключать без прозвонки.'],
          ['УПС / блоки питания', 'Кабель управления, сигнализация или сервисный порт: сухие контакты, оптопары, RS-232, полярность и допустимое напряжение.', 'Не коммутировать с Ethernet и не подавать внешнее напряжение на «сухие» контакты. Сверяйтесь с паспортом УПС.'],
          ['Консольный порт', 'TX/RX/GND, уровни 3,3 В / 5 В / RS-232, скорость, аппаратное управление потоком, необходимость переходника USB-UART.', 'Распространённый консольный RJ45 — это 8P8C, а не 10P10C. Не подавать 5/12/24 В на сигнальные линии.'],
          ['Общие правила', 'Прозвонить кабель мультиметром, проверить отсутствие напряжения на сигнальных цепях, сверить документ на точную ревизию устройства.', 'Названия RJ50, RJ48 и MOD 10 в промышленной документации могут означать разные разъёмы/раскладки. RJ48C — отдельный стандарт 8P8C для T1/ISDN.']
        ]) +
        '<div class="wiki-note warn"><b>Безопасность:</b> при подключении к работающему оборудованию используйте измеритель с допустимой категорией защиты и проверяйте уровни до соединения. Ошибка в 10P10C может закоротить питание или повредить порт.</div>'
    },
    'rs485': {
      title: 'RS-485 — дифференциальная линия',
      keywords: 'rs-485 rs485 rs 485 a b d+ d- линия передача приём терминатор 120 ом 120ом экран gnd витая пара',
      html: '<p>RS-485 — дифференциальный интерфейс для длинных линий и промышленных сетей. Он не совместим по уровням с RS-232 и TTL UART.</p>' +
        table(['Линия', 'Обозначение', 'Подключение'], [
          ['A', 'D+ / «плюс» (у части производителей — D−)', 'К одноимённой линии A второго устройства.'],
          ['B', 'D− / «минус» (у части производителей — D+ / «плюс»)', 'К одноимённой линии B второго устройства.'],
          ['GND', 'Общий провод', 'Соединять между устройствами при наличии; это не защитное заземление PE.'],
          ['Экран', 'Экран витой пары', 'Обычно заземляют с одной стороны линии, чтобы не создавать контур.'],
          ['Терминатор', '120 Ом', 'На обоих концах магистрали, а не на каждом устройстве.']
        ]) +
        '<ul><li>У разных производителей обозначения A/B могут соответствовать D+/D− наоборот. При отсутствии связи поменяйте A и B местами — это не повреждает линию.</li>' +
        '<li>Используйте витую пару; ответвления делайте короткими. Режим приёма/передачи полудуплексный, если устройство не поддерживает полный дуплекс.</li>' +
        '<li>Для устойчивого холостого состояния может потребоваться смещение fail-safe по документации конкретного трансивера.</li></ul>'
    },
    'uart-i2c-spi': {
      title: 'UART, I²C, SPI — назначение линий',
      keywords: 'uart i2c i²c iic spi sda scl tx rx txd rxd sck mosi miso cs ss подтяжка 4.7 ком 4,7 ком 3.3 5',
      html: table(['Интерфейс', 'Линии', 'Подключение и замечания'], [
        ['UART', 'TX, RX, GND', 'TX передатчика → RX приёмника, RX → TX; общий GND. Уровни 3,3 и 5 В не смешивать без согласования. Линия покоя — высокий уровень.'],
        ['I²C', 'SDA, SCL, GND', 'Открытый коллектор/сток: линии подтягиваются к питанию (обычно 4,7 кОм; на 400 кГц — 2,2–3,3 кОм). Общий GND; адреса устройств не должны совпадать.'],
        ['SPI', 'SCK, MOSI, MISO, CS (на устройство)', 'Ведущий задаёт SCK и CS; MOSI — данные ведущего к ведомому, MISO — обратно. Общий GND; проверяйте CPOL/CPHA и допустимые уровни.'],
        ['Общее', 'Общий GND', 'Без общего провода интерфейсы работать не будут; при разных напряжениях питания используйте согласователь уровней.']
      ])
    },
    'swd-jtag': {
      title: 'SWD и JTAG — отладка микроконтроллеров',
      keywords: 'swd jtag swdio swclk swo nreset tms tdi tdo tck cortex debug 10 pin 1.27 мм 1,27 мм отладка программатор',
      html: '<p><b>SWD:</b> VCC (VTref), SWDIO, SWCLK, GND; при необходимости nRESET и SWO. <b>JTAG:</b> TMS, TCK, TDI, TDO, GND и при необходимости nRESET.</p>' +
        table(['Контакт Cortex Debug 10-pin (1,27 мм)', 'Сигнал'], [
          ['1', 'VTref (напряжение цели)'], ['2', 'SWDIO / TMS'], ['3', 'GND'], ['4', 'SWCLK / TCK'],
          ['5', 'GND'], ['6', 'SWO / TDO'], ['7', 'KEY (ключ разъёма)'], ['8', 'NC / TDI'],
          ['9', 'GNDDetect'], ['10', 'nRESET']
        ]) +
        '<p>Распиновка приведена для стандартного разъёма Cortex Debug 10-pin; у готовых плат, переходников и нестандартных программаторов проверяйте ключ, порядок контактов и напряжение цели по документации. Не подавайте на отладочные линии напряжение выше допустимого для микроконтроллера.</p>'
    },
    'jack35': {
      title: 'Разъём 3,5 мм — TRS и TRRS',
      keywords: '3,5 3.5 мм jack trs trrs наушники гарнитура микрофон ctia omtp tip ring sleeve джек аудио',
      html: table(['Тип', 'Кончик', 'Кольцо 1', 'Кольцо 2', 'Гильза'], [
        ['TRS (3 контакта)', 'Левый канал', 'Правый канал', '—', 'Общий GND'],
        ['TRRS CTIA', 'Левый канал', 'Правый канал', 'GND', 'Микрофон'],
        ['TRRS OMTP', 'Левый канал', 'Правый канал', 'Микрофон', 'GND']
      ]) +
        '<p>У гарнитур стандарты CTIA и OMTP различаются местами микрофона и общего провода: при несовпадении микрофон может не работать или звук становится тихим/искажённым. Встречаются и нестандартные распиновки, поэтому проверяйте конкретное устройство.</p>'
    }
  };

  const EXTRA_KEYWORDS = {
    'rj50-10p10c': 'rj50 10p10c 10p10c mod 10 mod10 rj48 промышленные сети промышленный разъём'
  };

  const GROUPS = [
    {label: 'Ethernet и витая пара', ids: ['rj45-t568b', 'rj45-t568a', 'twisted-pair-4pairs']},
    {label: 'Телефония и USOC (модульные разъёмы)', ids: ['rj11-6p2c', 'rj14-6p4c', 'rj12-6p6c', 'rj25-6p6c', 'rj9-4p4c', 'rj45s-keyed', 'rj48c', 'rj61-8p8c']},
    {label: 'USB и питание', ids: ['usb-a-2', 'text:usb-c-micro']},
    {label: 'Последовательные интерфейсы и отладка', ids: ['db9-rs232-dte', 'text:rs485', 'text:uart-i2c-spi', 'text:swd-jtag']},
    {label: 'Аудио, видео и накопители', ids: ['hdmi-a', 'sata-data', 'xlr3-audio', 'dmx-xlr5', 'text:jack35']},
    {label: 'Промышленные и автомобильные разъёмы', ids: ['io-link-m12', 'rj50-10p10c', 'text:rj50-apps', 'obd2-j1962']},
    {label: 'GPIO и отладка', ids: ['rpi-40pin']}
  ];

  function pinouts(){
    return root && root.EAPinoutData && Array.isArray(root.EAPinoutData.pinouts) ? root.EAPinoutData.pinouts : [];
  }
  function pinoutSvg(){
    return root && root.EAPinoutSvg && typeof root.EAPinoutSvg.forPinout === 'function' ? root.EAPinoutSvg : null;
  }
  function buildViews(){
    const data = pinouts();
    const byId = new Map(data.map(x => [x.id, x]));
    const views = [];
    for (const group of GROUPS) {
      for (const rawId of group.ids) {
        if (rawId.startsWith('text:')) {
          const id = rawId.slice(5), t = TEXT_VIEWS[id];
          if (!t) continue;
          views.push({
            id, group: group.label, optionLabel: t.title, title: t.title, kind: 'text', html: t.html,
            keywords: `${t.title} ${t.keywords}`, searchText: fold(`${t.title} ${t.keywords} ${plain(t.html)}`)
          });
          continue;
        }
        const e = byId.get(rawId);
        if (!e) continue;
        const pinText = Array.isArray(e.pins) ? e.pins.map(p => p.join(' ')).join(' ') : '';
        views.push({
          id: e.id, group: group.label, optionLabel: e.name, title: e.name, kind: 'connector', data: e,
          keywords: [e.id, e.name, e.revision, e.source, e.orientation, e.levels, e.warning, EXTRA_KEYWORDS[e.id] || ''].join(' '),
          searchText: fold([e.id, e.name, e.revision, e.source, e.orientation, e.levels, e.warning, pinText].join(' '))
        });
      }
    }
    return views;
  }

  function renderConnector(e){
    const api = pinoutSvg();
    const fig = api ? api.forPinout(e) : '';
    const extra = EXTRA[e.id] ? `<div class="pinout-extra">${EXTRA[e.id]}</div>` : '';
    const rows = (Array.isArray(e.pins) ? e.pins : []).map(p =>
      `<tr><td>${esc(p[0])}</td><td>${esc(p[1])}</td><td>${esc(p[2])}</td></tr>`).join('');
    return `<div class="pinout-view-card" data-pinout-view="${esc(e.id)}">` +
      `<h3>${esc(e.name)}</h3>` +
      fig +
      `<p><b>Ориентация:</b> ${esc(e.orientation)}</p>` +
      `<p><b>Электрические уровни:</b> ${esc(e.levels)}</p>` +
      `<div class="w"><b>Предупреждение:</b> ${esc(e.warning)}</div>` +
      `<h4>Контакты</h4><div class="ref-table-wrap"><table><tr><th>Контакт</th><th>Назначение</th><th>Уровень / роль</th></tr>${rows}</table></div>` +
      extra +
      `<p class="pinout-version"><b>Версия / стандарт:</b> ${esc(e.revision)}</p>` +
      `</div>`;
  }

  function render(id){
    const views = buildViews();
    const v = views.find(x => x.id === id) || views[0];
    if (!v) return '<p>Данные распиновок не загружены.</p>';
    if (v.kind === 'text') {
      return `<div class="pinout-view-card" data-pinout-view="${esc(v.id)}"><h3>${esc(v.title)}</h3>${v.html}</div>`;
    }
    return renderConnector(v.data);
  }

  const GENERIC_QUERY = new Set(['распиновка', 'распиновки', 'разъем', 'разъём', 'разъемы', 'разъёмы', 'контакт', 'контакты', 'схема', 'схемы', 'справочник', 'кабель', 'жгут']);
  function pick(query, fallbackId){
    const views = buildViews();
    if (!views.length) return '';
    const q = fold(query || '');
    const tokens = q.split(/\s+/).filter(t => t && !GENERIC_QUERY.has(t));
    if (!tokens.length) return fallbackId || views[0].id;
    let best = null, bestScore = 0;
    for (const v of views) {
      const title = fold(v.title);
      let score = 0;
      if (q && title.includes(q)) score += 20;
      for (const token of tokens) {
        if (!token) continue;
        if (fold(`${v.title} ${v.keywords}`).includes(token)) score += 3;
        else if (v.searchText.includes(token)) score += 1;
      }
      if (score > bestScore) { best = v; bestScore = score; }
    }
    return best && bestScore > 0 ? best.id : (fallbackId || views[0].id);
  }

  function entry(){
    const views = buildViews();
    const groups = [];
    for (const group of GROUPS) {
      const items = views.filter(v => v.group === group.label);
      if (items.length) groups.push({label: group.label, items});
    }
    const options = groups.map(g =>
      `<optgroup label="${esc(g.label)}">${g.items.map(v => `<option value="${esc(v.id)}">${esc(v.optionLabel)}</option>`).join('')}</optgroup>`
    ).join('');
    const defaultId = views[0] ? views[0].id : '';
    const b = '<p class="pinout-hub-lead">Один справочник по разъёмам и интерфейсам: выберите нужный пункт в списке — векторная схема, таблица контактов, уровни и предупреждения об ориентации обновятся на месте. Для сложных разъёмов показана нумерация контактов; вид гнезда и штекера зеркален.</p>' +
      `<div class="pinout-hub-controls"><label for="pinoutSelect">Разъём или интерфейс:</label><select id="pinoutSelect" aria-label="Выбор распиновки">${options}</select></div>` +
      `<div id="pinoutView" class="pinout-view" aria-live="polite">${render(defaultId)}</div>` +
      '<p class="th pinout-hub-foot">Справочный материал краткий; точные значения и назначение контактов берите из действующих нормативов и документации производителя. Перед подключением проверяйте кабель тестером и паспорт устройства.</p>';
    const keywords = [
      'распиновка разъём контакты кабель жгут', 'rj45', 'rj50', '10p10c', 'mod 10', 'mod10', 'rj11', 'rj12', 'rj14', 'rj25', 'rj45s', 'rj48', 'rj61', '8p8c', '6p6c', '4p4c',
      't568a', 't568b', 'витая пара', 'usb', 'usb-c', 'usbc', 'micro-usb', 'rs-232', 'rs232', 'rs-485', 'rs485',
      'db9', 'uart', 'i2c', 'i²c', 'spi', 'swd', 'jtag', 'hdmi', 'sata', 'm12', 'obd', 'xlr', 'dmx', 'rpi', 'gpio',
      '3,5', '3.5', 'jack', 'trs', 'trrs', 'наушники', 'гарнитура', 'терминатор', '120 ом', 'vbus', 'cc1', 'cc2'
    ].join(' ');
    const viewText = views.map(v => `${v.title} ${v.keywords}`).join(' ');
    const y = `${keywords} ${viewText} ${fold(`${keywords} ${viewText}`)}`.toLowerCase();
    return {id: ENTRY_ID, t: ENTRY_TITLE, y, b};
  }

  function mount(container, query){
    if (!container || typeof container.querySelector !== 'function') return '';
    const select = container.querySelector('#pinoutSelect');
    const view = container.querySelector('#pinoutView');
    if (!select || !view) return '';
    const initial = pick(query, select.value || undefined);
    select.value = initial;
    view.innerHTML = render(initial);
    if (typeof select.addEventListener === 'function') {
      select.addEventListener('change', () => {
        view.innerHTML = render(select.value);
      });
    }
    return initial;
  }

  return {entry, render, pick, mount, views: () => buildViews().map(v => ({id: v.id, title: v.title, group: v.group, kind: v.kind})), textViewIds: Object.keys(TEXT_VIEWS)};
});
