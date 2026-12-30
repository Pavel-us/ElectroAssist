// Базовая линия разработки проекта: 1.2.10 (2026)
window.APP_CONFIG={
  version:'1.2.10',year:2026,repo:'Pavel-us/ElectroAssist',
  links:{
    site:'https://pavel-us.github.io/ElectroAssist/',
    releases:'https://github.com/Pavel-us/ElectroAssist/releases',
    issues:'https://github.com/Pavel-us/ElectroAssist/issues/new/choose',
    discussions:'https://github.com/Pavel-us/ElectroAssist/discussions'
  }
};
window.EA_ANDROID_APP=!!(window.__TAURI__&&/Android/i.test(navigator.userAgent));
if(window.EA_ANDROID_APP&&document.documentElement)document.documentElement.classList.add('android-app');
