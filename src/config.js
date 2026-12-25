// Базовая линия разработки проекта: 1.1.0 (2026)
window.APP_CONFIG={version:'1.1.0',year:2026,repo:'Pavel-us/ElectroAssist'};
window.EA_ANDROID_APP=!!(window.__TAURI__&&/Android/i.test(navigator.userAgent));
if(window.EA_ANDROID_APP&&document.documentElement)document.documentElement.classList.add('android-app');
