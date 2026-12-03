/* ps-nav: menu header dùng chung các trang *.phaisinh.online (quy chuẩn thiết kế mục 6.1b).
   Bản giống hệt nhau ở oi (app/js/ps-nav.js) và signal (public/assets/ps-nav.js).
   Chỉ lo việc mở/đóng menu trên điện thoại; danh sách mục nằm sẵn trong HTML. */
(function () {
  var header = document.querySelector('.site-header');
  var btn = header && header.querySelector('.menu-btn');
  if (!btn) return;
  function setOpen(open) {
    header.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
  }
  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    setOpen(!header.classList.contains('menu-open'));
  });
  var nav = header && header.querySelector('.nav');
  if (nav) {
    nav.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a) return;
      if (a.getAttribute('href') && a.getAttribute('href').charAt(0) === '#') {
        nav.querySelectorAll('a').forEach(function (x) { x.classList.toggle('on', x === a); });
      }
      setOpen(false);
    });
  }
  document.addEventListener('click', function (e) {
    if (header.classList.contains('menu-open') && !header.contains(e.target)) setOpen(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && header.classList.contains('menu-open')) { setOpen(false); btn.focus(); }
  });
  if (window.matchMedia) {
    var wide = window.matchMedia('(min-width: 861px)');
    var onWide = function (m) { if (m.matches) setOpen(false); };
    if (wide.addEventListener) wide.addEventListener('change', onWide); else if (wide.addListener) wide.addListener(onWide);
  }
})();
