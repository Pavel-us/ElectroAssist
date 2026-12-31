/* Рендер HTML-страниц документов в PNG и сохранение файлов на устройство.
 * Используется протоколами и журналом на всех платформах; на Android файлы
 * уходят через уже существующий save_protocol_file (MediaStore → Download). */
(function(root){
'use strict';
const PAGE_SCALE = 2;

function sanitizeFileName(name){
  const safe = String(name == null ? '' : name).replace(/[\\/:*?"<>|\r\n\t]+/g, '_').trim();
  return safe || 'document';
}

function tauriInvoke(){
  return root.__TAURI__ && root.__TAURI__.core && typeof root.__TAURI__.core.invoke === 'function'
    ? root.__TAURI__.core.invoke : null;
}

function bytesOf(data){
  if (data instanceof Uint8Array) return Promise.resolve(data);
  if (data instanceof ArrayBuffer) return Promise.resolve(new Uint8Array(data));
  if (ArrayBuffer.isView(data)) return Promise.resolve(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  if (Array.isArray(data)) return Promise.resolve(Uint8Array.from(data));
  if (typeof Blob !== 'undefined' && data instanceof Blob) return data.arrayBuffer().then(buf => new Uint8Array(buf));
  if (data && typeof data.arrayBuffer === 'function') return Promise.resolve(data).then(v => new Uint8Array(v.arrayBuffer()));
  if (typeof TextEncoder !== 'undefined') return Promise.resolve(new TextEncoder().encode(String(data == null ? '' : data)));
  return Promise.reject(new Error('Не удалось преобразовать данные файла.'));
}

function browserDownload(fileName, bytes, mime){
  const doc = root.document;
  if (!doc) return Promise.reject(new Error('Сохранение файла недоступно в этом окружении.'));
  try {
    const BlobCtor = root.Blob || Blob;
    const URLImpl = root.URL || URL;
    const blob = new BlobCtor([bytes], {type: mime || 'application/octet-stream'});
    const url = URLImpl.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    doc.body.appendChild(a);
    a.click();
    a.remove();
    root.setTimeout(function(){ try { URLImpl.revokeObjectURL(url); } catch (e) {} }, 2000);
    return Promise.resolve({mode: 'download', path: '', fileName: fileName});
  } catch (error) {
    return Promise.reject(error);
  }
}

/* Сохраняет байты файла: в Tauri (включая Android MediaStore → Download) или
 * обычным скачиванием в браузере. */
function saveBytes(fileName, data, mime, options){
  const name = sanitizeFileName(fileName);
  const type = mime || 'application/octet-stream';
  const opts = options || {};
  return bytesOf(data).then(function(bytes){
    const invoke = tauriInvoke();
    if (invoke) {
      return Promise.resolve(invoke('save_protocol_file', {filename: name, data: Array.from(bytes), mime: type}))
        .then(function(path){ return {mode: 'native', path: String(path || name), fileName: name}; })
        .catch(function(error){
          if (opts.fallback === false) throw error;
          return browserDownload(name, bytes, type).then(function(result){
            return Object.assign({}, result, {nativeError: String(error && error.message || error)});
          });
        });
    }
    return browserDownload(name, bytes, type);
  });
}

function describeSaved(results, label){
  const list = Array.isArray(results) ? results : [results];
  const noun = label || 'Файл';
  if (!list.length) return '';
  const native = list.every(r => r && r.mode === 'native');
  if (native) {
    const paths = list.map(r => r.path || r.fileName).filter(Boolean);
    if (list.length === 1) return noun + ' сохранён: ' + paths[0];
    return noun + ' сохранены (' + list.length + '): ' + paths.join('; ');
  }
  if (list.length === 1) return noun + ' отправлен в загрузки браузера.';
  return noun + ' (' + list.length + ') отправлены в загрузки браузера.';
}

function blobToDataUrl(blob){
  const FR = root.FileReader || (typeof FileReader !== 'undefined' ? FileReader : null);
  if (!FR) return Promise.reject(new Error('FileReader недоступен.'));
  return new Promise(function(resolve, reject){
    const reader = new FR();
    reader.onload = function(){ resolve(String(reader.result || '')); };
    reader.onerror = function(){ reject(reader.error || new Error('Не удалось прочитать изображение.')); };
    reader.readAsDataURL(blob);
  });
}

function waitImages(container, timeout){
  if (!container || !container.querySelectorAll) return Promise.resolve();
  const imgs = Array.from(container.querySelectorAll('img'));
  if (!imgs.length) return Promise.resolve();
  const limit = timeout == null ? 1500 : timeout;
  return Promise.all(imgs.map(function(img){
    if (img.complete && img.naturalWidth > 0) return Promise.resolve();
    return new Promise(function(resolve){
      let done = false;
      const finish = function(){ if (!done) { done = true; resolve(); } };
      img.addEventListener('load', finish, {once: true});
      img.addEventListener('error', finish, {once: true});
      root.setTimeout(finish, limit);
    });
  }));
}

function inlineCloneImages(clone, baseDoc){
  const imgs = Array.from(clone.querySelectorAll('img'));
  const fetchImpl = root.fetch || (typeof fetch === 'function' ? fetch : null);
  return Promise.all(imgs.map(function(img){
    const src = img.getAttribute('src') || '';
    if (!src || /^data:/i.test(src)) return Promise.resolve();
    if (!fetchImpl) return Promise.resolve();
    try {
      const base = baseDoc && baseDoc.baseURI ? baseDoc.baseURI : (root.location ? root.location.href : '');
      const abs = new URL(src, base).href;
      return fetchImpl(abs).then(function(res){
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.blob();
      }).then(blobToDataUrl).then(function(dataUrl){
        if (dataUrl) img.setAttribute('src', dataUrl);
      }).catch(function(){ img.removeAttribute('src'); });
    } catch (e) {
      return Promise.resolve();
    }
  }));
}

function replaceCanvases(original, clone){
  if (!original || !original.querySelectorAll) return;
  const originals = Array.from(original.querySelectorAll('canvas'));
  if (!originals.length) return;
  const clones = Array.from(clone.querySelectorAll('canvas'));
  originals.forEach(function(canvas, index){
    const target = clones[index];
    if (!target || !canvas.width || !canvas.height) return;
    try {
      const img = (target.ownerDocument || root.document).createElement('img');
      img.setAttribute('src', canvas.toDataURL('image/png'));
      img.setAttribute('alt', target.getAttribute('aria-label') || '');
      const style = target.getAttribute('style');
      if (style) img.setAttribute('style', style);
      target.replaceWith(img);
    } catch (e) {}
  });
}

function canvasToBlob(canvas){
  return new Promise(function(resolve, reject){
    try {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob(function(blob){
          if (blob) resolve(blob);
          else reject(new Error('Не удалось сформировать PNG.'));
        }, 'image/png');
        return;
      }
      const dataUrl = canvas.toDataURL('image/png');
      const parts = dataUrl.split(',');
      const bin = root.atob(parts[1] || '');
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      resolve(new Blob([bytes], {type: 'image/png'}));
    } catch (error) {
      reject(error);
    }
  });
}

function elementToPngBlob(element, options){
  const opts = options || {};
  const doc = element && element.ownerDocument ? element.ownerDocument : root.document;
  if (!doc) return Promise.reject(new Error('Документ недоступен.'));
  return waitImages(element).then(function(){
    const rect = element.getBoundingClientRect ? element.getBoundingClientRect() : {width: 0, height: 0};
    const width = Math.max(1, Math.ceil(Number(opts.width) || element.offsetWidth || rect.width || 794));
    const height = Math.max(1, Math.ceil(Number(opts.height) || element.offsetHeight || rect.height || 1123));
    const scale = Number(opts.scale) > 0 ? Number(opts.scale) : PAGE_SCALE;
    const clone = element.cloneNode(true);
    clone.style.margin = '0';
    clone.style.boxShadow = 'none';
    if (typeof opts.transformClone === 'function') opts.transformClone(clone);
    replaceCanvases(element, clone);
    return inlineCloneImages(clone, doc).then(function(){
      const holder = doc.createElement('div');
      holder.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
      const style = doc.createElement('style');
      style.textContent = String(opts.css || '')
        + '\nhtml,body{margin:0;padding:0;background:#fff}'
        + '\n*{-webkit-print-color-adjust:exact;print-color-adjust:exact}';
      holder.appendChild(style);
      holder.appendChild(clone);
      const Serializer = root.XMLSerializer || (typeof XMLSerializer !== 'undefined' ? XMLSerializer : null);
      if (!Serializer) return Promise.reject(new Error('XMLSerializer недоступен.'));
      const xhtml = new Serializer().serializeToString(holder);
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">'
        + '<foreignObject x="0" y="0" width="' + width + '" height="' + height + '">' + xhtml + '</foreignObject></svg>';
      /* Blob URL для SVG с foreignObject помечает canvas как tainted в Chromium/WebView,
       * поэтому SVG передаём как data URL — тогда canvas.toBlob доступен. */
      const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      const ImgCtor = root.Image || (typeof Image !== 'undefined' ? Image : null);
      if (!ImgCtor) return Promise.reject(new Error('Image недоступен.'));
      return new Promise(function(resolve, reject){
        const img = new ImgCtor();
        img.onload = function(){
          try {
            const canvas = doc.createElement('canvas');
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            canvasToBlob(canvas).then(function(png){
              canvas.width = 0;
              canvas.height = 0;
              resolve(png);
            }, function(error){
              canvas.width = 0;
              canvas.height = 0;
              reject(error);
            });
          } catch (error) {
            reject(error);
          }
        };
        img.onerror = function(){
          reject(new Error('Не удалось подготовить страницу для PNG.'));
        };
        img.src = url;
      });
    });
  });
}

/* Рендерит страницы в PNG по одной и сохраняет их через saveBytes.
 * Возвращает массив результатов сохранения ({mode, path, fileName}). */
function saveElementsAsPng(elements, options){
  const opts = options || {};
  const pages = Array.from(elements || []);
  const base = sanitizeFileName(opts.fileNameBase || 'document').replace(/\.png$/i, '');
  const saved = [];
  let chain = Promise.resolve();
  pages.forEach(function(element, index){
    chain = chain.then(function(){
      if (typeof opts.onProgress === 'function') opts.onProgress(index + 1, pages.length);
      return elementToPngBlob(element, opts).then(function(blob){
        const name = base + '-' + (index + 1) + '.png';
        return saveBytes(name, blob, 'image/png', opts);
      }).then(function(result){
        saved.push(result);
      });
    });
  });
  return chain.then(function(){ return saved; });
}

const api = {
  PAGE_SCALE: PAGE_SCALE,
  sanitizeFileName: sanitizeFileName,
  saveBytes: saveBytes,
  saveBlob: function(fileName, blob, mime, options){
    return saveBytes(fileName, blob, mime || (blob && blob.type) || 'application/octet-stream', options);
  },
  describeSaved: describeSaved,
  elementToPngBlob: elementToPngBlob,
  saveElementsAsPng: saveElementsAsPng,
  waitImages: waitImages
};
root.EAPagePng = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
